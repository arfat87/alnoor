import { NextResponse } from 'next/server';
import { getDb } from '@/db';
import { buildCodConfirmWhatsAppLink, buildOrderTrackingWhatsAppLink } from '@/lib/adapters/whatsapp';
import { handleApiError, requireStaff } from '@/lib/rbac';
import type { OrderRow } from '@/types/domain';

export const dynamic = 'force-dynamic';

interface OrderListRow extends OrderRow {
  awb_number: string | null;
  courier: string | null;
  shipment_status: string | null;
  tracking_url: string | null;
  item_count: number;
}

export async function GET(request: Request) {
  try {
    await requireStaff('orders:read');
    const db = getDb();
    const { searchParams } = new URL(request.url);

    const status = searchParams.get('status')?.trim() || '';
    const paymentMethod = searchParams.get('paymentMethod')?.trim() || '';
    const paymentStatus = searchParams.get('paymentStatus')?.trim() || '';
    const q = searchParams.get('q')?.trim() || '';
    const dateFrom = searchParams.get('dateFrom')?.trim() || '';
    const dateTo = searchParams.get('dateTo')?.trim() || '';
    const page = Math.max(1, Number(searchParams.get('page') || 1));
    const limit = Math.min(200, Math.max(1, Number(searchParams.get('limit') || 50)));
    const offset = (page - 1) * limit;

    const conditions: string[] = [];
    const params: unknown[] = [];

    if (status && status !== 'all') {
      conditions.push('o.status = ?');
      params.push(status);
    }
    if (paymentMethod && paymentMethod !== 'all') {
      conditions.push('o.payment_method = ?');
      params.push(paymentMethod);
    }
    if (paymentStatus && paymentStatus !== 'all') {
      conditions.push('o.payment_status = ?');
      params.push(paymentStatus);
    }
    if (q) {
      const like = `%${q}%`;
      conditions.push(
        '(o.order_number LIKE ? OR o.customer_name LIKE ? OR o.customer_phone LIKE ? OR o.shipping_city LIKE ? OR o.shipping_pincode LIKE ?)'
      );
      params.push(like, like, like, like, like);
    }
    if (dateFrom) {
      conditions.push('SUBSTR(o.created_at, 1, 10) >= ?');
      params.push(dateFrom);
    }
    if (dateTo) {
      conditions.push('SUBSTR(o.created_at, 1, 10) <= ?');
      params.push(dateTo);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const [countRow, rows] = await Promise.all([
      db.get<{ total: number }>(
        `SELECT COUNT(*) as total FROM orders o ${whereClause}`,
        ...params
      ),
      db.all<OrderListRow>(
        `SELECT
           o.*,
           (SELECT s.awb_number FROM shipments s WHERE s.order_id = o.id ORDER BY s.id DESC LIMIT 1) as awb_number,
           (SELECT s.courier FROM shipments s WHERE s.order_id = o.id ORDER BY s.id DESC LIMIT 1) as courier,
           (SELECT s.status FROM shipments s WHERE s.order_id = o.id ORDER BY s.id DESC LIMIT 1) as shipment_status,
           (SELECT s.tracking_url FROM shipments s WHERE s.order_id = o.id ORDER BY s.id DESC LIMIT 1) as tracking_url,
           (SELECT COALESCE(SUM(oi.quantity), 0) FROM order_items oi WHERE oi.order_id = o.id) as item_count
         FROM orders o
         ${whereClause}
         ORDER BY o.created_at DESC, o.id DESC
         LIMIT ? OFFSET ?`,
        ...params,
        limit,
        offset
      ),
    ]);

    const orders = rows.map((o) => ({
      ...o,
      codConfirmWhatsappUrl:
        o.payment_method === 'COD' && o.status === 'Placed (COD Unconfirmed)'
          ? buildCodConfirmWhatsAppLink({
              customerPhone: o.customer_phone,
              customerName: o.customer_name,
              orderNumber: o.order_number,
              total: o.total,
            })
          : null,
      trackingWhatsappUrl: o.tracking_url
        ? buildOrderTrackingWhatsAppLink({
            customerPhone: o.customer_phone,
            orderNumber: o.order_number,
            awbNumber: o.awb_number ?? undefined,
            trackingUrl: o.tracking_url,
          })
        : null,
    }));

    return NextResponse.json({
      orders,
      total: countRow?.total ?? 0,
      page,
      limit,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
