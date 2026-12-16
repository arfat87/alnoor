'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { AccessDeniedCard } from '@/components/admin/AdminShell';
import { useAdmin } from '@/components/admin/AdminContext';
import {
  ORDER_STATUS_FILTER_TABS,
  formatDateTime,
  formatInr,
  orderStatusBadgeClass,
  paymentStatusBadgeClass,
} from '@/components/admin/admin-utils';

interface AdminOrderRow {
  id: number;
  order_number: string;
  customer_name: string;
  customer_phone: string;
  shipping_city: string;
  shipping_state: string;
  shipping_pincode: string;
  status: string;
  payment_method: string;
  payment_status: string;
  total: number;
  item_count: number;
  awb_number: string | null;
  courier: string | null;
  created_at: string;
  codConfirmWhatsappUrl: string | null;
  trackingWhatsappUrl: string | null;
}

function AdminOrdersContent() {
  const { can } = useAdmin();
  const searchParams = useSearchParams();
  const initialStatus = searchParams.get('status') || 'all';

  const [status, setStatus] = useState(initialStatus);
  const [paymentMethod, setPaymentMethod] = useState('all');
  const [q, setQ] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [orders, setOrders] = useState<AdminOrderRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'danger'; text: string } | null>(
    null
  );

  const loadOrders = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (status && status !== 'all') params.set('status', status);
      if (paymentMethod && paymentMethod !== 'all') params.set('paymentMethod', paymentMethod);
      if (q.trim()) params.set('q', q.trim());
      if (dateFrom) params.set('dateFrom', dateFrom);
      if (dateTo) params.set('dateTo', dateTo);

      const res = await fetch(`/api/admin/orders?${params.toString()}`, { cache: 'no-store' });
      if (res.status === 403) {
        setForbidden(true);
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'danger', text: data.error || 'Failed to load orders' });
        return;
      }
      setOrders(data.orders || []);
      setTotal(data.total ?? 0);
    } catch {
      setFeedback({ type: 'danger', text: 'Network error loading orders' });
    } finally {
      setLoading(false);
    }
  }, [dateFrom, dateTo, paymentMethod, q, status]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  const handleQuickTransition = async (orderId: number, nextStatus: string) => {
    setBusyId(orderId);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/orders/${orderId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'danger', text: data.error || 'Failed to update order' });
        return;
      }
      setFeedback({
        type: 'success',
        text: `Order ${data.order.order_number} moved to ${nextStatus}.`,
      });
      await loadOrders();
    } catch {
      setFeedback({ type: 'danger', text: 'Network error updating order' });
    } finally {
      setBusyId(null);
    }
  };

  if (forbidden) return <AccessDeniedCard />;

  return (
    <>
      <div className="admin-page-header">
        <div>
          <div className="eyebrow">Module 2 · Fulfilment</div>
          <h1 className="admin-page-title">All Orders ({total})</h1>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <Link href="/admin/orders/abandoned" className="btn btn-ghost btn-sm">
            Abandoned Carts
          </Link>
          <Link href="/admin/orders/returns" className="btn btn-ghost btn-sm">
            Returns & QC Queue
          </Link>
        </div>
      </div>

      {feedback && (
        <div className={`alert ${feedback.type === 'success' ? 'alert-success' : 'alert-danger'}`}>
          {feedback.text}
        </div>
      )}

      <div className="admin-tabs">
        {ORDER_STATUS_FILTER_TABS.map((tab) => (
          <button
            key={tab.value}
            type="button"
            className={`admin-tab ${status === tab.value ? 'active' : ''}`}
            onClick={() => setStatus(tab.value)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="admin-filters-bar">
        <input
          className="form-input"
          style={{ maxWidth: 260 }}
          placeholder="Search order #, name, phone, city..."
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <select
          className="form-select"
          style={{ width: 170 }}
          value={paymentMethod}
          onChange={(e) => setPaymentMethod(e.target.value)}
        >
          <option value="all">All Payments</option>
          <option value="COD">COD</option>
          <option value="UPI">UPI</option>
          <option value="CARD">Card</option>
          <option value="NETBANKING">NetBanking</option>
        </select>
        <input
          type="date"
          className="form-input"
          style={{ width: 160 }}
          value={dateFrom}
          onChange={(e) => setDateFrom(e.target.value)}
          aria-label="Date from"
        />
        <input
          type="date"
          className="form-input"
          style={{ width: 160 }}
          value={dateTo}
          onChange={(e) => setDateTo(e.target.value)}
          aria-label="Date to"
        />
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => void loadOrders()}>
          Refresh
        </button>
      </div>

      <div className="data-table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Order #</th>
              <th>Customer & Address</th>
              <th>Items</th>
              <th>Payment</th>
              <th>Status</th>
              <th>Total</th>
              <th>Quick Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={7} style={{ textAlign: 'center', padding: 28, color: 'var(--color-muted)' }}>
                  Loading orders...
                </td>
              </tr>
            ) : orders.length === 0 ? (
              <tr>
                <td colSpan={7} style={{ textAlign: 'center', padding: 28, color: 'var(--color-muted)' }}>
                  No orders match your current filters.
                </td>
              </tr>
            ) : (
              orders.map((order) => (
                <tr key={order.id}>
                  <td>
                    <Link
                      href={`/admin/orders/${order.id}`}
                      style={{ fontWeight: 700, color: 'var(--color-maroon)', textDecoration: 'underline' }}
                    >
                      {order.order_number}
                    </Link>
                    <div style={{ fontSize: 11, color: 'var(--color-muted)' }}>
                      {formatDateTime(order.created_at)}
                    </div>
                  </td>
                  <td>
                    <div style={{ fontWeight: 500 }}>{order.customer_name}</div>
                    <div style={{ fontSize: 12, color: 'var(--color-muted)' }}>
                      +91 {order.customer_phone} · {order.shipping_city}, {order.shipping_state}{' '}
                      {order.shipping_pincode}
                    </div>
                  </td>
                  <td>{order.item_count} pcs</td>
                  <td>
                    <div style={{ fontWeight: 600 }}>{order.payment_method}</div>
                    <span className={paymentStatusBadgeClass(order.payment_status)}>
                      {order.payment_status}
                    </span>
                  </td>
                  <td>
                    <span className={orderStatusBadgeClass(order.status)}>{order.status}</span>
                    {order.awb_number && (
                      <div style={{ fontSize: 11, color: 'var(--color-muted)', marginTop: 4 }}>
                        {order.courier}: {order.awb_number}
                      </div>
                    )}
                  </td>
                  <td style={{ fontWeight: 700 }}>{formatInr(order.total)}</td>
                  <td>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {order.status === 'Placed (COD Unconfirmed)' && can('orders:confirm_cod') && (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          disabled={busyId === order.id}
                          onClick={() => void handleQuickTransition(order.id, 'Confirmed')}
                        >
                          {busyId === order.id ? '...' : 'Confirm COD'}
                        </button>
                      )}
                      {order.status === 'Confirmed' && can('orders:pack') && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          disabled={busyId === order.id}
                          onClick={() => void handleQuickTransition(order.id, 'Packed')}
                        >
                          Mark Packed
                        </button>
                      )}
                      {order.codConfirmWhatsappUrl && (
                        <a
                          href={order.codConfirmWhatsappUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn-ghost btn-sm"
                        >
                          WhatsApp COD
                        </a>
                      )}
                      {order.trackingWhatsappUrl && (
                        <a
                          href={order.trackingWhatsappUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn-ghost btn-sm"
                        >
                          WhatsApp Track
                        </a>
                      )}
                      <Link href={`/admin/orders/${order.id}`} className="btn btn-ghost btn-sm">
                        Manage
                      </Link>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}

export default function AdminOrdersPage() {
  return (
    <Suspense fallback={<div className="surface-card">Loading orders...</div>}>
      <AdminOrdersContent />
    </Suspense>
  );
}
