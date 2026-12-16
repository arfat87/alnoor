import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb, getStoreSettings } from '@/db';
import { getRazorpayMode } from '@/lib/adapters/razorpay';
import { round2 } from '@/lib/gst';
import { handleApiError, requireStaff } from '@/lib/rbac';
import { maskSecret, upsertStoreSettings } from '@/app/api/admin/_helpers';

export const dynamic = 'force-dynamic';

const PAYMENT_SETTING_KEYS = [
  'razorpay_key_id',
  'razorpay_key_secret',
  'razorpay_webhook_secret',
  'prepaid_discount_enabled',
  'prepaid_discount_pct',
  'cod_enabled',
  'cod_max_amount',
  'cod_fee',
] as const;

const paymentsPatchSchema = z.object({
  razorpay_key_id: z.string().trim().max(160).optional(),
  razorpay_key_secret: z.string().trim().max(200).optional(),
  razorpay_webhook_secret: z.string().trim().max(200).optional(),
  prepaid_discount_enabled: z.union([z.boolean(), z.enum(['true', 'false'])]).optional(),
  prepaid_discount_pct: z.coerce.number().min(0).max(50).optional(),
  cod_enabled: z.union([z.boolean(), z.enum(['true', 'false'])]).optional(),
  cod_max_amount: z.coerce.number().min(0).max(100000).optional(),
  cod_fee: z.coerce.number().min(0).max(2000).optional(),
});

function buildPaymentsConfig(settings: Record<string, string>) {
  return {
    razorpay_key_id: settings.razorpay_key_id ?? '',
    razorpay_key_secret: maskSecret(settings.razorpay_key_secret),
    razorpay_webhook_secret: maskSecret(settings.razorpay_webhook_secret),
    prepaid_discount_enabled: settings.prepaid_discount_enabled ?? 'true',
    prepaid_discount_pct: settings.prepaid_discount_pct ?? '5',
    cod_enabled: settings.cod_enabled ?? 'true',
    cod_max_amount: settings.cod_max_amount ?? '5000',
    cod_fee: settings.cod_fee ?? '0',
  };
}

export async function GET() {
  try {
    await requireStaff('payments:write');
    const db = getDb();
    const settings = await getStoreSettings(db);

    const ledger = await db.all(
      `SELECT
         p.*,
         o.order_number,
         o.customer_name,
         o.customer_phone,
         o.status as order_status
       FROM payments p
       JOIN orders o ON o.id = p.order_id
       ORDER BY p.created_at DESC, p.id DESC
       LIMIT 100`
    );

    const summary = await db.get<{
      captured_total: number;
      cod_collected_total: number;
      cod_pending_total: number;
      refunded_total: number;
      failed_total: number;
    }>(
      `SELECT
         COALESCE(SUM(CASE WHEN status = 'captured' THEN amount ELSE 0 END), 0) as captured_total,
         COALESCE(SUM(CASE WHEN status = 'cod_collected' THEN amount ELSE 0 END), 0) as cod_collected_total,
         COALESCE(SUM(CASE WHEN status = 'cod_pending' THEN amount ELSE 0 END), 0) as cod_pending_total,
         COALESCE(SUM(CASE WHEN status = 'refunded' THEN amount ELSE 0 END), 0) as refunded_total,
         COALESCE(SUM(CASE WHEN status = 'failed' THEN amount ELSE 0 END), 0) as failed_total
       FROM payments`
    );

    return NextResponse.json({
      settings: buildPaymentsConfig(settings),
      razorpayMode: await getRazorpayMode(db),
      summary: {
        capturedTotal: round2(summary?.captured_total || 0),
        codCollectedTotal: round2(summary?.cod_collected_total || 0),
        codPendingTotal: round2(summary?.cod_pending_total || 0),
        refundedTotal: round2(summary?.refunded_total || 0),
        failedTotal: round2(summary?.failed_total || 0),
      },
      payments: ledger,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    await requireStaff('payments:write');
    const body = await request.json();
    const payload = body?.settings && typeof body.settings === 'object' ? body.settings : body;
    const parsed = paymentsPatchSchema.parse(payload);

    const db = getDb();
    const updated = await upsertStoreSettings(db, parsed, PAYMENT_SETTING_KEYS);

    return NextResponse.json({
      settings: buildPaymentsConfig(updated),
      razorpayMode: await getRazorpayMode(db),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
