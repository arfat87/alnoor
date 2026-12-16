import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/db';
import {
  getRazorpayWebhookSecret,
  verifyRazorpayWebhookSignature,
} from '@/lib/adapters/razorpay';
import { logNotificationEvent } from '@/lib/notifications';
import { handleApiError } from '@/lib/rbac';
import type { OrderRow, PaymentRow } from '@/types/domain';

export const dynamic = 'force-dynamic';

interface RazorpayWebhookPayload {
  event?: string;
  payload?: {
    payment?: {
      entity?: {
        id?: string;
        order_id?: string;
        status?: string;
        amount?: number;
        notes?: Record<string, string>;
      };
    };
    order?: {
      entity?: {
        id?: string;
        receipt?: string;
        status?: string;
        notes?: Record<string, string>;
      };
    };
    refund?: {
      entity?: {
        id?: string;
        payment_id?: string;
        amount?: number;
        status?: string;
      };
    };
  };
}

export async function POST(request: NextRequest) {
  try {
    const rawBody = await request.text();
    const signature = request.headers.get('x-razorpay-signature')?.trim() || '';

    const db = getDb();
    const webhookSecret = await getRazorpayWebhookSecret(db);
    if (!webhookSecret) {
      return NextResponse.json(
        {
          error: 'Razorpay webhook secret is not configured',
          code: 'WEBHOOK_UNCONFIGURED',
        },
        { status: 503 }
      );
    }

    if (!signature || !verifyRazorpayWebhookSignature(rawBody, signature, webhookSecret)) {
      return NextResponse.json(
        {
          error: 'Invalid Razorpay webhook signature',
          code: 'INVALID_WEBHOOK_SIGNATURE',
        },
        { status: 401 }
      );
    }

    let parsed: RazorpayWebhookPayload;
    try {
      parsed = JSON.parse(rawBody) as RazorpayWebhookPayload;
    } catch {
      return NextResponse.json(
        { error: 'Malformed JSON payload', code: 'INVALID_JSON' },
        { status: 400 }
      );
    }

    const event = (parsed.event || '').trim();
    const paymentEntity = parsed.payload?.payment?.entity;
    const orderEntity = parsed.payload?.order?.entity;
    const refundEntity = parsed.payload?.refund?.entity;

    const gatewayOrderId =
      paymentEntity?.order_id?.trim() || orderEntity?.id?.trim() || '';
    const gatewayPaymentId =
      paymentEntity?.id?.trim() || refundEntity?.payment_id?.trim() || '';
    const noteOrderIdRaw =
      paymentEntity?.notes?.orderId || orderEntity?.notes?.orderId || '';
    const noteOrderId = /^\d+$/.test(noteOrderIdRaw) ? Number(noteOrderIdRaw) : 0;

    // Locate matching payment/order record
    let paymentRow: PaymentRow | undefined;
    if (gatewayOrderId) {
      paymentRow = await db.get<PaymentRow>(
        'SELECT * FROM payments WHERE gateway_order_id = ? LIMIT 1',
        gatewayOrderId
      );
    }
    if (!paymentRow && gatewayPaymentId) {
      paymentRow = await db.get<PaymentRow>(
        'SELECT * FROM payments WHERE gateway_payment_id = ? LIMIT 1',
        gatewayPaymentId
      );
    }
    if (!paymentRow && noteOrderId > 0) {
      paymentRow = await db.get<PaymentRow>(
        'SELECT * FROM payments WHERE order_id = ? LIMIT 1',
        noteOrderId
      );
    }

    if (!paymentRow) {
      return NextResponse.json({
        ok: true,
        event,
        handled: false,
        reason: 'order_not_found',
      });
    }

    const nowIso = new Date().toISOString();
    let lateCaptureOrderId: number | null = null;
    let lateCaptureOrderNumber = '';

    const outcome = await db.transaction(async (tx) => {
      const freshOrder = await tx.get<OrderRow>(
        'SELECT * FROM orders WHERE id = ? LIMIT 1',
        paymentRow.order_id
      );
      const freshPayment = await tx.get<PaymentRow>(
        'SELECT * FROM payments WHERE order_id = ? LIMIT 1',
        paymentRow.order_id
      );

      if (!freshOrder || !freshPayment) {
        return { handled: false, action: 'not_found' };
      }

      if (event === 'payment.captured' || event === 'order.paid') {
        if (freshPayment.status === 'captured' && freshOrder.payment_status === 'paid') {
          return { handled: true, action: 'already_captured' };
        }

        if (freshOrder.status === 'Pending Payment' && freshOrder.stock_restocked === 0) {
          await tx.run(
            `UPDATE payments
             SET status = 'captured',
                 gateway_payment_id = COALESCE(NULLIF(?, ''), gateway_payment_id),
                 settled_at = COALESCE(settled_at, ?),
                 raw_json = ?,
                 updated_at = ?
             WHERE order_id = ?`,
            gatewayPaymentId,
            nowIso,
            rawBody,
            nowIso,
            freshOrder.id
          );

          await tx.run(
            `UPDATE orders
             SET status = 'Confirmed',
                 payment_status = 'paid',
                 updated_at = ?
             WHERE id = ?`,
            nowIso,
            freshOrder.id
          );

          return { handled: true, action: 'captured' };
        }

        // Late capture on an already cancelled/restocked order: record webhook without corrupting stock
        await tx.run(
          `UPDATE payments
           SET gateway_payment_id = COALESCE(NULLIF(?, ''), gateway_payment_id),
               raw_json = ?,
               updated_at = ?
           WHERE order_id = ?`,
          gatewayPaymentId,
          rawBody,
          nowIso,
          freshOrder.id
        );
        lateCaptureOrderId = freshOrder.id;
        lateCaptureOrderNumber = freshOrder.order_number;
        return { handled: true, action: 'late_capture_flagged' };
      }

      if (event === 'payment.failed') {
        if (freshPayment.status === 'captured' || freshOrder.payment_status === 'paid') {
          return { handled: true, action: 'ignored_already_paid' };
        }

        if (freshOrder.status === 'Pending Payment' && freshOrder.stock_restocked === 0) {
          const orderItems = await tx.all<{ variant_id: number; quantity: number }>(
            'SELECT variant_id, quantity FROM order_items WHERE order_id = ?',
            freshOrder.id
          );
          for (const item of orderItems) {
            await tx.run(
              'UPDATE variants SET stock = stock + ? WHERE id = ?',
              item.quantity,
              item.variant_id
            );
          }

          await tx.run(
            `UPDATE orders
             SET status = 'Cancelled',
                 payment_status = 'failed',
                 stock_restocked = 1,
                 updated_at = ?
             WHERE id = ?`,
            nowIso,
            freshOrder.id
          );

          await tx.run(
            `UPDATE payments
             SET status = 'failed',
                 gateway_payment_id = COALESCE(NULLIF(?, ''), gateway_payment_id),
                 raw_json = ?,
                 updated_at = ?
             WHERE order_id = ?`,
            gatewayPaymentId,
            rawBody,
            nowIso,
            freshOrder.id
          );

          return { handled: true, action: 'failed_and_restocked' };
        }

        return { handled: true, action: 'already_failed_or_restocked' };
      }

      if (event === 'refund.processed') {
        if (freshPayment.status !== 'refunded') {
          await tx.run(
            `UPDATE payments
             SET status = 'refunded',
                 raw_json = ?,
                 updated_at = ?
             WHERE order_id = ?`,
            rawBody,
            nowIso,
            freshOrder.id
          );
        }

        if (freshOrder.payment_status !== 'refunded') {
          const nextOrderStatus =
            freshOrder.status === 'Return Received' ||
            freshOrder.status === 'Return Requested' ||
            freshOrder.status === 'Cancelled'
              ? 'Refunded'
              : freshOrder.status;

          await tx.run(
            `UPDATE orders
             SET payment_status = 'refunded',
                 status = ?,
                 updated_at = ?
             WHERE id = ?`,
            nextOrderStatus,
            nowIso,
            freshOrder.id
          );
        }

        return { handled: true, action: 'refunded' };
      }

      return { handled: false, action: 'ignored_event' };
    });

    if (lateCaptureOrderId !== null) {
      await logNotificationEvent({
        eventType: 'order_placed',
        channel: 'admin_alert',
        recipient: 'owner@alnoorindia.in',
        orderId: lateCaptureOrderId,
        payload: {
          alert: 'late_razorpay_capture_on_cancelled_order',
          orderNumber: lateCaptureOrderNumber,
          gatewayPaymentId,
          event,
        },
        status: 'logged',
        db,
      });
    }

    return NextResponse.json({
      ok: true,
      event,
      ...outcome,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
