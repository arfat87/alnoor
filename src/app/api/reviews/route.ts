import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/db';
import { getCurrentCustomer } from '@/lib/auth';
import { enforceRateLimit, getClientIp } from '@/lib/rate-limit';
import { ApiError, handleApiError } from '@/lib/rbac';
import { reviewSubmitSchema } from '@/lib/validators';
import type { ReviewRow } from '@/types/domain';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const db = getDb();
    const { searchParams } = new URL(request.url);
    const productIdParam = searchParams.get('productId');
    const featuredParam = searchParams.get('featured');

    if (productIdParam) {
      const productId = Number(productIdParam);
      if (!Number.isInteger(productId) || productId <= 0) {
        throw new ApiError('Invalid productId', 400, 'INVALID_PRODUCT_ID');
      }
      const reviews = await db.all<ReviewRow>(
        `SELECT * FROM reviews
         WHERE product_id = ? AND is_approved = 1
         ORDER BY created_at DESC, id DESC`,
        productId
      );
      return NextResponse.json({ reviews });
    }

    if (featuredParam === 'true' || featuredParam === '1') {
      const reviews = await db.all<
        ReviewRow & { product_title: string; product_slug: string }
      >(
        `SELECT r.*, p.title AS product_title, p.slug AS product_slug
         FROM reviews r
         JOIN products p ON p.id = r.product_id
         WHERE r.is_approved = 1 AND r.is_featured_home = 1 AND p.status = 'live'
         ORDER BY r.created_at DESC, r.id DESC`
      );
      return NextResponse.json({ reviews });
    }

    const reviews = await db.all<
      ReviewRow & { product_title: string; product_slug: string }
    >(
      `SELECT r.*, p.title AS product_title, p.slug AS product_slug
       FROM reviews r
       JOIN products p ON p.id = r.product_id
       WHERE r.is_approved = 1 AND p.status = 'live'
       ORDER BY r.created_at DESC, r.id DESC
       LIMIT 50`
    );

    return NextResponse.json({ reviews });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const db = getDb();
    const ip = getClientIp(request);
    await enforceRateLimit(db, `reviews:${ip}`, 15, 300);

    const body = await request.json().catch(() => ({}));
    const parsed = reviewSubmitSchema.parse(body);

    const product = await db.get<{ id: number }>(
      `SELECT id FROM products WHERE id = ? AND status = 'live' LIMIT 1`,
      parsed.productId
    );

    if (!product) {
      throw new ApiError('Product not found', 404, 'PRODUCT_NOT_FOUND');
    }

    const customer = await getCurrentCustomer();
    let isVerifiedPurchase = 0;
    if (customer) {
      const deliveredMatch = await db.get<{ ok: number }>(
        `SELECT 1 AS ok
         FROM orders o
         JOIN order_items oi ON oi.order_id = o.id
         WHERE (o.customer_id = ? OR o.customer_phone = ?)
           AND oi.product_id = ?
           AND o.status IN ('Delivered', 'Return Requested', 'Return Received', 'Exchange Sent')
         LIMIT 1`,
        customer.id,
        customer.phone,
        parsed.productId
      );
      if (deliveredMatch) {
        isVerifiedPurchase = 1;
      }
    }

    const nowIso = new Date().toISOString();
    const res = await db.run(
      `INSERT INTO reviews (
         product_id, customer_id, reviewer_name, reviewer_city, rating, title, body,
         photos_json, is_verified_purchase, is_approved, is_featured_home, admin_reply, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, '[]', ?, 0, 0, '', ?)`,
      parsed.productId,
      customer?.id ?? null,
      parsed.reviewerName,
      parsed.reviewerCity,
      parsed.rating,
      parsed.title,
      parsed.body,
      isVerifiedPurchase,
      nowIso
    );

    const review = await db.get<ReviewRow>(
      'SELECT * FROM reviews WHERE id = ?',
      Number(res.lastInsertRowid)
    );

    return NextResponse.json(
      {
        review,
        message: 'Thank you for your review! It will appear once approved by our team.',
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
