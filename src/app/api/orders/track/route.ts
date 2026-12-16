import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/db';
import { getCurrentCustomer } from '@/lib/auth';
import { enforceRateLimit, getClientIp } from '@/lib/rate-limit';
import { ApiError, handleApiError } from '@/lib/rbac';
import { indianPhoneSchema } from '@/lib/validators';
import type {
  OrderItemRow,
  OrderRow,
  ReturnRow,
  ShipmentRow,
} from '@/types/domain';

export const dynamic = 'force-dynamic';

type SafeReturnRow = Omit<ReturnRow, 'admin_notes'>;

const PROGRESS_STEPS = [
  'Placed',
  'Confirmed',
  'Packed',
  'Shipped',
  'Out for Delivery',
  'Delivered',
] as const;

function maskEmail(email: string): string {
  const trimmed = (email || '').trim();
  const atIdx = trimmed.indexOf('@');
  if (atIdx <= 0) return '';
  const local = trimmed.slice(0, atIdx);
  const domain = trimmed.slice(atIdx + 1);
  return `${local[0]}***@${domain}`;
}

function buildTimeline(order: OrderRow, shipment: ShipmentRow | null) {
  const status = order.status;
  if (status === 'Cancelled' || status === 'RTO') {
    return [
      { label: 'Order Placed', completed: true, current: false, timestamp: order.created_at },
      ...(shipment?.shipped_at
        ? [{ label: 'Shipped', completed: true, current: false, timestamp: shipment.shipped_at }]
        : []),
      { label: status, completed: true, current: true, timestamp: order.updated_at },
    ];
  }

  let currentIdx = 0;
  if (status === 'Confirmed') currentIdx = 1;
  else if (status === 'Packed') currentIdx = 2;
  else if (status === 'Shipped') currentIdx = 3;
  else if (status === 'Out for Delivery') currentIdx = 4;
  else if (
    status === 'Delivered' ||
    status === 'Return Requested' ||
    status === 'Return Received' ||
    status === 'Refunded' ||
    status === 'Exchange Sent'
  ) {
    currentIdx = 5;
  }

  const timeline = PROGRESS_STEPS.map((label, idx) => ({
    label:
      idx === 0 && status === 'Placed (COD Unconfirmed)'
        ? 'Placed (Awaiting COD Confirmation)'
        : idx === 0 && status === 'Pending Payment'
        ? 'Pending Payment'
        : label,
    completed: idx <= currentIdx,
    current:
      idx === currentIdx &&
      !status.startsWith('Return') &&
      status !== 'Refunded' &&
      status !== 'Exchange Sent',
    timestamp:
      idx === 0
        ? order.created_at
        : idx === 3
        ? shipment?.shipped_at ?? null
        : idx === 5
        ? shipment?.delivered_at ?? null
        : idx <= currentIdx
        ? order.updated_at
        : null,
  }));

  if (
    status === 'Return Requested' ||
    status === 'Return Received' ||
    status === 'Refunded' ||
    status === 'Exchange Sent'
  ) {
    timeline.push({
      label: status,
      completed: true,
      current: true,
      timestamp: order.updated_at,
    });
  }

  return timeline;
}

export async function GET(request: NextRequest) {
  try {
    const db = getDb();
    const ip = getClientIp(request);
    await enforceRateLimit(db, `track:${ip}`, 30, 300);

    const { searchParams } = new URL(request.url);
    const orderNumber = searchParams.get('orderNumber')?.trim() || '';
    const rawPhone = searchParams.get('phone')?.trim() || '';

    if (!orderNumber) {
      throw new ApiError('Order number is required', 400, 'ORDER_NUMBER_REQUIRED');
    }
    const phone = indianPhoneSchema.parse(rawPhone);

    const order = await db.get<OrderRow>(
      `SELECT * FROM orders
       WHERE UPPER(order_number) = UPPER(?)
         AND (customer_phone = ? OR shipping_phone = ?)
       LIMIT 1`,
      orderNumber,
      phone,
      phone
    );

    if (!order) {
      throw new ApiError(
        'No order found matching that order number and mobile number',
        404,
        'ORDER_NOT_FOUND'
      );
    }

    const items = await db.all<OrderItemRow & { image_url: string }>(
      `SELECT oi.*,
              COALESCE(
                (SELECT url FROM product_images pi
                 WHERE pi.product_id = oi.product_id
                 ORDER BY pi.is_primary DESC, pi.sort_order ASC, pi.id ASC
                 LIMIT 1),
                ''
              ) AS image_url
       FROM order_items oi
       WHERE oi.order_id = ?
       ORDER BY oi.id ASC`,
      order.id
    );

    const shipment =
      (await db.get<ShipmentRow>(
        'SELECT * FROM shipments WHERE order_id = ? ORDER BY id DESC LIMIT 1',
        order.id
      )) ?? null;

    const payment =
      (await db.get<{
        gateway: string;
        method: string;
        amount: number;
        status: string;
        settled_at: string | null;
        created_at: string;
      }>(
        `SELECT gateway, method, amount, status, settled_at, created_at
         FROM payments
         WHERE order_id = ?
         LIMIT 1`,
        order.id
      )) ?? null;

    const returns = await db.all<SafeReturnRow>(
      `SELECT id, order_id, order_item_id, customer_phone, type, requested_size,
              reason, qc_status, status, refund_amount, refund_reference, created_at, updated_at
       FROM returns
       WHERE order_id = ?
       ORDER BY id DESC`,
      order.id
    );

    const customer = await getCurrentCustomer();
    const isOwner = Boolean(
      customer &&
        (order.customer_id === customer.id || order.customer_phone === customer.phone)
    );

    const { receipt_token: _receiptToken, ...orderWithoutToken } = order;
    void _receiptToken;

    const publicOrder = isOwner
      ? orderWithoutToken
      : {
          ...orderWithoutToken,
          customer_email: maskEmail(order.customer_email),
          shipping_line1: `${order.shipping_city}, ${order.shipping_state} - ${order.shipping_pincode}`,
          shipping_line2: '',
          notes: '',
        };

    return NextResponse.json({
      order: publicOrder,
      items,
      shipment,
      payment,
      returns,
      timeline: buildTimeline(order, shipment),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
