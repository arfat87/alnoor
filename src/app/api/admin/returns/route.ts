import { NextResponse } from 'next/server';
import { getDb } from '@/db';
import { handleApiError, requireAnyStaffPermission } from '@/lib/rbac';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    await requireAnyStaffPermission(['returns:manage', 'orders:read']);
    const db = getDb();
    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status')?.trim() || '';

    const where = status && status !== 'all' ? 'WHERE r.status = ?' : '';
    const params = status && status !== 'all' ? [status] : [];

    const returns = await db.all(
      `SELECT
         r.*,
         o.order_number,
         o.customer_name,
         o.customer_email,
         o.status as order_status,
         o.payment_method,
         o.payment_status,
         o.total as order_total,
         o.stock_restocked,
         oi.title as item_title,
         oi.sku as item_sku,
         oi.size as item_size,
         oi.quantity as item_quantity,
         oi.line_total as item_line_total
       FROM returns r
       JOIN orders o ON o.id = r.order_id
       LEFT JOIN order_items oi ON oi.id = r.order_item_id
       ${where}
       ORDER BY r.created_at DESC, r.id DESC`,
      ...params
    );

    return NextResponse.json({ returns });
  } catch (err) {
    return handleApiError(err);
  }
}
