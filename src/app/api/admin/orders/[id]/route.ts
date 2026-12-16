import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb, getPublicStoreSettings, getStoreSettings } from '@/db';
import { refundRazorpayPayment, type RazorpayRefundResult } from '@/lib/adapters/razorpay';
import { buildCodConfirmWhatsAppLink, buildOrderTrackingWhatsAppLink } from '@/lib/adapters/whatsapp';
import { notifyOrderLifecycle } from '@/lib/notifications';
import {
  ApiError,
  AuthError,
  handleApiError,
  hasPermission,
  requireStaff,
  requireStaffSession,
} from '@/lib/rbac';
import {
  isValidOrderTransition,
  type OrderItemRow,
  type OrderRow,
  type OrderStatus,
  type PaymentRow,
  type Permission,
  type ReturnRow,
  type ShipmentRow,
  type StaffRole,
} from '@/types/domain';
import { parsePositiveIntId, restoreOrderStockIdempotent } from '@/app/api/admin/_helpers';

export const dynamic = 'force-dynamic';

const orderStatusSchema = z.enum([
  'Pending Payment',
  'Placed (COD Unconfirmed)',
  'Confirmed',
  'Packed',
  'Shipped',
  'Out for Delivery',
  'Delivered',
  'Cancelled',
  'RTO',
  'Return Requested',
  'Return Received',
  'Refunded',
  'Exchange Sent',
]);

const orderPatchSchema = z.object({
  status: orderStatusSchema.optional(),
  notes: z.string().trim().max(1000).optional(),
  triggerRefund: z.boolean().optional(),
});

const ANY_ORDER_MUTATION_PERMISSIONS: Permission[] = [
  'orders:confirm_cod',
  'orders:pack',
  'orders:ship',
  'orders:cancel_rto',
  'returns:manage',
  'payments:write',
];

function getPreQueryPermissionsForStatus(toStatus: OrderStatus): Permission[] {
  switch (toStatus) {
    case 'Confirmed':
      return ['orders:confirm_cod', 'payments:write'];
    case 'Packed':
      return ['orders:pack'];
    case 'Shipped':
    case 'Out for Delivery':
    case 'Delivered':
      return ['orders:ship'];
    case 'Cancelled':
    case 'RTO':
      return ['orders:cancel_rto'];
    case 'Return Requested':
      return ['returns:manage', 'orders:cancel_rto'];
    case 'Return Received':
    case 'Refunded':
    case 'Exchange Sent':
      return ['returns:manage'];
    default:
      return ['orders:confirm_cod', 'payments:write'];
  }
}

function getRequiredPermissionsForTransition(
  fromStatus: OrderStatus,
  toStatus: OrderStatus,
  paymentMethod: string
): Permission[] {
  switch (toStatus) {
    case 'Confirmed':
      if (fromStatus === 'Placed (COD Unconfirmed)' || paymentMethod === 'COD') {
        return ['orders:confirm_cod'];
      }
      return ['payments:write'];
    case 'Packed':
      return ['orders:pack'];
    case 'Shipped':
    case 'Out for Delivery':
    case 'Delivered':
      return ['orders:ship'];
    case 'Cancelled':
    case 'RTO':
      return ['orders:cancel_rto'];
    case 'Return Requested':
      return ['returns:manage', 'orders:cancel_rto'];
    case 'Return Received':
    case 'Refunded':
    case 'Exchange Sent':
      return ['returns:manage'];
    default:
      return ['orders:confirm_cod'];
  }
}

function assertRoleHasAnyPermission(role: StaffRole, permissions: Permission[]): void {
  const allowed = permissions.some((p) => hasPermission(role, p));
  if (!allowed) {
    throw new AuthError(
      `Role "${role}" is not permitted to perform this order action (${permissions.join(' or ')})`,
      403,
      'FORBIDDEN'
    );
  }
}

async function findOrderByParam(rawId: string): Promise<OrderRow | undefined> {
  const db = getDb();
  if (/^\d+$/.test(rawId)) {
    const id = parsePositiveIntId(rawId, 'order ID');
    return db.get<OrderRow>('SELECT * FROM orders WHERE id = ?', id);
  }
  return db.get<OrderRow>('SELECT * FROM orders WHERE order_number = ?', rawId);
}

