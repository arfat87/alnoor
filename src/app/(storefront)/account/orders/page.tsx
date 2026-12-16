import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getDb } from '@/db';
import { getCurrentCustomer } from '@/lib/auth';
import type { OrderItemRow, OrderRow, ShipmentRow } from '@/types/domain';
import AccountShell from '../_components/AccountShell';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'My Orders & Invoices | ALNOOR',
  description: 'View your ALNOOR order history, track shipments, and download GST Tax Invoices.',
};

function formatInr(amount: number): string {
  const rounded = Math.round(amount * 100) / 100;
  return `₹${rounded.toLocaleString('en-IN', {
    minimumFractionDigits: Number.isInteger(rounded) ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

function getStatusBadgeClass(status: string): string {
  if (status === 'Delivered') return 'badge-success';
  if (status === 'Cancelled' || status === 'RTO') return 'badge-danger';
  if (status.includes('Return') || status === 'Pending Payment' || status.includes('Unconfirmed')) {
    return 'badge-warning';
  }
  return 'badge-maroon';
}

export default async function AccountOrdersPage() {
  const customer = await getCurrentCustomer();
  if (!customer) {
    redirect('/account/login?next=/account/orders');
  }

  const db = getDb();
  const orders = await db.all<OrderRow>(
    `SELECT * FROM orders
     WHERE customer_id = ? OR customer_phone = ?
     ORDER BY created_at DESC, id DESC`,
    customer.id,
    customer.phone
  );

  const orderIds = orders.map((o) => o.id);
  const itemsByOrder = new Map<number, OrderItemRow[]>();
  const shipmentByOrder = new Map<number, ShipmentRow>();

  if (orderIds.length > 0) {
    const placeholders = orderIds.map(() => '?').join(',');
    const [items, shipments] = await Promise.all([
      db.all<OrderItemRow>(
        `SELECT * FROM order_items WHERE order_id IN (${placeholders}) ORDER BY id ASC`,
        ...orderIds
      ),
      db.all<ShipmentRow>(
        `SELECT * FROM shipments WHERE order_id IN (${placeholders}) ORDER BY id DESC`,
        ...orderIds
      ),
    ]);
    for (const item of items) {
      const arr = itemsByOrder.get(item.order_id) ?? [];
      arr.push(item);
      itemsByOrder.set(item.order_id, arr);
    }

    for (const s of shipments) {
      if (!shipmentByOrder.has(s.order_id)) {
        shipmentByOrder.set(s.order_id, s);
      }
    }
  }

  return (
    <AccountShell
      active="orders"
      customerName={customer.name}
      customerPhone={customer.phone}
    >
      {orders.length === 0 ? (
        <div className="surface-card" style={{ padding: '48px 24px', textAlign: 'center', display: 'grid', gap: '14px', justifyItems: 'center' }}>
          <h2 className="font-display" style={{ fontSize: '28px', color: 'var(--color-maroon)' }}>
            No orders placed yet
          </h2>
          <p style={{ color: 'var(--color-muted)' }}>
            Explore our winter khaddar, chiffon, and cotton lawn suits designed in the Pakistani style and made in India.
          </p>
          <Link href="/collections/all" className="btn btn-primary">
            Start Shopping
          </Link>
        </div>
      ) : (
        <div style={{ display: 'grid', gap: '16px' }}>
          {orders.map((order) => {
            const orderItems = itemsByOrder.get(order.id) ?? [];
            const itemCount = orderItems.reduce((s, i) => s + i.quantity, 0);
            const shipment = shipmentByOrder.get(order.id);
            return (
              <div key={order.id} className="surface-card" style={{ display: 'grid', gap: '14px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', alignItems: 'center', borderBottom: '1px solid var(--color-border-cream)', paddingBottom: '12px' }}>
                  <div>
                    <strong style={{ fontSize: '16px', color: 'var(--color-maroon)' }}>
                      {order.order_number}
                    </strong>
                    <p style={{ fontSize: '13px', color: 'var(--color-muted)' }}>
                      Placed on {new Date(order.created_at).toLocaleDateString('en-IN', { dateStyle: 'medium' })} · {itemCount} item{itemCount === 1 ? '' : 's'} · {order.payment_method}
                    </p>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                    <span className={`badge ${getStatusBadgeClass(order.status)}`}>
                      {order.status}
                    </span>
                    <strong style={{ fontSize: '17px' }}>{formatInr(order.total)}</strong>
                  </div>
                </div>

                <div style={{ fontSize: '14px', color: 'var(--color-muted)', display: 'grid', gap: '4px' }}>
                  {orderItems.slice(0, 3).map((item) => (
                    <span key={item.id}>
                      • {item.title} ({item.size}) × {item.quantity}
                    </span>
                  ))}
                  {orderItems.length > 3 && (
                    <span>+ {orderItems.length - 3} more item(s)</span>
                  )}
                  {shipment && (
                    <span style={{ color: 'var(--color-ink)', marginTop: '4px' }}>
                      AWB: <strong>{shipment.awb_number}</strong> ({shipment.courier})
                    </span>
                  )}
                </div>

                <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                  <Link href={`/account/orders/${order.id}`} className="btn btn-primary btn-sm">
                    View Details &amp; GST Invoice
                  </Link>
                  <Link
                    href={`/track-order?orderNumber=${encodeURIComponent(order.order_number)}`}
                    className="btn btn-ghost btn-sm"
                  >
                    Track Shipment
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </AccountShell>
  );
}
