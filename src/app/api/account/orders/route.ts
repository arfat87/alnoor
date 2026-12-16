import { NextResponse } from 'next/server';
import { getDb } from '@/db';
import { getCurrentCustomer } from '@/lib/auth';
import { AuthError, handleApiError } from '@/lib/rbac';
import type { OrderItemRow, OrderRow, ShipmentRow } from '@/types/domain';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const customer = await getCurrentCustomer();
    if (!customer) {
      throw new AuthError('Customer authentication required', 401, 'UNAUTHORIZED');
    }

    const db = getDb();
    const orders = await db.all<OrderRow>(
      `SELECT * FROM orders
       WHERE customer_id = ? OR customer_phone = ?
       ORDER BY created_at DESC, id DESC`,
      customer.id,
      customer.phone
    );

    if (orders.length === 0) {
      return NextResponse.json({ orders: [] });
    }

    const orderIds = orders.map((o) => o.id);
    const placeholders = orderIds.map(() => '?').join(',');

    const items = await db.all<OrderItemRow & { image_url: string }>(
      `SELECT oi.*,
              COALESCE(
                (SELECT url FROM product_images pi
                 WHERE pi.product_id = oi.product_id
                 ORDER BY pi.is_primary DESC, pi.sort_order ASC, pi.id ASC
                 LIMIT 1),
                ''
              ) AS image_url
       FROM order_items oi
       WHERE oi.order_id IN (${placeholders})
       ORDER BY oi.id ASC`,
      ...orderIds
    );

    const shipments = await db.all<ShipmentRow>(
      `SELECT * FROM shipments
       WHERE order_id IN (${placeholders})
       ORDER BY id DESC`,
      ...orderIds
    );

    const itemsByOrder = new Map<number, Array<OrderItemRow & { image_url: string }>>();
    for (const item of items) {
      const list = itemsByOrder.get(item.order_id) ?? [];
      list.push(item);
      itemsByOrder.set(item.order_id, list);
    }

    const shipmentByOrder = new Map<number, ShipmentRow>();
    for (const s of shipments) {
      if (!shipmentByOrder.has(s.order_id)) {
        shipmentByOrder.set(s.order_id, s);
      }
    }

    const enriched = orders.map((o) => {
      const orderItems = itemsByOrder.get(o.id) ?? [];
      return {
        ...o,
        items: orderItems,
        itemCount: orderItems.reduce((sum, i) => sum + i.quantity, 0),
        shipment: shipmentByOrder.get(o.id) ?? null,
      };
    });

    return NextResponse.json({ orders: enriched });
  } catch (err) {
    return handleApiError(err);
  }
}
