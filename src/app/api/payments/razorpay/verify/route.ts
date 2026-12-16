import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/db';
import { getRazorpayMode, verifyRazorpaySignature } from '@/lib/adapters/razorpay';
import { ApiError, handleApiError } from '@/lib/rbac';
import { razorpayVerifySchema } from '@/lib/validators';
import type { OrderRow, PaymentRow } from '@/types/domain';

export const dynamic = 'force-dynamic';

function buildMinimalConfirmation(order: OrderRow, payment: PaymentRow) {
  return {
    orderId: order.id,
    orderNumber: order.order_number,
    receiptToken: order.receipt_token ?? '',
    status: order.status,
    paymentStatus: order.payment_status,
    total: order.total,
    order: {
      id: order.id,
      order_number: order.order_number,
      status: order.status,
      payment_status: order.payment_status,
      total: order.total,
      stock_restocked: order.stock_restocked,
      receipt_token: order.receipt_token ?? '',
    },
    payment: {
      id: payment.id,
      status: payment.status,
      method: payment.method,
      gateway: payment.gateway,
      gateway_order_id: payment.gateway_order_id,
      gateway_payment_id: payment.gateway_payment_id,
    },
  };
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const parsed = razorpayVerifySchema.parse(body);

    const db = getDb();
    const order = await db.get<OrderRow>(
      'SELECT * FROM orders WHERE id = ? LIMIT 1',
      parsed.orderId
    );

    if (!order) {
      throw new ApiError('Order not found', 404, 'ORDER_NOT_FOUND');
    }

    const payment = await db.get<PaymentRow>(
      'SELECT * FROM payments WHERE order_id = ? LIMIT 1',
      order.id
    );

    if (!payment) {
      throw new ApiError('Payment record not found', 404, 'PAYMENT_NOT_FOUND');
    }

    if (order.payment_method === 'COD' || payment.gateway === 'cod') {
      throw new ApiError(
        'Cash on Delivery orders cannot be verified via Razorpay',
        400,
        'COD_NOT_RAZORPAY'
      );
    }

    if (!payment.gateway_order_id || payment.gateway_order_id !== parsed.gatewayOrderId) {
      throw new ApiError('Gateway order ID mismatch', 400, 'GATEWAY_ORDER_MISMATCH');
    }

    const currentMode = await getRazorpayMode(db);
    if (payment.gateway === 'razorpay_live' && currentMode !== 'live') {
      throw new ApiError(
        'Live Razorpay credentials are required to verify a live payment',
        409,
        'GATEWAY_MODE_MISMATCH'
      );
    }

    const verification = await verifyRazorpaySignature({
      gatewayOrderId: parsed.gatewayOrderId,
      gatewayPaymentId: parsed.gatewayPaymentId,
      gatewaySignature: parsed.gatewaySignature,
      sandboxOutcome: parsed.sandboxOutcome,
      gateway: payment.gateway,
    });

    if (payment.gateway === 'razorpay_live' && verification.mode !== 'live') {
      throw new ApiError(
        'Live payment cannot be verified in sandbox mode',
        409,
        'GATEWAY_MODE_MISMATCH'
      );
    }

    const isLiveVerification =
      payment.gateway === 'razorpay_live' || verification.mode === 'live';

    const isSuccess = isLiveVerification
      ? verification.valid
      : verification.valid && parsed.sandboxOutcome !== 'fail';

    if (
      order.stock_restocked === 1 ||
      payment.status === 'failed' ||
      order.payment_status === 'failed'
    ) {
      throw new ApiError(
        'Payment has already failed or stock has already been restored for this order',
        409,
        'INVALID_PAYMENT_STATE'
      );
    }

    if (payment.status === 'captured' || order.payment_status === 'paid') {
      if (!isSuccess) {
        throw new ApiError(
          'Payment has already been captured for this order',
          409,
          'ALREADY_PAID'
        );
      }
      if (
        order.status === 'Cancelled' ||
        order.status === 'RTO' ||
        order.status === 'Refunded'
      ) {
        throw new ApiError(
          `Order is in terminal state "${order.status}"`,
          409,
          'INVALID_PAYMENT_STATE'
        );
      }
      return NextResponse.json({
        verified: true,
        mode: verification.mode,
        ...buildMinimalConfirmation(order, payment),
      });
    }

    if (order.status !== 'Pending Payment') {
      throw new ApiError(
        `Order cannot be verified in "${order.status}" state`,
        409,
        'INVALID_PAYMENT_STATE'
      );
    }

    const nowIso = new Date().toISOString();

    if (isSuccess) {
      await db.transaction(async (tx) => {
        const freshOrder = await tx.get<OrderRow>(
          'SELECT * FROM orders WHERE id = ? LIMIT 1',
          order.id
        );
        const freshPayment = await tx.get<PaymentRow>(
          'SELECT * FROM payments WHERE order_id = ? LIMIT 1',
          order.id
        );

        if (!freshOrder || !freshPayment) {
          throw new ApiError('Order or payment record not found', 404, 'ORDER_NOT_FOUND');
        }

        if (freshPayment.status === 'captured' || freshOrder.payment_status === 'paid') {
          return;
        }

        if (
          freshOrder.stock_restocked === 1 ||
          freshPayment.status === 'failed' ||
          freshOrder.payment_status === 'failed' ||
          freshOrder.status !== 'Pending Payment'
        ) {
          throw new ApiError(
            'Order state changed and can no longer be confirmed',
            409,
            'INVALID_PAYMENT_STATE'
          );
        }

        const payId = parsed.gatewayPaymentId || `pay_sbx_${order.order_number}`;
        const paySig = parsed.gatewaySignature || 'sandbox_verified';

        await tx.run(
          `UPDATE payments
           SET status = 'captured',
               gateway_payment_id = ?,
               gateway_signature = ?,
               settled_at = ?,
               updated_at = ?
           WHERE order_id = ?`,
          payId,
          paySig,
          nowIso,
          nowIso,
          order.id
        );

        await tx.run(
          `UPDATE orders
           SET status = 'Confirmed',
               payment_status = 'paid',
               updated_at = ?
           WHERE id = ?`,
          nowIso,
          order.id
        );
      });

      const updatedOrder = (await db.get<OrderRow>(
        'SELECT * FROM orders WHERE id = ?',
        order.id
      ))!;
      const updatedPayment = (await db.get<PaymentRow>(
        'SELECT * FROM payments WHERE order_id = ?',
        order.id
      ))!;

      return NextResponse.json({
        verified: true,
        mode: verification.mode,
        ...buildMinimalConfirmation(updatedOrder, updatedPayment),
      });
    }

    // In live mode, a failed signature check MUST NOT cancel/restock the order
    // so that a legitimate retry or Razorpay webhook can still settle it.
    if (isLiveVerification) {
      return NextResponse.json(
        {
          verified: false,
          error: 'Invalid payment signature. Please retry verification or wait for payment settlement.',
          code: 'INVALID_SIGNATURE',
          mode: verification.mode,
          ...buildMinimalConfirmation(order, payment),
        },
        { status: 400 }
      );
    }

    // Sandbox explicit failure -> mark failed & idempotently restore stock
    await db.transaction(async (tx) => {
      const freshOrder = await tx.get<OrderRow>(
        'SELECT * FROM orders WHERE id = ? LIMIT 1',
        order.id
      );
      const freshPayment = await tx.get<PaymentRow>(
        'SELECT * FROM payments WHERE order_id = ? LIMIT 1',
        order.id
      );

      if (!freshOrder || !freshPayment) {
        throw new ApiError('Order or payment record not found', 404, 'ORDER_NOT_FOUND');
      }

      if (freshPayment.status === 'captured' || freshOrder.payment_status === 'paid') {
        throw new ApiError(
          'Payment has already been captured for this order',
          409,
          'ALREADY_PAID'
        );
      }

      if (
        freshOrder.status !== 'Pending Payment' ||
        freshOrder.stock_restocked === 1 ||
        freshPayment.status === 'failed'
      ) {
        throw new ApiError(
          'Order is not in a valid state for payment failure',
          409,
          'INVALID_PAYMENT_STATE'
        );
      }

      await tx.run(
        `UPDATE payments
         SET status = 'failed',
             gateway_payment_id = COALESCE(NULLIF(?, ''), gateway_payment_id),
             gateway_signature = COALESCE(NULLIF(?, ''), gateway_signature),
             updated_at = ?
         WHERE order_id = ?`,
        parsed.gatewayPaymentId,
        parsed.gatewaySignature,
        nowIso,
        order.id
      );

      await tx.run(
        `UPDATE orders
         SET payment_status = 'failed',
             updated_at = ?
         WHERE id = ?`,
        nowIso,
        order.id
      );

      const orderItems = await tx.all<{ variant_id: number; quantity: number }>(
        'SELECT variant_id, quantity FROM order_items WHERE order_id = ?',
        order.id
      );

      for (const item of orderItems) {
        await tx.run(
          'UPDATE variants SET stock = stock + ? WHERE id = ?',
          item.quantity,
          item.variant_id
        );
      }

      await tx.run(
        'UPDATE orders SET stock_restocked = 1, updated_at = ? WHERE id = ?',
        nowIso,
        order.id
      );
    });

    const updatedOrder = (await db.get<OrderRow>(
      'SELECT * FROM orders WHERE id = ?',
      order.id
    ))!;
    const updatedPayment = (await db.get<PaymentRow>(
      'SELECT * FROM payments WHERE order_id = ?',
      order.id
    ))!;

    return NextResponse.json(
      {
        verified: false,
        error: 'Payment verification failed. Reserved stock has been released.',
        code: 'PAYMENT_FAILED',
        mode: verification.mode,
        ...buildMinimalConfirmation(updatedOrder, updatedPayment),
      },
      { status: 400 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
