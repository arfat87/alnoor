'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { formatGstInvoiceNumber } from '@/lib/gst';
import type {
  OrderItemRow,
  OrderRow,
  ReturnRow,
  ShipmentRow,
  StoreSettings,
} from '@/types/domain';

type CustomerReturnRow = Omit<ReturnRow, 'admin_notes'>;

interface OrderDetailItem extends OrderItemRow {
  product_slug: string;
  stitch_type: string;
  image_url: string;
}

interface OrderDetailClientProps {
  order: OrderRow;
  items: OrderDetailItem[];
  shipment: ShipmentRow | null;
  payment: {
    gateway: string;
    gateway_order_id: string | null;
    gateway_payment_id: string | null;
    method: string;
    amount: number;
    status: string;
    settled_at: string | null;
    created_at: string;
  } | null;
  initialReturns: CustomerReturnRow[];
  store: StoreSettings;
}

function formatInr(amount: number): string {
  const rounded = Math.round(amount * 100) / 100;
  return `₹${rounded.toLocaleString('en-IN', {
    minimumFractionDigits: Number.isInteger(rounded) ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export default function OrderDetailClient({
  order,
  items,
  shipment,
  payment,
  initialReturns,
  store,
}: OrderDetailClientProps) {
  const router = useRouter();
  const [returnsList, setReturnsList] = useState<CustomerReturnRow[]>(initialReturns);
  const [modalOpen, setModalOpen] = useState(false);

  const [reqType, setReqType] = useState<'return_refund' | 'size_exchange'>('return_refund');
  const [orderItemId, setOrderItemId] = useState<string>('');
  const [requestedSize, setRequestedSize] = useState('M');
  const [reason, setReason] = useState('');
  const [uncutUnusedConfirmed, setUncutUnusedConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [formSuccess, setFormSuccess] = useState('');

  const isIntraState =
    order.igst_amount === 0 &&
    (order.cgst_amount > 0 ||
      order.sgst_amount > 0 ||
      order.dispatch_state.trim().toLowerCase() ===
        order.shipping_state.trim().toLowerCase());

  const windowDays = Math.max(1, Number(store.return_window_days ?? 7));
  const deliveredRef = shipment?.delivered_at || order.updated_at;
  const daysElapsed =
    (Date.now() - new Date(deliveredRef).getTime()) / (1000 * 60 * 60 * 24);
  const canRequestReturn =
    order.status === 'Delivered' &&
    (!Number.isFinite(daysElapsed) || daysElapsed <= windowDays);

  const selectedItem = orderItemId
    ? items.find((i) => String(i.id) === orderItemId)
    : undefined;
  const requiresUnstitchedConfirm = selectedItem
    ? selectedItem.stitch_type === 'Unstitched'
    : items.some((i) => i.stitch_type === 'Unstitched');

  const handleSubmitReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (reason.trim().length < 5) {
      setFormError('Please describe the reason (minimum 5 characters).');
      return;
    }
    if (requiresUnstitchedConfirm && !uncutUnusedConfirmed) {
      setFormError(
        'Please confirm the unstitched fabric set is uncut, unwashed, and unused.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/returns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: order.id,
          orderItemId: orderItemId ? Number(orderItemId) : null,
          type: reqType,
          requestedSize: reqType === 'size_exchange' ? requestedSize : '',
          reason: reason.trim(),
          uncutUnusedConfirmed,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not submit return request');
      }
      setReturnsList((prev) => [data.returnRequest as CustomerReturnRow, ...prev]);
      setFormSuccess(
        `Return/Exchange request #${data.returnRequest.id} submitted successfully.`
      );
      setModalOpen(false);
      router.refresh();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Could not submit return request'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{ display: 'grid', gap: '24px' }}>
      {/* Action Header (hidden when printing) */}
      <div
        className="surface-card no-print"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px',
          alignItems: 'center',
        }}
      >
        <div>
          <Link href="/account/orders" style={{ fontSize: '13px', color: 'var(--color-maroon)' }}>
            ← Back to My Orders
          </Link>
          <h2 className="font-display" style={{ fontSize: '30px', color: 'var(--color-maroon)', marginTop: '4px' }}>
            Order {order.order_number}
          </h2>
          <p style={{ fontSize: '13px', color: 'var(--color-muted)' }}>
            Status: <strong style={{ color: 'var(--color-ink)' }}>{order.status}</strong> · Placed{' '}
            {new Date(order.created_at).toLocaleDateString('en-IN', { dateStyle: 'medium' })}
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => window.print()}
          >
            Print GST Tax Invoice
          </button>
          {canRequestReturn && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                setFormError('');
                setModalOpen(true);
              }}
            >
              Request Return / Exchange
            </button>
          )}
        </div>
      </div>

      {formSuccess && (
        <div className="alert alert-success no-print">{formSuccess}</div>
      )}

      {/* Shipment Tracking Block (no-print) */}
      {shipment && (
        <div className="surface-card no-print" style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', alignItems: 'center' }}>
          <div style={{ display: 'grid', gap: '4px' }}>
            <span className="eyebrow" style={{ fontSize: '11px' }}>Courier &amp; Tracking</span>
            <strong>
              {shipment.courier} · AWB: {shipment.awb_number}
            </strong>
            <span style={{ fontSize: '13px', color: 'var(--color-muted)' }}>
              Shipment Status: {shipment.status.replace(/_/g, ' ')}
              {shipment.delivered_at &&
                ` · Delivered on ${new Date(shipment.delivered_at).toLocaleDateString('en-IN', { dateStyle: 'medium' })}`}
            </span>
          </div>
          {shipment.tracking_url && (
            <a
              href={shipment.tracking_url}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-ghost btn-sm"
            >
              Track AWB ↗
            </a>
          )}
        </div>
      )}

      {/* Existing Returns */}
      {returnsList.length > 0 && (
        <div className="surface-card no-print" style={{ display: 'grid', gap: '10px' }}>
          <h3 className="font-display" style={{ fontSize: '22px', color: 'var(--color-maroon)' }}>
            Return &amp; Exchange Requests
          </h3>
          {returnsList.map((ret) => (
            <div
              key={ret.id}
              style={{
                padding: '12px',
                backgroundColor: 'var(--color-cream)',
                border: '1px solid var(--color-border-cream)',
                display: 'flex',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '10px',
              }}
            >
              <div style={{ fontSize: '14px' }}>
                <strong>
                  #{ret.id} — {ret.type === 'size_exchange' ? `Size Exchange (${ret.requested_size})` : 'Return & Refund'}
                </strong>
                <p style={{ color: 'var(--color-muted)', fontSize: '13px' }}>Reason: {ret.reason}</p>
              </div>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <span className="badge badge-gold">{ret.status}</span>
                <span className="badge badge-neutral">QC: {ret.qc_status}</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Printable GST Tax Invoice Sheet */}
      <div className="surface-card print-sheet" style={{ display: 'grid', gap: '20px' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '16px',
            borderBottom: '2px solid var(--color-maroon)',
            paddingBottom: '16px',
          }}
        >
          <div>
            <p className="wordmark" style={{ fontSize: '26px' }}>ALNOOR</p>
            <p style={{ fontSize: '13px', fontWeight: 600, marginTop: '4px' }}>
              TAX INVOICE (Original for Recipient)
            </p>
            <p style={{ fontSize: '12px', fontWeight: 600, marginTop: '4px' }}>
              {store.legal_entity_name || 'ALNOOR Textile Craft Private Limited'}
            </p>
            <p style={{ fontSize: '12px', color: 'var(--color-muted)', marginTop: '2px' }}>
              Dispatch From: {store.dispatch_city || 'Surat'}, {order.dispatch_state} (State Code: 24 - Gujarat) ·{' '}
              {store.grievance_address || 'Ring Road Textile Market, Surat, Gujarat 395002'}
            </p>
            <p style={{ fontSize: '12px', fontWeight: 600, marginTop: '2px' }}>
              GSTIN: {store.gstin || '24AABCA9999K1Z5'} · Reverse Charge: No
            </p>
          </div>

          <div style={{ textAlign: 'right', fontSize: '13px' }}>
            <p><strong>Invoice No:</strong> {formatGstInvoiceNumber(order.order_number, order.created_at)}</p>
            <p><strong>Order No:</strong> {order.order_number}</p>
            <p>
              <strong>Invoice Date:</strong>{' '}
              {new Date(order.created_at).toLocaleDateString('en-IN', { dateStyle: 'medium' })}
            </p>
            <p>
              <strong>Payment:</strong> {order.payment_method} ({order.payment_status})
            </p>
            {payment?.gateway_payment_id && (
              <p><strong>Payment Ref:</strong> {payment.gateway_payment_id}</p>
            )}
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px', fontSize: '13px' }}>
          <div>
            <p className="eyebrow" style={{ fontSize: '11px', marginBottom: '4px' }}>Billed &amp; Shipped To</p>
            <p style={{ fontWeight: 600 }}>{order.shipping_name}</p>
            <p>{order.shipping_line1}</p>
            {order.shipping_line2 && <p>{order.shipping_line2}</p>}
            <p>
              {order.shipping_city}, {order.shipping_state} — {order.shipping_pincode}
            </p>
            <p>Mobile: +91 {order.shipping_phone}</p>
          </div>
          <div>
            <p className="eyebrow" style={{ fontSize: '11px', marginBottom: '4px' }}>Place of Supply &amp; Tax Type</p>
            <p><strong>Place of Supply:</strong> {order.shipping_state}</p>
            <p><strong>Dispatch State:</strong> {order.dispatch_state} (State Code: 24 - Gujarat)</p>
            <p>
              <strong>Supply Classification:</strong>{' '}
              {isIntraState ? 'Intra-State (CGST + SGST)' : 'Inter-State (IGST)'}
            </p>
            <p><strong>Reverse Charge:</strong> No</p>
          </div>
        </div>

        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Item &amp; SKU</th>
                <th>HSN</th>
                <th>Qty</th>
                <th>Taxable ₹</th>
                {isIntraState ? (
                  <>
                    <th>CGST</th>
                    <th>SGST</th>
                  </>
                ) : (
                  <th>IGST</th>
                )}
                <th style={{ textAlign: 'right' }}>Total ₹</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id}>
                  <td>
                    <div style={{ fontWeight: 600 }}>{item.title}</div>
                    <div style={{ fontSize: '12px', color: 'var(--color-muted)' }}>
                      Size: {item.size} · SKU: {item.sku} · GST {item.gst_rate}%
                    </div>
                  </td>
                  <td>{item.hsn_code}</td>
                  <td>{item.quantity}</td>
                  <td>{formatInr(item.taxable_value)}</td>
                  {isIntraState ? (
                    <>
                      <td>
                        {formatInr(item.cgst_amount)} ({item.gst_rate / 2}%)
                      </td>
                      <td>
                        {formatInr(item.sgst_amount)} ({item.gst_rate / 2}%)
                      </td>
                    </>
                  ) : (
                    <td>
                      {formatInr(item.igst_amount)} ({item.gst_rate}%)
                    </td>
                  )}
                  <td style={{ textAlign: 'right', fontWeight: 600 }}>
                    {formatInr(item.line_total)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px', alignItems: 'flex-end' }}>
          <div style={{ fontSize: '12px', color: 'var(--color-muted)', maxWidth: '400px', display: 'grid', gap: '4px' }}>
            <p><strong>Country of Origin:</strong> India (Designed in the Pakistani style · Made in India)</p>
            <p>All item prices are inclusive of GST. Computer-generated tax invoice; no physical signature required.</p>
          </div>

          <div style={{ minWidth: '280px', display: 'grid', gap: '6px', fontSize: '13px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Gross Subtotal</span>
              <span>{formatInr(order.subtotal)}</span>
            </div>
            {order.coupon_discount > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Coupon Discount ({order.coupon_code})</span>
                <span>−{formatInr(order.coupon_discount)}</span>
              </div>
            )}
            {order.prepaid_discount > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Prepaid 5% Discount</span>
                <span>−{formatInr(order.prepaid_discount)}</span>
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Taxable Value</span>
              <span>{formatInr(order.taxable_amount)}</span>
            </div>
            {isIntraState ? (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Total CGST</span>
                  <span>{formatInr(order.cgst_amount)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Total SGST</span>
                  <span>{formatInr(order.sgst_amount)}</span>
                </div>
              </>
            ) : (
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Total IGST</span>
                <span>{formatInr(order.igst_amount)}</span>
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Shipping &amp; Handling</span>
              <span>{order.shipping_fee === 0 ? 'FREE' : formatInr(order.shipping_fee)}</span>
            </div>
            {order.cod_fee > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>COD Fee</span>
                <span>{formatInr(order.cod_fee)}</span>
              </div>
            )}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                borderTop: '1px solid var(--color-ink)',
                paddingTop: '8px',
                fontSize: '16px',
                fontWeight: 700,
                color: 'var(--color-maroon)',
              }}
            >
              <span>Grand Total (INR)</span>
              <span>{formatInr(order.total)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Return / Exchange Modal */}
      {modalOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="return-modal-title">
          <div className="modal-panel" style={{ display: 'grid', gap: '16px' }}>
            <div className="modal-header" style={{ marginBottom: 0 }}>
              <h3 id="return-modal-title" className="modal-title">
                Request Return / Size Exchange
              </h3>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setModalOpen(false)}
              >
                ✕
              </button>
            </div>

            {formError && <div className="alert alert-danger">{formError}</div>}

            <form onSubmit={handleSubmitReturn} style={{ display: 'grid', gap: '14px' }}>
              <div className="form-group">
                <label className="form-label" htmlFor="ret-type">
                  Request Type
                </label>
                <select
                  id="ret-type"
                  className="form-select"
                  value={reqType}
                  onChange={(e) => setReqType(e.target.value as 'return_refund' | 'size_exchange')}
                >
                  <option value="return_refund">Return for Refund</option>
                  <option value="size_exchange">Free First Size Exchange</option>
                </select>
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="ret-item">
                  Select Item
                </label>
                <select
                  id="ret-item"
                  className="form-select"
                  value={orderItemId}
                  onChange={(e) => setOrderItemId(e.target.value)}
                >
                  <option value="">Entire Order ({items.length} item{items.length === 1 ? '' : 's'})</option>
                  {items.map((item) => (
                    <option key={item.id} value={String(item.id)}>
                      {item.title} ({item.size}) — {item.stitch_type}
                    </option>
                  ))}
                </select>
              </div>

              {reqType === 'size_exchange' && (
                <div className="form-group">
                  <label className="form-label" htmlFor="ret-size">
                    Replacement Size Needed
                  </label>
                  <select
                    id="ret-size"
                    className="form-select"
                    value={requestedSize}
                    onChange={(e) => setRequestedSize(e.target.value)}
                  >
                    {['S', 'M', 'L', 'XL', 'XXL', '4-5Y', '6-7Y', '8-9Y'].map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="form-group">
                <label className="form-label" htmlFor="ret-reason">
                  Reason for Return / Exchange *
                </label>
                <textarea
                  id="ret-reason"
                  required
                  className="form-textarea"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Tell us what went wrong (fit issue, fabric defect, etc.)"
                />
              </div>

              {requiresUnstitchedConfirm && (
                <label className="alert alert-warning" style={{ display: 'flex', gap: '10px', alignItems: 'flex-start', cursor: 'pointer', fontSize: '13px' }}>
                  <input
                    type="checkbox"
                    checked={uncutUnusedConfirmed}
                    onChange={(e) => setUncutUnusedConfirmed(e.target.checked)}
                    style={{ marginTop: '3px' }}
                  />
                  <span>
                    <strong>Unstitched Condition Declaration:</strong> I confirm that the unstitched fabric set is completely uncut, unwashed, unused, and retains all original tags/packaging.
                  </span>
                </label>
              )}

              <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setModalOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={submitting}>
                  {submitting ? 'Submitting...' : 'Submit Request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
