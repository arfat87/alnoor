import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/db';
import { verifyPhoneOtp } from '@/lib/adapters/otp';
import {
  createSession,
  getCartToken,
  getWishlistToken,
  isStrictProductionMode,
} from '@/lib/auth';
import { enforceRateLimit, getClientIp } from '@/lib/rate-limit';
import { ApiError, handleApiError } from '@/lib/rbac';
import { otpVerifySchema } from '@/lib/validators';
import type { CustomerRow } from '@/types/domain';

export const dynamic = 'force-dynamic';

function toSafeCustomer(customer: CustomerRow) {
  return {
    id: customer.id,
    name: customer.name,
    phone: customer.phone,
    email: customer.email,
    created_at: customer.created_at,
    updated_at: customer.updated_at,
  };
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const parsed = otpVerifySchema.parse(body);

    const db = getDb();
    const ip = getClientIp(request);
    const strict = isStrictProductionMode();

    await enforceRateLimit(
      db,
      `otp_verify:ip:${ip}`,
      strict ? 15 : 30,
      strict ? 600 : 300
    );
    await enforceRateLimit(
      db,
      `otp_verify:phone:${parsed.phone}`,
      strict ? 15 : 30,
      strict ? 600 : 300
    );

    const verification = await verifyPhoneOtp(parsed.phone, parsed.code, parsed.purpose);
    if (!verification.valid) {
      throw new ApiError(
        verification.error || 'Invalid or expired OTP code',
        400,
        'INVALID_OTP'
      );
    }

    if (parsed.purpose === 'checkout') {
      return NextResponse.json({
        verified: true,
        purpose: 'checkout',
        phone: parsed.phone,
      });
    }

    const nowIso = new Date().toISOString();
    let customer = await db.get<CustomerRow>(
      'SELECT * FROM customers WHERE phone = ? LIMIT 1',
      parsed.phone
    );

    const cleanName = parsed.name?.trim() || '';

    if (!customer) {
      const res = await db.run(
        `INSERT INTO customers (name, phone, email, tags, notes, created_at, updated_at)
         VALUES (?, ?, NULL, '[]', '', ?, ?)`,
        cleanName,
        parsed.phone,
        nowIso,
        nowIso
      );
      customer = await db.get<CustomerRow>(
        'SELECT * FROM customers WHERE id = ?',
        Number(res.lastInsertRowid)
      );
    } else if (cleanName && !customer.name.trim()) {
      await db.run(
        'UPDATE customers SET name = ?, updated_at = ? WHERE id = ?',
        cleanName,
        nowIso,
        customer.id
      );
      customer = await db.get<CustomerRow>(
        'SELECT * FROM customers WHERE id = ?',
        customer.id
      );
    }

    if (!customer) {
      throw new ApiError('Failed to load customer account', 500, 'CUSTOMER_LOAD_FAILED');
    }

    await createSession('customer', customer.id);

    const cartToken = await getCartToken();
    if (cartToken) {
      await db.run(
        `UPDATE carts SET customer_id = ?, updated_at = ?
         WHERE token = ? AND customer_id IS NULL`,
        customer.id,
        nowIso,
        cartToken
      );
    }

    const wishlistToken = await getWishlistToken();
    if (wishlistToken) {
      await db.run(
        `UPDATE wishlist_items SET customer_id = ?
         WHERE visitor_token = ? AND customer_id IS NULL`,
        customer.id,
        wishlistToken
      );
    }

    return NextResponse.json({
      verified: true,
      purpose: 'login',
      customer: toSafeCustomer(customer),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
