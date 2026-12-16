import { NextRequest, NextResponse } from 'next/server';
import { getDb, getPublicStoreSettings } from '@/db';
import { getCurrentCustomer } from '@/lib/auth';
import { ApiError, AuthError, handleApiError } from '@/lib/rbac';
import type {
  OrderItemRow,
  OrderRow,
  ReturnRow,
  ShipmentRow,
} from '@/types/domain';

export const dynamic = 'force-dynamic';

type SafeReturnRow = Omit<ReturnRow, 'admin_notes'>;

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const customer = await getCurrentCustomer();
    if (!customer) {
      throw new AuthError('Customer authentication required', 401, 'UNAUTHORIZED');
    }

    const { id } = await context.params;
    const db = getDb();
    const numericId = /^\d+$/.test(id) ? Number(id) : -1;

    const order = await db.get<OrderRow>(
      `SELECT * FROM orders
       WHERE (id = ? OR UPPER(order_number) = UPPER(?))
         AND (customer_id = ? OR customer_phone = ?)
       LIMIT 1`,
      numericId,
      id,
      customer.id,
      customer.phone
    );

    if (!order) {
      throw new ApiError('Order not found', 404, 'ORDER_NOT_FOUND');
    }

    const items = await db.all<
      OrderItemRow & { product_slug: string; stitch_type: string; image_url: string }
    >(
      `SELECT oi.*,
              p.slug AS product_slug,
              p.stitch_type,
              COALESCE(
                (SELECT url FROM product_images pi
                 WHERE pi.product_id = oi.product_id
                 ORDER BY pi.is_primary DESC, pi.sort_order ASC, pi.id ASC
                 LIMIT 1),
                ''
              ) AS image_url
       FROM order_items oi
       JOIN products p ON p.id = oi.product_id
       WHERE oi.order_id = ?
       ORDER BY oi.id ASC`,
      order.id
    );

    const shipment =
      (await db.get<ShipmentRow>(
        'SELECT * FROM shipments WHERE order_id = ? ORDER BY id DESC LIMIT 1',
        order.id
      )) ?? null;

    const payment =
      (await db.get<{
        gateway: string;
        gateway_order_id: string | null;
        gateway_payment_id: string | null;
        method: string;
        amount: number;
        status: string;
        settled_at: string | null;
        created_at: string;
      }>(
        `SELECT gateway, gateway_order_id, gateway_payment_id, method, amount, status, settled_at, created_at
         FROM payments
         WHERE order_id = ?
         LIMIT 1`,
        order.id
      )) ?? null;

    const returns = await db.all<SafeReturnRow>(
      `SELECT id, order_id, order_item_id, customer_phone, type, requested_size,
              reason, qc_status, status, refund_amount, refund_reference, created_at, updated_at
       FROM returns
       WHERE order_id = ?
       ORDER BY id DESC`,
      order.id
    );

    const store = await getPublicStoreSettings(db);

    return NextResponse.json({
      order,
      items,
      shipment,
      payment,
      returns,
      store,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
