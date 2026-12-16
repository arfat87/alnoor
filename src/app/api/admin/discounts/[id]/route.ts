import { NextResponse } from 'next/server';
import { getDb } from '@/db';
import { ApiError, handleApiError, requireStaff } from '@/lib/rbac';
import { couponUpdateSchema } from '@/lib/validators';
import type { CouponRow } from '@/types/domain';
import { parsePositiveIntId } from '@/app/api/admin/_helpers';

export const dynamic = 'force-dynamic';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireStaff('discounts:write');
    const { id } = await context.params;
    const couponId = parsePositiveIntId(id, 'coupon ID');

    const db = getDb();
    const existing = await db.get<CouponRow>('SELECT * FROM coupons WHERE id = ?', couponId);
    if (!existing) {
      throw new ApiError('Coupon not found', 404, 'COUPON_NOT_FOUND');
    }

    const body = await request.json();
    const data = couponUpdateSchema.parse(body);

    const nextCode = data.code ?? existing.code;
    if (nextCode !== existing.code) {
      const conflict = await db.get<{ id: number }>(
        'SELECT id FROM coupons WHERE code = ? AND id != ?',
        nextCode,
        couponId
      );
      if (conflict) {
        throw new ApiError(`Coupon code "${nextCode}" already exists`, 409, 'DUPLICATE_COUPON');
      }
    }

    await db.run(
      `UPDATE coupons
       SET code = ?,
           title = ?,
           type = ?,
           value = ?,
           max_discount = ?,
           min_order = ?,
           usage_limit = ?,
           starts_at = ?,
           expires_at = ?,
           is_active = ?
       WHERE id = ?`,
      nextCode,
      data.title ?? existing.title,
      data.type ?? existing.type,
      data.value ?? existing.value,
      data.maxDiscount !== undefined ? data.maxDiscount : existing.max_discount,
      data.minOrder ?? existing.min_order,
      data.usageLimit !== undefined ? data.usageLimit : existing.usage_limit,
      data.startsAt !== undefined ? data.startsAt : existing.starts_at,
      data.expiresAt !== undefined ? data.expiresAt : existing.expires_at,
      data.isActive !== undefined ? (data.isActive ? 1 : 0) : existing.is_active,
      couponId
    );

    const coupon = await db.get<CouponRow>('SELECT * FROM coupons WHERE id = ?', couponId);
    return NextResponse.json({ coupon });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireStaff('discounts:write');
    const { id } = await context.params;
    const couponId = parsePositiveIntId(id, 'coupon ID');

    const db = getDb();
    const res = await db.run('DELETE FROM coupons WHERE id = ?', couponId);
    if (res.changes === 0) {
      throw new ApiError('Coupon not found', 404, 'COUPON_NOT_FOUND');
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