async function getOrderBundle(orderId: number) {
  const db = getDb();
  const order = (await db.get<OrderRow>('SELECT * FROM orders WHERE id = ?', orderId))!;
  const items = await db.all<OrderItemRow>(
    'SELECT * FROM order_items WHERE order_id = ? ORDER BY id ASC',
    orderId
  );
  const payment =
    (await db.get<PaymentRow>('SELECT * FROM payments WHERE order_id = ? LIMIT 1', orderId)) ??
    null;
  const shipments = await db.all<ShipmentRow>(
    'SELECT * FROM shipments WHERE order_id = ? ORDER BY id DESC',
    orderId
  );
  const shipment = shipments[0] ?? null;
  const returns = await db.all<ReturnRow>(
    'SELECT * FROM returns WHERE order_id = ? ORDER BY created_at DESC',
    orderId
  );
  const notifications = await db.all(
    'SELECT * FROM notification_logs WHERE order_id = ? ORDER BY created_at DESC',
    orderId
  );

  const pubStore = await getPublicStoreSettings(db);
  const allSettings = await getStoreSettings(db);
  const store = {
    ...pubStore,
    pan: allSettings.pan || '',
  };

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
  const trackingUrl = shipment?.tracking_url
    ? shipment.tracking_url.startsWith('http')
      ? shipment.tracking_url
      : `${siteUrl}${shipment.tracking_url}`
    : `${siteUrl}/track-order?orderNumber=${encodeURIComponent(order.order_number)}`;

  return {
    order,
    items,
    payment,
    shipment,
    shipments,
    returns,
    notifications,
    store,
    whatsappLinks: {
      codConfirmUrl: buildCodConfirmWhatsAppLink({
        customerPhone: order.customer_phone,
        customerName: order.customer_name,
        orderNumber: order.order_number,
        total: order.total,
      }),
      trackingUrl: buildOrderTrackingWhatsAppLink({
        customerPhone: order.customer_phone,
        orderNumber: order.order_number,
        awbNumber: shipment?.awb_number,
        trackingUrl,
      }),
    },
  };
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireStaff('orders:read');
    const { id } = await context.params;
    const order = await findOrderByParam(id);
    if (!order) {
      throw new ApiError('Order not found', 404, 'ORDER_NOT_FOUND');
    }
    return NextResponse.json(await getOrderBundle(order.id));
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { staff } = await requireStaffSession();

    const body = await request.json();
    const parsed = orderPatchSchema.parse(body);

    // M1 Status Oracle prevention: check coarse role permission BEFORE querying the order or validating transitions
    if (parsed.status) {
      assertRoleHasAnyPermission(staff.role, getPreQueryPermissionsForStatus(parsed.status));
    } else if (parsed.notes !== undefined) {
      assertRoleHasAnyPermission(staff.role, [
        'orders:confirm_cod',
        'orders:pack',
        'orders:ship',
        'orders:cancel_rto',
        'returns:manage',
      ]);
    } else {
      assertRoleHasAnyPermission(staff.role, ANY_ORDER_MUTATION_PERMISSIONS);
      throw new ApiError('No order updates provided', 400, 'NO_CHANGES');
    }

    const { id } = await context.params;
    const order = await findOrderByParam(id);
    if (!order) {
      throw new ApiError('Order not found', 404, 'ORDER_NOT_FOUND');
    }

    const targetStatus = parsed.status;
    const statusChanging = Boolean(targetStatus && targetStatus !== order.status);

    if (statusChanging && targetStatus) {
      // Exact permission check before transition validation so unauthorized roles never probe states
      const requiredPerms = getRequiredPermissionsForTransition(
        order.status,
        targetStatus,
        order.payment_method
      );
      assertRoleHasAnyPermission(staff.role, requiredPerms);

      if (!isValidOrderTransition(order.status, targetStatus)) {
        throw new ApiError(
          `Invalid order status transition from "${order.status}" to "${targetStatus}"`,
          400,
          'INVALID_STATUS_TRANSITION'
        );
      }

      if (
        order.status === 'Pending Payment' &&
        targetStatus === 'Confirmed' &&
        (order.payment_status === 'failed' || order.stock_restocked === 1)
      ) {
        throw new ApiError(
          'Cannot confirm an order whose payment failed or stock has already been restocked',
          409,
          'PAYMENT_FAILED_OR_RESTOCKED'
        );
      }
    } else if (parsed.notes === undefined) {
      if (targetStatus && targetStatus === order.status) {
        throw new ApiError(
          `Invalid order status transition from "${order.status}" to "${targetStatus}"`,
          400,
          'INVALID_STATUS_TRANSITION'
        );
      }
      throw new ApiError('No order updates provided', 400, 'NO_CHANGES');
    }

    const db = getDb();
    const nowIso = new Date().toISOString();
    let restocked = false;
    let refundResult: RazorpayRefundResult | null = null;
    let refundPending = false;

    // If cancelling a paid Razorpay order, initiate live/sandbox refund when requested
    if (statusChanging && targetStatus === 'Cancelled' && order.payment_status === 'paid') {
      const paymentRow = await db.get<PaymentRow>(
        'SELECT * FROM payments WHERE order_id = ? LIMIT 1',
        order.id
      );
      if (
        parsed.triggerRefund &&
        paymentRow &&
        (paymentRow.gateway === 'razorpay_live' || paymentRow.gateway === 'razorpay_sandbox') &&
        paymentRow.gateway_payment_id
      ) {
        refundResult = await refundRazorpayPayment(paymentRow.gateway_payment_id, order.total, {
          orderId: String(order.id),
          orderNumber: order.order_number,
          reason: 'order_cancelled',
        });
      } else {
        refundPending = true;
      }
    }

    await db.transaction(async (tx) => {
      if (statusChanging && targetStatus) {
        const nextCodConfirmedAt =
          targetStatus === 'Confirmed' &&
          order.payment_method === 'COD' &&
          !order.cod_confirmed_at
            ? nowIso
            : order.cod_confirmed_at;

        const baseNotes = parsed.notes !== undefined ? parsed.notes : order.notes;
        let finalNotes = baseNotes;
        if (refundResult) {
          const tag = `[Refund ${refundResult.refundId} (${refundResult.mode})]`;
          finalNotes = finalNotes ? `${finalNotes}\n${tag}` : tag;
        } else if (refundPending) {
          const tag = '[Paid order cancelled - refund pending]';
          finalNotes = finalNotes ? `${finalNotes}\n${tag}` : tag;
        }

        await tx.run(
          `UPDATE orders
           SET status = ?,
               cod_confirmed_at = ?,
               notes = ?,
               updated_at = ?
           WHERE id = ?`,
          targetStatus,
          nextCodConfirmedAt,
          finalNotes,
          nowIso,
          order.id
        );

        if (targetStatus === 'Out for Delivery') {
          await tx.run(
            `UPDATE shipments
             SET status = 'out_for_delivery', updated_at = ?
             WHERE order_id = ?`,
            nowIso,
            order.id
          );
        } else if (targetStatus === 'Delivered') {
          await tx.run(
            `UPDATE shipments
             SET status = 'delivered',
                 delivered_at = COALESCE(delivered_at, ?),
                 updated_at = ?
             WHERE order_id = ?`,
            nowIso,
            nowIso,
            order.id
          );

          if (order.payment_method === 'COD') {
            await tx.run(
              `UPDATE orders
               SET payment_status = 'cod_collected', updated_at = ?
               WHERE id = ?`,
              nowIso,
              order.id
            );

            await tx.run(
              `UPDATE payments
               SET status = 'cod_collected',
                   settled_at = COALESCE(settled_at, ?),
                   updated_at = ?
               WHERE order_id = ?`,
              nowIso,
              nowIso,
              order.id
            );
          }
        } else if (targetStatus === 'RTO') {
          await tx.run(
            `UPDATE shipments
             SET status = 'rto', updated_at = ?
             WHERE order_id = ?`,
            nowIso,
            order.id
          );

          if (order.payment_status === 'cod_pending') {
            await tx.run(
              `UPDATE orders
               SET payment_status = 'failed', updated_at = ?
               WHERE id = ?`,
              nowIso,
              order.id
            );

            await tx.run(
              `UPDATE payments
               SET status = 'failed', updated_at = ?
               WHERE order_id = ? AND status IN ('created', 'cod_pending')`,
              nowIso,
              order.id
            );
          }

          restocked = await restoreOrderStockIdempotent(tx, order.id);
        } else if (targetStatus === 'Cancelled') {
          if (order.payment_status === 'pending' || order.payment_status === 'cod_pending') {
            await tx.run(
              `UPDATE orders
               SET payment_status = 'failed', updated_at = ?
               WHERE id = ?`,
              nowIso,
              order.id
            );

            await tx.run(
              `UPDATE payments
               SET status = 'failed', updated_at = ?
               WHERE order_id = ? AND status IN ('created', 'cod_pending')`,
              nowIso,
              order.id
            );
          } else if (refundResult) {
            await tx.run(
              `UPDATE orders
               SET payment_status = 'refunded', updated_at = ?
               WHERE id = ?`,
              nowIso,
              order.id
            );

            await tx.run(
              `UPDATE payments
               SET status = 'refunded', updated_at = ?
               WHERE order_id = ?`,
              nowIso,
              order.id
            );
          }

          restocked = await restoreOrderStockIdempotent(tx, order.id);
        }
      } else if (parsed.notes !== undefined) {
        await tx.run(
          'UPDATE orders SET notes = ?, updated_at = ? WHERE id = ?',
          parsed.notes,
          nowIso,
          order.id
        );
      }
    });

    if (statusChanging && targetStatus === 'Delivered') {
      await notifyOrderLifecycle({
        eventType: 'order_delivered_review',
        recipientPhone: order.customer_phone,
        recipientEmail: order.customer_email || undefined,
        orderId: order.id,
        payload: {
          orderNumber: order.order_number,
          customerName: order.customer_name,
          deliveredAt: nowIso,
        },
        db,
      });
    }

    return NextResponse.json({
      ...(await getOrderBundle(order.id)),
      restocked,
      refund: refundResult,
      refundPending,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
