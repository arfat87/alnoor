import crypto from 'node:crypto';
import { getStoreSettings, type AlnoorDb } from '@/db';
import { isStrictProductionMode } from '@/lib/auth';
import { ApiError } from '@/lib/rbac';
import type { RazorpayOrderResult, RazorpayVerifyResult } from '@/types/domain';

interface RazorpayCredentials {
  keyId: string;
  keySecret: string;
  webhookSecret: string;
}

export interface RazorpayRefundResult {
  refundId: string;
  mode: 'live' | 'sandbox';
  status: string;
}

async function getRazorpayCredentials(db?: AlnoorDb): Promise<RazorpayCredentials> {
  const envKeyId = process.env.RAZORPAY_KEY_ID?.trim() || '';
  const envKeySecret = process.env.RAZORPAY_KEY_SECRET?.trim() || '';
  const envWebhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim() || '';

  if (envKeyId && envKeySecret && envWebhookSecret) {
    return {
      keyId: envKeyId,
      keySecret: envKeySecret,
      webhookSecret: envWebhookSecret,
    };
  }

  let settings: Record<string, string> = {};
  try {
    settings = await getStoreSettings(db);
  } catch {
    settings = {};
  }

  return {
    keyId: envKeyId || settings.razorpay_key_id?.trim() || '',
    keySecret: envKeySecret || settings.razorpay_key_secret?.trim() || '',
    webhookSecret:
      envWebhookSecret || settings.razorpay_webhook_secret?.trim() || '',
  };
}

export async function getRazorpayWebhookSecret(db?: AlnoorDb): Promise<string> {
  const { webhookSecret } = await getRazorpayCredentials(db);
  return webhookSecret;
}

export async function getRazorpayMode(db?: AlnoorDb): Promise<'live' | 'sandbox'> {
  const { keyId, keySecret } = await getRazorpayCredentials(db);
  return keyId && keySecret ? 'live' : 'sandbox';
}

export async function createRazorpayOrder(input: {
  amountInr: number;
  receipt: string;
  notes?: Record<string, string>;
}): Promise<RazorpayOrderResult> {
  const { keyId, keySecret } = await getRazorpayCredentials();
  const mode: 'live' | 'sandbox' = keyId && keySecret ? 'live' : 'sandbox';
  const amountPaise = Math.max(0, Math.round(input.amountInr * 100));

  if (mode === 'sandbox' && isStrictProductionMode()) {
    throw new ApiError(
      'Online payment gateway is not configured for production.',
      503,
      'PAYMENT_GATEWAY_UNAVAILABLE'
    );
  }

  if (mode === 'live') {
    const auth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
    const response = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: 'INR',
        receipt: input.receipt,
        notes: input.notes ?? {},
      }),
    });

    if (!response.ok) {
      const errorBody = await response.text().catch(() => '');
      throw new Error(
        `Razorpay order creation failed (${response.status}): ${errorBody || response.statusText}`
      );
    }

    const data = (await response.json()) as {
      id: string;
      amount: number;
      currency: 'INR';
    };

    return {
      gateway: 'razorpay_live',
      gatewayOrderId: data.id,
      keyId,
      amountPaise: data.amount ?? amountPaise,
      currency: 'INR',
      mode: 'live',
    };
  }

  const gatewayOrderId = `order_sandbox_${crypto.randomBytes(8).toString('hex')}`;
  return {
    gateway: 'razorpay_sandbox',
    gatewayOrderId,
    keyId: keyId || 'rzp_test_alnoor_sandbox',
    amountPaise,
    currency: 'INR',
    mode: 'sandbox',
  };
}

export async function verifyRazorpaySignature(input: {
  gatewayOrderId: string;
  gatewayPaymentId: string;
  gatewaySignature?: string;
  sandboxOutcome?: 'success' | 'fail';
  gateway?: 'razorpay_sandbox' | 'razorpay_live' | 'cod';
}): Promise<RazorpayVerifyResult> {
  const { keyId, keySecret } = await getRazorpayCredentials();
  const mode: 'live' | 'sandbox' = keyId && keySecret ? 'live' : 'sandbox';

  if (mode === 'sandbox' && input.gateway !== 'razorpay_live') {
    if (isStrictProductionMode()) {
      return { valid: false, mode: 'live' };
    }
    if (input.sandboxOutcome === 'fail') {
      return { valid: false, mode: 'sandbox' };
    }
    if (input.sandboxOutcome === 'success') {
      return { valid: true, mode: 'sandbox' };
    }
    const hasIds = Boolean(input.gatewayOrderId?.trim() && input.gatewayPaymentId?.trim());
    return { valid: hasIds, mode: 'sandbox' };
  }

  if (!keySecret || !input.gatewayOrderId || !input.gatewayPaymentId || !input.gatewaySignature) {
    return { valid: false, mode: 'live' };
  }

  const expectedSignature = crypto
    .createHmac('sha256', keySecret)
    .update(`${input.gatewayOrderId}|${input.gatewayPaymentId}`)
    .digest('hex');

  const expectedBuf = Buffer.from(expectedSignature, 'utf8');
  const actualBuf = Buffer.from(input.gatewaySignature.trim(), 'utf8');

  if (expectedBuf.length !== actualBuf.length) {
    return { valid: false, mode: 'live' };
  }

  const valid = crypto.timingSafeEqual(expectedBuf, actualBuf);
  return { valid, mode: 'live' };
}

export function verifyRazorpayWebhookSignature(
  rawBody: string,
  signature: string,
  webhookSecret: string
): boolean {
  const trimmedSig = (signature || '').trim();
  const trimmedSecret = (webhookSecret || '').trim();
  if (!rawBody || !trimmedSig || !trimmedSecret) {
    return false;
  }

  const expected = crypto
    .createHmac('sha256', trimmedSecret)
    .update(rawBody)
    .digest('hex');

  const expectedBuf = Buffer.from(expected, 'utf8');
  const actualBuf = Buffer.from(trimmedSig, 'utf8');

  if (expectedBuf.length !== actualBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

export async function refundRazorpayPayment(
  gatewayPaymentId: string,
  amountInr: number,
  notes?: Record<string, string>
): Promise<RazorpayRefundResult> {
  const { keyId, keySecret } = await getRazorpayCredentials();
  const mode: 'live' | 'sandbox' = keyId && keySecret ? 'live' : 'sandbox';
  const amountPaise = Math.max(0, Math.round(amountInr * 100));

  if (mode === 'sandbox' && isStrictProductionMode()) {
    throw new ApiError(
      'Razorpay refund credentials are not configured for production.',
      503,
      'PAYMENT_GATEWAY_UNAVAILABLE'
    );
  }

  if (mode === 'live') {
    if (!gatewayPaymentId?.trim()) {
      throw new ApiError('Missing gateway payment ID for refund.', 400, 'INVALID_REFUND');
    }
    const auth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
    const response = await fetch(
      `https://api.razorpay.com/v1/payments/${encodeURIComponent(gatewayPaymentId.trim())}/refund`,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: amountPaise,
          speed: 'normal',
          notes: notes ?? {},
        }),
      }
    );

    if (!response.ok) {
      const errorBody = await response.text().catch(() => '');
      throw new Error(
        `Razorpay refund failed (${response.status}): ${errorBody || response.statusText}`
      );
    }

    const data = (await response.json()) as {
      id: string;
      status?: string;
    };

    return {
      refundId: data.id,
      mode: 'live',
      status: data.status ?? 'processed',
    };
  }

  return {
    refundId: `rfnd_sandbox_${crypto.randomBytes(8).toString('hex')}`,
    mode: 'sandbox',
    status: 'processed',
  };
}
