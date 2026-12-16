import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { getDb, getPublicStoreSettings } from '@/db';
import { getCurrentCustomer } from '@/lib/auth';
import type { OrderItemRow, OrderRow, ReturnRow, ShipmentRow } from '@/types/domain';
import AccountShell from '../../_components/AccountShell';
import OrderDetailClient from './OrderDetailClient';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Order Details & GST Tax Invoice | ALNOOR',
  description: 'View order tracking, print your ALNOOR GST Tax Invoice, or request a return/exchange.',
};

export default async function AccountOrderDetailPage(props: {
  params: Promise<{ id: string }>;
}) {
  const customer = await getCurrentCustomer();
  if (!customer) {
    redirect('/account/login?next=/account/orders');
  }

  const { id } = await props.params;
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
    notFound();
  }

  const [items, shipmentRow, paymentRow, returns, store] = await Promise.all([
    db.all<OrderItemRow & { product_slug: string; stitch_type: string; image_url: string }>(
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
    ),
    db.get<ShipmentRow>(
      'SELECT * FROM shipments WHERE order_id = ? ORDER BY id DESC LIMIT 1',
      order.id
    ),
    db.get<{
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
    ),
    db.all<Omit<ReturnRow, 'admin_notes'>>(
      `SELECT id, order_id, order_item_id, customer_phone, type, requested_size, reason,
              qc_status, status, refund_amount, refund_reference, created_at, updated_at
       FROM returns
       WHERE order_id = ?
       ORDER BY id DESC`,
      order.id
    ),
    getPublicStoreSettings(db),
  ]);

  const shipment = shipmentRow ?? null;
  const payment = paymentRow ?? null;

  return (
    <AccountShell
      active="orders"
      customerName={customer.name}
      customerPhone={customer.phone}
    >
      <OrderDetailClient
        order={order}
        items={items}
        shipment={shipment}
        payment={payment}
        initialReturns={returns}
        store={store}
      />
    </AccountShell>
  );
}
