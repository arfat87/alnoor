import { NextResponse } from 'next/server';
import { getDb } from '@/db';
import { round2 } from '@/lib/gst';
import { handleApiError, requireStaff } from '@/lib/rbac';
import { buildCsv, safeJsonParse } from '@/app/api/admin/_helpers';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await requireStaff('customers:export');
    const db = getDb();

    const rows = await db.all<{
      id: number;
      name: string;
      phone: string;
      email: string | null;
      tags: string;
      orders_count: number;
      total_spent: number;
      created_at: string;
    }>(
      `SELECT
         c.id,
         c.name,
         c.phone,
         c.email,
         c.tags,
         COUNT(CASE WHEN o.status != 'Cancelled' THEN o.id END) as orders_count,
         COALESCE(SUM(CASE WHEN o.status != 'Cancelled' AND o.payment_status != 'failed' THEN o.total ELSE 0 END), 0) as total_spent,
         c.created_at
       FROM customers c
       LEFT JOIN orders o ON o.customer_id = c.id OR o.customer_phone = c.phone
       GROUP BY c.id
       ORDER BY total_spent DESC, c.id ASC`
    );

    const csv = buildCsv(
      ['id', 'name', 'phone', 'email', 'tags', 'orders_count', 'total_spent', 'created_at'],
      rows.map((r) => [
        r.id,
        r.name,
        r.phone,
        r.email ?? '',
        safeJsonParse<string[]>(r.tags, []).join('; '),
        Number(r.orders_count || 0),
        round2(Number(r.total_spent || 0)),
        r.created_at,
      ])
    );

    return new NextResponse(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="alnoor-customers.csv"',
        'Cache-Control': 'no-store, private',
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
