import { NextResponse } from 'next/server';
import { getDb } from '@/db';
import { handleApiError, requireStaff } from '@/lib/rbac';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    await requireStaff('reviews:moderate');
    const db = getDb();
    const { searchParams } = new URL(request.url);

    const status = searchParams.get('status')?.trim() || '';
    const productId = searchParams.get('productId')?.trim() || '';

    const conditions: string[] = [];
    const params: unknown[] = [];

    if (status === 'pending') {
      conditions.push('r.is_approved = 0');
    } else if (status === 'approved') {
      conditions.push('r.is_approved = 1');
    }
    if (productId && /^\d+$/.test(productId)) {
      conditions.push('r.product_id = ?');
      params.push(Number(productId));
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const reviews = await db.all(
      `SELECT
         r.*,
         p.title as product_title,
         p.slug as product_slug
       FROM reviews r
       JOIN products p ON p.id = r.product_id
       ${whereClause}
       ORDER BY r.is_approved ASC, r.created_at DESC, r.id DESC`,
      ...params
    );

    return NextResponse.json({ reviews });
  } catch (err) {
    return handleApiError(err);
  }
}
