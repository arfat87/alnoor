'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { AccessDeniedCard } from '@/components/admin/AdminShell';
import { AdminPrintInvoice } from '@/components/admin/AdminPrintInvoice';
import { useAdmin } from '@/components/admin/AdminContext';
import {
  canTransitionFrom,
  formatDateTime,
  formatInr,
  orderStatusBadgeClass,
  paymentStatusBadgeClass,
} from '@/components/admin/admin-utils';
import type {
  CourierName,
  NotificationLogRow,
  OrderItemRow,
  OrderRow,
  OrderStatus,
  PaymentRow,
  ReturnRow,
  ShipmentRow,
} from '@/types/domain';

interface OrderBundleResponse {
  order: OrderRow;
  items: OrderItemRow[];
  payment: PaymentRow | null;
  shipment: ShipmentRow | null;
  shipments: ShipmentRow[];
  returns: ReturnRow[];
  notifications: NotificationLogRow[];
  store: Record<string, string>;
  whatsappLinks: {
    codConfirmUrl: string;
    trackingUrl: string;
  };
}

export function OrderDetailClient({ orderId }: { orderId: string }) {
  const { can } = useAdmin();
  const [bundle, setBundle] = useState<OrderBundleResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [courier, setCourier] = useState<CourierName>('Delhivery');
  const [notes, setNotes] = useState('');
  const [printMode, setPrintMode] = useState<'invoice' | 'packing_slip' | null>(null);

  const loadOrder = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/orders/${orderId}`, { cache: 'no-store' });
      if (res.status === 403) {
        setForbidden(true);
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to load order');
        return;
      }
      setBundle(data);
      setNotes(data.order.notes || '');
    } catch {
      setError('Network error loading order');
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    void loadOrder();
  }, [loadOrder]);

  const handleTransition = async (targetStatus: OrderStatus) => {
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/orders/${orderId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: targetStatus }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Status update failed');
        return;
      }
      setBundle(data);
      setFeedback(
        `Order updated to "${targetStatus}".${
          data.restocked ? ' Variant stock automatically restored.' : ''
        }`
      );
    } catch {
      setError('Network error updating order status');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateShipment = async () => {
    if (!bundle) return;
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/orders/${bundle.order.id}/shipment`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ courier }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to generate AWB shipment');
        return;
      }
      setFeedback(
        `Shipment created (${data.shipment.courier} AWB: ${data.shipment.awb_number}, mode: ${data.mode}).`
      );
      await loadOrder();
    } catch {
      setError('Network error creating shipment');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveNotes = async () => {
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/orders/${orderId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notes }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to save notes');
        return;
      }
      setBundle(data);
      setFeedback('Order notes updated.');
    } catch {
      setError('Network error saving notes');
    } finally {
      setBusy(false);
    }
  };

  if (forbidden) return <AccessDeniedCard />;
  if (loading) return <div className="surface-card">Loading order detail...</div>;
  if (!bundle) {
    return (
      <div className="surface-card" style={{ display: 'grid', gap: 12 }}>
        <div className="alert alert-danger">{error || 'Order not found'}</div>
        <Link href="/admin/orders" className="btn btn-ghost btn-sm" style={{ width: 'fit-content' }}>
          ← Back to Orders
        </Link>
      </div>
    );
  }

  const { order, items, payment, shipment, returns, notifications, store, whatsappLinks } = bundle;
  const nextStatuses = canTransitionFrom(order.status);

  if (printMode) {
    return (
      <AdminPrintInvoice
        mode={printMode}
        order={order}
        items={items}
        shipment={shipment}
        store={store}
        onClose={() => setPrintMode(null)}
      />
    );
  }

  return (
    <>
      <div className="admin-page-header">
        <div>
          <div className="eyebrow">Order Management</div>
          <h1 className="admin-page-title">{order.order_number}</h1>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
            <span className={orderStatusBadgeClass(order.status)}>{order.status}</span>
            <span className={paymentStatusBadgeClass(order.payment_status)}>
              {order.payment_method} · {order.payment_status}
            </span>
            {order.stock_restocked === 1 && <span className="badge badge-gold">Stock Restocked</span>}
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setPrintMode('packing_slip')}
          >
            Print Packing Slip
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setPrintMode('invoice')}
          >
            Print GST Tax Invoice
          </button>
          <Link href="/admin/orders" className="btn btn-ghost btn-sm">
            ← All Orders
          </Link>
        </div>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}
      {feedback && <div className="alert alert-success">{feedback}</div>}

      {/* Actions & AWB */}
      <div className="admin-grid-2">
        <div className="surface-card" style={{ display: 'grid', gap: 14 }}>
          <h2 className="font-display" style={{ fontSize: 24, color: 'var(--color-maroon)' }}>
            Order Lifecycle Actions
          </h2>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {nextStatuses.includes('Confirmed') &&
              (order.payment_method === 'COD'
                ? can('orders:confirm_cod')
                : can('payments:write')) && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={busy}
                  onClick={() => void handleTransition('Confirmed')}
                >
                  {order.payment_method === 'COD' ? 'Confirm COD Order' : 'Mark Confirmed'}
                </button>
              )}

            {nextStatuses.includes('Packed') && can('orders:pack') && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={busy}
                onClick={() => void handleTransition('Packed')}
              >
                Mark Packed
              </button>
            )}

            {nextStatuses.includes('Out for Delivery') && can('orders:ship') && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={busy}
                onClick={() => void handleTransition('Out for Delivery')}
              >
                Out for Delivery
              </button>
            )}

            {nextStatuses.includes('Delivered') && can('orders:ship') && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={busy}
                onClick={() => void handleTransition('Delivered')}
              >
                Mark Delivered
              </button>
            )}

            {nextStatuses.includes('Cancelled') && can('orders:cancel_rto') && (
              <button
                type="button"
                className="btn btn-danger btn-sm"
                disabled={busy}
                onClick={() => void handleTransition('Cancelled')}
              >
                Cancel &amp; Restock
              </button>
            )}

            {nextStatuses.includes('RTO') && can('orders:cancel_rto') && (
              <button
                type="button"
                className="btn btn-danger btn-sm"
                disabled={busy}
                onClick={() => void handleTransition('RTO')}
              >
                Mark RTO &amp; Restock
              </button>
            )}
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, paddingTop: 6 }}>
            <a
              href={whatsappLinks.codConfirmUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-ghost btn-sm"
            >
              WhatsApp COD Prompt
            </a>
            <a
              href={whatsappLinks.trackingUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-ghost btn-sm"
            >
              WhatsApp Tracking Link
            </a>
          </div>

          {(order.status === 'Confirmed' || order.status === 'Packed') &&
            !shipment &&
            can('orders:ship') && (
              <div
                style={{
                  borderTop: '1px solid var(--color-border-cream)',
                  paddingTop: 14,
                  display: 'grid',
                  gap: 10,
                }}
              >
                <div className="eyebrow" style={{ fontSize: 11 }}>
                  Generate Shiprocket AWB &amp; Dispatch
                </div>
                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                  <select
                    className="form-select"
                    style={{ maxWidth: 200 }}
                    value={courier}
                    onChange={(e) => setCourier(e.target.value as CourierName)}
                  >
                    <option value="Delhivery">Delhivery</option>
                    <option value="Blue Dart">Blue Dart</option>
                    <option value="DTDC">DTDC</option>
                    <option value="Xpressbees">Xpressbees</option>
                  </select>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={busy}
                    onClick={() => void handleCreateShipment()}
                  >
                    {busy ? 'Generating AWB...' : 'Generate AWB & Ship'}
                  </button>
                </div>
              </div>
            )}

          {shipment && (
            <div
              style={{
                borderTop: '1px solid var(--color-border-cream)',
                paddingTop: 14,
                fontSize: 13,
                display: 'grid',
                gap: 4,
              }}
            >
              <div className="eyebrow" style={{ fontSize: 11 }}>
                Active Shipment
              </div>
              <div>
                <strong>Courier:</strong> {shipment.courier} · <strong>AWB:</strong>{' '}
                <code>{shipment.awb_number}</code>
              </div>
              <div>
                <strong>Status:</strong> {shipment.status} · <strong>Est. Delivery:</strong>{' '}
                {shipment.estimated_delivery || '—'}
              </div>
              <div>
                <a
                  href={shipment.tracking_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: 'var(--color-maroon)', textDecoration: 'underline' }}
                >
                  Open Public Tracking Page →
                </a>
              </div>
            </div>
          )}
        </div>

        {/* Customer & Totals */}
        <div className="surface-card" style={{ display: 'grid', gap: 12 }}>
          <h2 className="font-display" style={{ fontSize: 24, color: 'var(--color-maroon)' }}>
            Customer, Shipping &amp; GST Summary
          </h2>
          <div style={{ fontSize: 14 }}>
            <strong>{order.customer_name}</strong> · +91 {order.customer_phone}
            {order.customer_email ? ` · ${order.customer_email}` : ''}
          </div>
          <div style={{ fontSize: 13, color: 'var(--color-muted)' }}>
            Ship to: {order.shipping_name}, {order.shipping_line1}
            {order.shipping_line2 ? `, ${order.shipping_line2}` : ''}, {order.shipping_city},{' '}
            {order.shipping_state} — {order.shipping_pincode}
          </div>
          <div
            style={{
              borderTop: '1px solid var(--color-border-cream)',
              paddingTop: 10,
              display: 'grid',
              gap: 4,
              fontSize: 13,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Subtotal (incl. GST):</span>
              <span>{formatInr(order.subtotal)}</span>
            </div>
            {order.coupon_discount > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--color-success)' }}>
                <span>Coupon ({order.coupon_code}):</span>
                <span>-{formatInr(order.coupon_discount)}</span>
              </div>
            )}
            {order.prepaid_discount > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--color-success)' }}>
                <span>Prepaid Discount:</span>
                <span>-{formatInr(order.prepaid_discount)}</span>
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Shipping + COD Fee:</span>
              <span>{formatInr(order.shipping_fee + order.cod_fee)}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--color-muted)' }}>
              <span>Taxable / CGST / SGST / IGST:</span>
              <span>
                {formatInr(order.taxable_amount)} / {formatInr(order.cgst_amount)} /{' '}
                {formatInr(order.sgst_amount)} / {formatInr(order.igst_amount)}
              </span>
            </div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontWeight: 700,
                fontSize: 16,
                color: 'var(--color-maroon)',
                borderTop: '1px solid var(--color-border-cream)',
                paddingTop: 6,
              }}
            >
              <span>Total Paid / Payable:</span>
              <span>{formatInr(order.total)}</span>
            </div>
            {payment && (
              <div style={{ fontSize: 12, color: 'var(--color-muted)' }}>
                Gateway: {payment.gateway} · Payment ID: {payment.gateway_payment_id || '—'}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Items Table */}
      <div className="surface-card" style={{ display: 'grid', gap: 12 }}>
        <h3 className="font-display" style={{ fontSize: 22, color: 'var(--color-maroon)' }}>
          Order Line Items (GST Breakdown)
        </h3>
        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Product</th>
                <th>SKU / Size</th>
                <th>HSN / GST</th>
                <th>Qty</th>
                <th>Unit Price</th>
                <th>Taxable</th>
                <th>CGST / SGST / IGST</th>
                <th>Line Total</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id}>
                  <td style={{ fontWeight: 500 }}>{item.title}</td>
                  <td>
                    <div>{item.size}</div>
                    <div style={{ fontSize: 11, color: 'var(--color-muted)' }}>{item.sku}</div>
                  </td>
                  <td>
                    {item.hsn_code} ({item.gst_rate}%)
                  </td>
                  <td>{item.quantity}</td>
                  <td>{formatInr(item.unit_price)}</td>
                  <td>{formatInr(item.taxable_value)}</td>
                  <td style={{ fontSize: 12 }}>
                    {formatInr(item.cgst_amount)} / {formatInr(item.sgst_amount)} /{' '}
                    {formatInr(item.igst_amount)}
                  </td>
                  <td style={{ fontWeight: 600 }}>{formatInr(item.line_total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Notes & Logs */}
      <div className="admin-grid-2">
        <div className="surface-card" style={{ display: 'grid', gap: 10 }}>
          <h3 className="font-display" style={{ fontSize: 22, color: 'var(--color-maroon)' }}>
            Internal Order Notes
          </h3>
          <textarea
            className="form-textarea"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Delivery instructions, COD call verification notes..."
          />
          <div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={busy}
              onClick={() => void handleSaveNotes()}
            >
              Save Notes
            </button>
          </div>
          {returns.length > 0 && (
            <div style={{ marginTop: 10, borderTop: '1px solid var(--color-border-cream)', paddingTop: 10 }}>
              <div className="eyebrow" style={{ fontSize: 11, marginBottom: 6 }}>
                Linked Returns ({returns.length})
              </div>
              {returns.map((r) => (
                <div key={r.id} style={{ fontSize: 13, marginBottom: 4 }}>
                  #{r.id} ({r.type}) · Status: <strong>{r.status}</strong> · QC: {r.qc_status}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="surface-card" style={{ display: 'grid', gap: 10 }}>
          <h3 className="font-display" style={{ fontSize: 22, color: 'var(--color-maroon)' }}>
            Notification Audit Trail
          </h3>
          {notifications.length === 0 ? (
            <p style={{ color: 'var(--color-muted)', fontSize: 13 }}>No notification logs yet.</p>
          ) : (
            <div style={{ display: 'grid', gap: 8 }}>
              {notifications.map((n) => (
                <div
                  key={n.id}
                  style={{
                    padding: 10,
                    border: '1px solid var(--color-border-cream)',
                    fontSize: 12,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 600 }}>
                    <span>
                      {n.event_type} ({n.channel})
                    </span>
                    <span className="badge badge-neutral">{n.status}</span>
                  </div>
                  <div style={{ color: 'var(--color-muted)', marginTop: 2 }}>
                    To: {n.recipient} · {formatDateTime(n.created_at)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
