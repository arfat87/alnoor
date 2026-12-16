import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb } from '@/db';
import { refundRazorpayPayment } from '@/lib/adapters/razorpay';
import { notifyOrderLifecycle } from '@/lib/notifications';
import { ApiError, handleApiError, requireStaff } from '@/lib/rbac';
import type {
  OrderRow,
  PaymentRow,
  ReturnQcStatus,
  ReturnRow,
  ReturnStatus,
} from '@/types/domain';
import { parsePositiveIntId, restoreOrderStockIdempotent } from '@/app/api/admin/_helpers';

export const dynamic = 'force-dynamic';

const RETURN_TRANSITIONS: Record<ReturnStatus, readonly ReturnStatus[]> = {
  requested: ['approved', 'rejected'],
  approved: ['received', 'rejected'],
  received: ['refunded', 'exchange_sent', 'rejected'],
  refunded: [],
  exchange_sent: [],
  rejected: [],
};

const returnPatchSchema = z.object({
  status: z
    .enum(['requested', 'approved', 'received', 'refunded', 'exchange_sent', 'rejected'])
    .optional(),
  qcStatus: z.enum(['pending', 'passed', 'failed']).optional(),
  qc_status: z.enum(['pending', 'passed', 'failed']).optional(),
  refundAmount: z.coerce.number().min(0).optional(),
  refund_amount: z.coerce.number().min(0).optional(),
  adminNotes: z.string().trim().max(1000).optional(),
  admin_notes: z.string().trim().max(1000).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireStaff('returns:manage');
    const { id } = await context.params;
    const returnId = parsePositiveIntId(id, 'return ID');

    const body = await request.json();
    const parsed = returnPatchSchema.parse(body);

    const db = getDb();
    const existing = await db.get<ReturnRow>(
      'SELECT * FROM returns WHERE id = ?',
      returnId
    );

    if (!existing) {
      throw new ApiError('Return request not found', 404, 'RETURN_NOT_FOUND');
    }

    const order = await db.get<OrderRow>(
      'SELECT * FROM orders WHERE id = ?',
      existing.order_id
    );

    if (!order) {
      throw new ApiError('Associated order not found', 404, 'ORDER_NOT_FOUND');
    }

    const nextStatus: ReturnStatus = parsed.status ?? existing.status;
    const nextQcStatus: ReturnQcStatus =
      parsed.qcStatus ?? parsed.qc_status ?? existing.qc_status;
    const nextRefundAmount =
      parsed.refundAmount ?? parsed.refund_amount ?? existing.refund_amount;
    const nextAdminNotes =
      parsed.adminNotes ?? parsed.admin_notes ?? existing.admin_notes;

    if (nextStatus !== existing.status) {
      const allowed = RETURN_TRANSITIONS[existing.status] ?? [];
      if (!allowed.includes(nextStatus)) {
        throw new ApiError(
          `Invalid return status transition from "${existing.status}" to "${nextStatus}"`,
          400,
          'INVALID_RETURN_TRANSITION'
        );
      }
    }

    let refundReference = existing.refund_reference ?? '';
    if (nextStatus === 'refunded' && existing.status !== 'refunded') {
      const payment = await db.get<PaymentRow>(
        'SELECT * FROM payments WHERE order_id = ? LIMIT 1',
        order.id
      );

      if (
        payment &&
        (payment.gateway === 'razorpay_live' || payment.gateway === 'razorpay_sandbox') &&
        payment.gateway_payment_id &&
        order.payment_status === 'paid'
      ) {
        const refundAmount = nextRefundAmount > 0 ? nextRefundAmount : order.total;
        const refundRes = await refundRazorpayPayment(
          payment.gateway_payment_id,
          refundAmount,
          {
            orderId: String(order.id),
            returnId: String(returnId),
          }
        );
        refundReference = refundRes.refundId;
      }
    }

    const nowIso = new Date().toISOString();
    let restocked = false;

    await db.transaction(async (tx) => {
      await tx.run(
        `UPDATE returns
         SET status = ?,
             qc_status = ?,
             refund_amount = ?,
             refund_reference = ?,
             admin_notes = ?,
             updated_at = ?
         WHERE id = ?`,
        nextStatus,
        nextQcStatus,
        nextRefundAmount,
        refundReference,
        nextAdminNotes,
        nowIso,
        returnId
      );

      if (nextStatus === 'received') {
        await tx.run(
          'UPDATE orders SET status = ?, updated_at = ? WHERE id = ?',
          'Return Received',
          nowIso,
          order.id
        );
      } else if (nextStatus === 'refunded') {
        await tx.run(
          `UPDATE orders
           SET status = 'Refunded',
               payment_status = 'refunded',
               updated_at = ?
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

        if (nextQcStatus === 'passed') {
          restocked = await restoreOrderStockIdempotent(tx, order.id, existing.order_item_id);
        }
      } else if (nextStatus === 'exchange_sent') {
        await tx.run(
          'UPDATE orders SET status = ?, updated_at = ? WHERE id = ?',
          'Exchange Sent',
          nowIso,
          order.id
        );
      } else if (nextStatus === 'rejected') {
        if (order.status === 'Return Requested') {
          await tx.run(
            'UPDATE orders SET status = ?, updated_at = ? WHERE id = ?',
            'Delivered',
            nowIso,
            order.id
          );
        }
      }
    });

    const updatedReturn = (await db.get<ReturnRow>(
      'SELECT * FROM returns WHERE id = ?',
      returnId
    ))!;
    const updatedOrder = (await db.get<OrderRow>(
      'SELECT * FROM orders WHERE id = ?',
      order.id
    ))!;

    await notifyOrderLifecycle({
      eventType: 'return_update',
      recipientPhone: existing.customer_phone,
      recipientEmail: order.customer_email || undefined,
      orderId: order.id,
      payload: {
        returnId,
        orderNumber: order.order_number,
        status: updatedReturn.status,
        qcStatus: updatedReturn.qc_status,
        refundAmount: updatedReturn.refund_amount,
        refundReference: updatedReturn.refund_reference || undefined,
        restocked,
      },
      db,
    });

    return NextResponse.json({
      returnRequest: updatedReturn,
      order: updatedOrder,
      restocked,
      refundReference: refundReference || null,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
