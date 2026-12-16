import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/db';
import { getCartToken, getCurrentCustomer } from '@/lib/auth';
import { getClientIp } from '@/lib/rate-limit';
import { handleApiError } from '@/lib/rbac';
import { abandonCheckoutSchema, normalizeIndianPhone } from '@/lib/validators';
import type { CartRow } from '@/types/domain';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const rawBody = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    if (
      rawBody.marketingConsent === false ||
      rawBody.abandonedCartConsent === false ||
      rawBody.optOut === true
    ) {
      return NextResponse.json({ ok: true, skipped: true, id: null });
    }

    const parsed = abandonCheckoutSchema.parse(rawBody);

    const db = getDb();
    const cartToken = await getCartToken();
    if (!cartToken) {
      return NextResponse.json({ ok: true, id: null });
    }

    const cart = await db.get<CartRow>(
      'SELECT * FROM carts WHERE token = ? LIMIT 1',
      cartToken
    );

    if (!cart) {
      return NextResponse.json({ ok: true, id: null });
    }

    const items = await db.all<{
      variant_id: number;
      sku: string;
      size: string;
      price: number;
      quantity: number;
      title: string;
    }>(
      `SELECT ci.variant_id, v.sku, v.size, v.price, ci.quantity, p.title
       FROM cart_items ci
       JOIN variants v ON v.id = ci.variant_id
       JOIN products p ON p.id = v.product_id
       WHERE ci.cart_id = ? AND v.is_active = 1 AND p.status = 'live'`,
      cart.id
    );

    if (items.length === 0) {
      return NextResponse.json({ ok: true, id: null });
    }

    const subtotal = items.reduce((sum, i) => sum + i.price * i.quantity, 0);
    const normalizedPhone = parsed.phone ? normalizeIndianPhone(parsed.phone) : '';
    const nowIso = new Date().toISOString();

    const existing = await db.get<{ id: number }>(
      `SELECT id FROM abandoned_checkouts
       WHERE cart_token = ? AND status IN ('open', 'reminded_1h', 'reminded_24h')
       ORDER BY id DESC LIMIT 1`,
      cartToken
    );

    let abandonedId: number;
    if (existing) {
      await db.run(
        `UPDATE abandoned_checkouts
         SET customer_name = ?, phone = ?, email = ?, shipping_json = ?, items_json = ?, subtotal = ?, updated_at = ?
         WHERE id = ?`,
        parsed.customerName,
        normalizedPhone,
        parsed.email,
        JSON.stringify(parsed.shipping ?? {}),
        JSON.stringify(items),
        subtotal,
        nowIso,
        existing.id
      );
      abandonedId = existing.id;
    } else {
      const res = await db.run(
        `INSERT INTO abandoned_checkouts (
           cart_token, customer_name, phone, email, shipping_json, items_json, subtotal, status, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, 'open', ?, ?)`,
        cartToken,
        parsed.customerName,
        normalizedPhone,
        parsed.email,
        JSON.stringify(parsed.shipping ?? {}),
        JSON.stringify(items),
        subtotal,
        nowIso,
        nowIso
      );
      abandonedId = Number(res.lastInsertRowid);
    }

    if (
      (rawBody.abandonedCartConsent === true || rawBody.marketingConsent === true) &&
      (normalizedPhone || parsed.email)
    ) {
      const customer = await getCurrentCustomer();
      await db.run(
        `INSERT INTO consents (
           customer_id, contact, purpose, policy_version, granted, ip_address, consented_at
         ) VALUES (?, ?, 'abandoned_cart_reminder', '2026-12', 1, ?, ?)`,
        customer?.id ?? null,
        normalizedPhone || parsed.email.toLowerCase(),
        getClientIp(request),
        nowIso
      );
    }

    return NextResponse.json({
      ok: true,
      id: abandonedId,
      subtotal,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
