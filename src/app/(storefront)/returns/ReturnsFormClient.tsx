'use client';

import Link from 'next/link';
import { useState } from 'react';
import type { OrderItemRow, ReturnRow } from '@/types/domain';

function normalizePhone(input: string): string {
  const digits = input.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  return digits;
}

export default function ReturnsFormClient({ windowDays }: { windowDays: number }) {
  const [orderNumber, setOrderNumber] = useState('');
  const [phone, setPhone] = useState('');
  const [lookupItems, setLookupItems] = useState<OrderItemRow[]>([]);
  const [lookupStatus, setLookupStatus] = useState('');
  const [lookupBusy, setLookupBusy] = useState(false);

  const [orderItemId, setOrderItemId] = useState('');
  const [type, setType] = useState<'return_refund' | 'size_exchange'>('return_refund');
  const [requestedSize, setRequestedSize] = useState('M');
  const [reason, setReason] = useState('');
  const [uncutUnusedConfirmed, setUncutUnusedConfirmed] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [created, setCreated] = useState<ReturnRow | null>(null);

  const handleLookupOrder = async () => {
    const cleanPhone = normalizePhone(phone);
    if (!orderNumber.trim() || !/^[6-9]\d{9}$/.test(cleanPhone)) {
      setError('Enter your Order Number and 10-digit Mobile Number to look up items.');
      return;
    }
    setLookupBusy(true);
    setError('');
    try {
      const res = await fetch(
        `/api/orders/track?orderNumber=${encodeURIComponent(orderNumber.trim())}&phone=${encodeURIComponent(cleanPhone)}`
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Order not found');
      }
      setLookupItems((data.items || []) as OrderItemRow[]);
      setLookupStatus(data.order?.status || '');
    } catch (err) {
      setLookupItems([]);
      setLookupStatus('');
      setError(err instanceof Error ? err.message : 'Could not find order');
    } finally {
      setLookupBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setCreated(null);
    const cleanPhone = normalizePhone(phone);

    if (!orderNumber.trim()) {
      setError('Order number is required.');
      return;
    }
    if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
      setError('Enter a valid 10-digit Indian mobile number.');
      return;
    }
    if (reason.trim().length < 5) {
      setError('Please describe the reason for your return or exchange.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/returns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderNumber: orderNumber.trim().toUpperCase(),
          phone: cleanPhone,
          orderItemId: orderItemId ? Number(orderItemId) : null,
          type,
          requestedSize: type === 'size_exchange' ? requestedSize : '',
          reason: reason.trim(),
          uncutUnusedConfirmed,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not submit return request');
      }
      setCreated(data.returnRequest as ReturnRow);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit return request');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="surface-card" style={{ display: 'grid', gap: '18px' }}>
      <div>
        <h2 className="font-display" style={{ fontSize: '28px', color: 'var(--color-maroon)' }}>
          Submit a Return or Size Exchange Request
        </h2>
        <p style={{ fontSize: '14px', color: 'var(--color-muted)', marginTop: '4px' }}>
          Eligible for Delivered orders within {windowDays} days. Already signed in? You can also manage returns from{' '}
          <Link href="/account/orders" style={{ color: 'var(--color-maroon)', textDecoration: 'underline' }}>
            My Orders
          </Link>.
        </p>
      </div>

      {error && (
        <div className="alert alert-danger" role="alert">
          {error}
        </div>
      )}

      {created && (
        <div className="alert alert-success" role="status">
          <strong>Request #{created.id} Submitted!</strong> Your {created.type === 'size_exchange' ? 'size exchange' : 'return & refund'} request for order{' '}
          <strong>{orderNumber.toUpperCase()}</strong> is now queued for QC &amp; pickup scheduling.
        </div>
      )}

      <form onSubmit={handleSubmit} style={{ display: 'grid', gap: '16px' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px', alignItems: 'end' }}>
          <div className="form-group">
            <label className="form-label" htmlFor="ret-order-number">
              Order Number *
            </label>
            <input
              id="ret-order-number"
              type="text"
              required
              className="form-input"
              value={orderNumber}
              onChange={(e) => setOrderNumber(e.target.value.toUpperCase())}
              placeholder="e.g. ALN-2026-0005"
            />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="ret-phone">
              Mobile Number Used on Order *
            </label>
            <input
              id="ret-phone"
              type="tel"
              required
              className="form-input"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="10-digit mobile"
            />
          </div>

          <button
            type="button"
            className="btn btn-ghost"
            disabled={lookupBusy}
            onClick={() => void handleLookupOrder()}
          >
            {lookupBusy ? 'Checking...' : 'Load Order Items'}
          </button>
        </div>

        {lookupStatus && (
          <div className="alert alert-info" style={{ fontSize: '13px' }}>
            Order status: <strong>{lookupStatus}</strong>
            {lookupStatus !== 'Delivered' && ' — Note: Only Delivered orders are eligible for return/exchange.'}
          </div>
        )}

        {lookupItems.length > 0 && (
          <div className="form-group">
            <label className="form-label" htmlFor="ret-item-select">
              Select Item (Optional)
            </label>
            <select
              id="ret-item-select"
              className="form-select"
              value={orderItemId}
              onChange={(e) => setOrderItemId(e.target.value)}
            >
              <option value="">Entire Order ({lookupItems.length} item{lookupItems.length === 1 ? '' : 's'})</option>
              {lookupItems.map((item) => (
                <option key={item.id} value={String(item.id)}>
                  {item.title} ({item.size}) × {item.quantity}
                </option>
              ))}
            </select>
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px' }}>
          <div className="form-group">
            <label className="form-label" htmlFor="ret-req-type">
              Request Type *
            </label>
            <select
              id="ret-req-type"
              className="form-select"
              value={type}
              onChange={(e) => setType(e.target.value as 'return_refund' | 'size_exchange')}
            >
              <option value="return_refund">Return &amp; Refund</option>
              <option value="size_exchange">Free First Size Exchange</option>
            </select>
          </div>

          {type === 'size_exchange' && (
            <div className="form-group">
              <label className="form-label" htmlFor="ret-new-size">
                Replacement Size *
              </label>
              <select
                id="ret-new-size"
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
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="ret-reason-input">
            Reason for Return / Exchange *
          </label>
          <textarea
            id="ret-reason-input"
            required
            className="form-textarea"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Share size fit feedback or any quality concern..."
          />
        </div>

        <label className="alert alert-warning" style={{ display: 'flex', gap: '10px', alignItems: 'flex-start', cursor: 'pointer', fontSize: '13px' }}>
          <input
            type="checkbox"
            checked={uncutUnusedConfirmed}
            onChange={(e) => setUncutUnusedConfirmed(e.target.checked)}
            style={{ marginTop: '3px' }}
          />
          <span>
            <strong>Condition Confirmation (Required for Unstitched Sets):</strong> I confirm that the item(s) are unused, unwashed, uncut, untailored, and retain original ALNOOR tags and packaging.
          </span>
        </label>

        <div>
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? 'Submitting Request...' : 'Submit Return / Exchange Request'}
          </button>
        </div>
      </form>
    </div>
  );
}
