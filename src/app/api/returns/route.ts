import { NextRequest, NextResponse } from 'next/server';
import { getDb, getStoreSettings } from '@/db';
import { getCurrentCustomer } from '@/lib/auth';
import { notifyOrderLifecycle } from '@/lib/notifications';
import { enforceRateLimit, getClientIp } from '@/lib/rate-limit';
import { ApiError, handleApiError } from '@/lib/rbac';
import { indianPhoneSchema, returnRequestSchema } from '@/lib/validators';
import type { OrderItemRow, OrderRow, ReturnRow, ShipmentRow } from '@/types/domain';

export const dynamic = 'force-dynamic';

type SafeReturnRow = Omit<ReturnRow, 'admin_notes'>;

const SAFE_RETURN_COLUMNS = `id, order_id, order_item_id, customer_phone, type, requested_size, reason, qc_status, status, refund_amount, refund_reference, created_at, updated_at`;

export async function GET(request: NextRequest) {
  try {
    const db = getDb();
    const ip = getClientIp(request);
    await enforceRateLimit(db, `returns:${ip}`, 20, 300);

    const customer = await getCurrentCustomer();
    const { searchParams } = new URL(request.url);
    const orderNumber = searchParams.get('orderNumber')?.trim() || '';
    const rawPhone = searchParams.get('phone')?.trim() || '';

    if (orderNumber && rawPhone) {
      const phone = indianPhoneSchema.parse(rawPhone);
      const order = await db.get<{ id: number }>(
        `SELECT id FROM orders
         WHERE UPPER(order_number) = UPPER(?)
           AND (customer_phone = ? OR shipping_phone = ?)
         LIMIT 1`,
        orderNumber,
        phone,
        phone
      );

      if (!order) {
        return NextResponse.json({ returns: [] });
      }
      const rows = await db.all<SafeReturnRow>(
        `SELECT ${SAFE_RETURN_COLUMNS} FROM returns WHERE order_id = ? ORDER BY id DESC`,
        order.id
      );
      return NextResponse.json({ returns: rows });
    }

    if (customer) {
      const rows = await db.all<SafeReturnRow & { order_number: string }>(
        `SELECT r.id, r.order_id, r.order_item_id, r.customer_phone, r.type, r.requested_size,
                r.reason, r.qc_status, r.status, r.refund_amount, r.refund_reference,
                r.created_at, r.updated_at, o.order_number
         FROM returns r
         JOIN orders o ON o.id = r.order_id
         WHERE o.customer_id = ? OR r.customer_phone = ?
         ORDER BY r.id DESC`,
        customer.id,
        customer.phone
      );
      return NextResponse.json({ returns: rows });
    }

    return NextResponse.json(
      { error: 'Provide orderNumber and phone or sign in', code: 'UNAUTHORIZED' },
      { status: 401 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const db = getDb();
    const ip = getClientIp(request);
    await enforceRateLimit(db, `returns:${ip}`, 20, 300);

    const body = await request.json().catch(() => ({}));
    const parsed = returnRequestSchema.parse(body);

    const settings = await getStoreSettings(db);
    const customer = await getCurrentCustomer();

    let order: OrderRow | undefined;

    if (parsed.orderNumber && parsed.phone) {
      order = await db.get<OrderRow>(
        `SELECT * FROM orders
         WHERE UPPER(order_number) = UPPER(?)
           AND (customer_phone = ? OR shipping_phone = ?)
         LIMIT 1`,
        parsed.orderNumber,
        parsed.phone,
        parsed.phone
      );
    } else if (parsed.orderId && parsed.phone) {
      order = await db.get<OrderRow>(
        `SELECT * FROM orders
         WHERE id = ?
           AND (customer_phone = ? OR shipping_phone = ?)
         LIMIT 1`,
        parsed.orderId,
        parsed.phone,
        parsed.phone
      );
    } else if (customer && (parsed.orderId || parsed.orderNumber)) {
      if (parsed.orderId) {
        order = await db.get<OrderRow>(
          `SELECT * FROM orders
           WHERE id = ? AND (customer_id = ? OR customer_phone = ?)
           LIMIT 1`,
          parsed.orderId,
          customer.id,
          customer.phone
        );
      } else if (parsed.orderNumber) {
        order = await db.get<OrderRow>(
          `SELECT * FROM orders
           WHERE UPPER(order_number) = UPPER(?)
             AND (customer_id = ? OR customer_phone = ?)
           LIMIT 1`,
          parsed.orderNumber,
          customer.id,
          customer.phone
        );
      }
    } else {
      throw new ApiError(
        'Provide orderNumber and mobile number, or sign in to submit a return',
        400,
        'ORDER_LOOKUP_REQUIRED'
      );
    }

    if (!order) {
      throw new ApiError(
        'Order not found for the provided details',
        404,
        'ORDER_NOT_FOUND'
      );
    }

    if (order.status !== 'Delivered') {
      throw new ApiError(
        `Returns and exchanges are only eligible for Delivered orders (current status: ${order.status})`,
        400,
        'ORDER_NOT_DELIVERED'
      );
    }

    const windowDays = Math.max(1, Number(settings.return_window_days ?? 7));
    const shipment = await db.get<ShipmentRow>(
      'SELECT * FROM shipments WHERE order_id = ? ORDER BY id DESC LIMIT 1',
      order.id
    );

    const deliveredRef = shipment?.delivered_at || order.updated_at;
    const deliveredDate = new Date(deliveredRef);
    if (!Number.isNaN(deliveredDate.getTime())) {
      const daysElapsed = (Date.now() - deliveredDate.getTime()) / (1000 * 60 * 60 * 24);
      if (daysElapsed > windowDays) {
        throw new ApiError(
          `The ${windowDays}-day return and exchange window for this order has expired`,
          400,
          'RETURN_WINDOW_EXPIRED'
        );
      }
    }

    const orderItems = await db.all<OrderItemRow & { stitch_type: string }>(
      `SELECT oi.*, p.stitch_type
       FROM order_items oi
       JOIN products p ON p.id = oi.product_id
       WHERE oi.order_id = ?
       ORDER BY oi.id ASC`,
      order.id
    );

    let targetItem: (OrderItemRow & { stitch_type: string }) | undefined;
    if (parsed.orderItemId != null) {
      targetItem = orderItems.find((i) => i.id === parsed.orderItemId);
      if (!targetItem) {
        throw new ApiError(
          'Selected order item does not belong to this order',
          400,
          'INVALID_ORDER_ITEM'
        );
      }
    }

    const includesUnstitched = targetItem
      ? targetItem.stitch_type === 'Unstitched'
      : orderItems.some((i) => i.stitch_type === 'Unstitched');

    if (includesUnstitched && parsed.uncutUnusedConfirmed !== true) {
      throw new ApiError(
        'Unstitched fabric sets can only be returned if uncut, unwashed, and unused. Please confirm this condition.',
        400,
        'UNSTITCHED_CONFIRMATION_REQUIRED'
      );
    }

    if (parsed.type === 'size_exchange' && !parsed.requestedSize.trim()) {
      throw new ApiError(
        'Please specify the replacement size for a size exchange',
        400,
        'REQUESTED_SIZE_REQUIRED'
      );
    }

    const refundAmount =
      parsed.type === 'return_refund'
        ? targetItem
          ? targetItem.line_total
          : order.total
        : 0;

    const nowIso = new Date().toISOString();

    const createdReturn = await db.transaction(async (tx) => {
      const res = await tx.run(
        `INSERT INTO returns (
           order_id, order_item_id, customer_phone, type, requested_size, reason,
           qc_status, status, refund_amount, admin_notes, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, 'pending', 'requested', ?, '', ?, ?)`,
        order.id,
        targetItem?.id ?? null,
        order.customer_phone,
        parsed.type,
        parsed.requestedSize.trim(),
        parsed.reason,
        refundAmount,
        nowIso,
        nowIso
      );

      const returnId = Number(res.lastInsertRowid);

      await tx.run(
        `UPDATE orders SET status = 'Return Requested', updated_at = ? WHERE id = ?`,
        nowIso,
        order.id
      );

      return tx.get<SafeReturnRow>(
        `SELECT ${SAFE_RETURN_COLUMNS} FROM returns WHERE id = ?`,
        returnId
      );
    });

    if (createdReturn) {
      await notifyOrderLifecycle({
        eventType: 'return_update',
        recipientPhone: order.customer_phone,
        recipientEmail: order.customer_email || undefined,
        orderId: order.id,
        payload: {
          returnId: createdReturn.id,
          orderNumber: order.order_number,
          type: parsed.type,
          status: 'requested',
          requestedSize: parsed.requestedSize.trim(),
        },
        db,
      });
    }

    return NextResponse.json(
      {
        returnRequest: createdReturn,
        orderNumber: order.order_number,
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
