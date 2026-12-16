import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb, getStoreSettings } from '@/db';
import { ApiError, handleApiError, requireStaff } from '@/lib/rbac';
import { couponCreateSchema } from '@/lib/validators';
import type { CouponRow } from '@/types/domain';
import { upsertStoreSettings } from '@/app/api/admin/_helpers';

export const dynamic = 'force-dynamic';

const OFFER_SETTING_KEYS = [
  'prepaid_discount_enabled',
  'prepaid_discount_pct',
  'free_shipping_threshold',
  'standard_shipping_fee',
] as const;

const offersPatchSchema = z.object({
  prepaid_discount_enabled: z.union([z.boolean(), z.enum(['true', 'false'])]).optional(),
  prepaid_discount_pct: z.coerce.number().min(0).max(50).optional(),
  free_shipping_threshold: z.coerce.number().min(0).max(100000).optional(),
  standard_shipping_fee: z.coerce.number().min(0).max(5000).optional(),
});

function extractOffers(settings: Record<string, string>) {
  return {
    prepaid_discount_enabled: settings.prepaid_discount_enabled ?? 'true',
    prepaid_discount_pct: settings.prepaid_discount_pct ?? '5',
    free_shipping_threshold: settings.free_shipping_threshold ?? '1499',
    standard_shipping_fee: settings.standard_shipping_fee ?? '99',
  };
}

export async function GET() {
  try {
    await requireStaff('discounts:write');
    const db = getDb();

    const coupons = await db.all<CouponRow>(
      'SELECT * FROM coupons ORDER BY is_active DESC, created_at DESC, id DESC'
    );

    const settings = await getStoreSettings(db);

    return NextResponse.json({
      coupons,
      offers: extractOffers(settings),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    await requireStaff('discounts:write');
    const body = await request.json();
    const data = couponCreateSchema.parse(body);

    const db = getDb();
    const conflict = await db.get<{ id: number }>(
      'SELECT id FROM coupons WHERE code = ?',
      data.code
    );
    if (conflict) {
      throw new ApiError(`Coupon code "${data.code}" already exists`, 409, 'DUPLICATE_COUPON');
    }

    const nowIso = new Date().toISOString();
    const res = await db.run(
      `INSERT INTO coupons (
         code, title, type, value, max_discount, min_order,
         usage_limit, used_count, starts_at, expires_at, is_active, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)`,
      data.code,
      data.title,
      data.type,
      data.value,
      data.maxDiscount ?? null,
      data.minOrder,
      data.usageLimit ?? null,
      data.startsAt || null,
      data.expiresAt || null,
      data.isActive ? 1 : 0,
      nowIso
    );

    const coupon = await db.get<CouponRow>(
      'SELECT * FROM coupons WHERE id = ?',
      Number(res.lastInsertRowid)
    );

    return NextResponse.json({ coupon }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    await requireStaff('discounts:write');
    const body = await request.json();
    const payload = body?.offers && typeof body.offers === 'object' ? body.offers : body;
    const parsed = offersPatchSchema.parse(payload);

    const db = getDb();
    const updated = await upsertStoreSettings(db, parsed, OFFER_SETTING_KEYS);

    return NextResponse.json({
      offers: extractOffers(updated),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
