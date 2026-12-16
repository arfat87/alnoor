import { NextResponse } from 'next/server';
import { getDb } from '@/db';
import { round2 } from '@/lib/gst';
import { handleApiError, requireStaff } from '@/lib/rbac';
import type { CustomerRow } from '@/types/domain';
import { safeJsonParse } from '@/app/api/admin/_helpers';

export const dynamic = 'force-dynamic';

interface CustomerListRow extends CustomerRow {
  orders_count: number;
  total_spent: number;
  last_order_at: string | null;
}

export async function GET(request: Request) {
  try {
    await requireStaff('customers:read');
    const db = getDb();
    const { searchParams } = new URL(request.url);

    const q = searchParams.get('q')?.trim() || '';
    const tag = searchParams.get('tag')?.trim() || '';

    const conditions: string[] = [];
    const params: unknown[] = [];

    if (q) {
      const like = `%${q}%`;
      conditions.push('(c.name LIKE ? OR c.phone LIKE ? OR c.email LIKE ?)');
      params.push(like, like, like);
    }
    if (tag && tag !== 'all') {
      conditions.push('c.tags LIKE ?');
      params.push(`%"${tag}"%`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const rows = await db.all<CustomerListRow>(
      `SELECT
         c.*,
         COUNT(CASE WHEN o.status != 'Cancelled' THEN o.id END) as orders_count,
         COALESCE(SUM(CASE WHEN o.status != 'Cancelled' AND o.payment_status != 'failed' THEN o.total ELSE 0 END), 0) as total_spent,
         MAX(o.created_at) as last_order_at
       FROM customers c
       LEFT JOIN orders o ON o.customer_id = c.id OR o.customer_phone = c.phone
       ${whereClause}
       GROUP BY c.id
       ORDER BY total_spent DESC, c.created_at DESC`,
      ...params
    );

    const customers = rows.map((c) => ({
      ...c,
      orders_count: Number(c.orders_count || 0),
      total_spent: round2(Number(c.total_spent || 0)),
      tagsList: safeJsonParse<string[]>(c.tags, []),
    }));

    return NextResponse.json({ customers });
  } catch (err) {
    return handleApiError(err);
  }
}
