'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import type { OrderItemRow, OrderRow, ReturnRow, ShipmentRow } from '@/types/domain';

interface TimelineEntry {
  label: string;
  completed: boolean;
  current: boolean;
  timestamp: string | null;
}

interface TrackOrderPayload {
  order: OrderRow;
  items: Array<OrderItemRow & { image_url: string }>;
  shipment: ShipmentRow | null;
  payment: {
    gateway: string;
    method: string;
    amount: number;
    status: string;
    settled_at: string | null;
    created_at: string;
  } | null;
  returns: ReturnRow[];
  timeline: TimelineEntry[];
}

function formatInr(amount: number): string {
  const rounded = Math.round(amount * 100) / 100;
  return `₹${rounded.toLocaleString('en-IN', {
    minimumFractionDigits: Number.isInteger(rounded) ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export default function TrackOrderClient({ storeWhatsApp }: { storeWhatsApp: string }) {
  const searchParams = useSearchParams();
  const initialOrder = searchParams.get('orderNumber') || '';
  const initialPhone = searchParams.get('phone') || '';

  const [orderNumber, setOrderNumber] = useState(initialOrder);
  const [phone, setPhone] = useState(initialPhone);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<TrackOrderPayload | null>(null);

  const performLookup = useCallback(async (ord: string, ph: string) => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(
        `/api/orders/track?orderNumber=${encodeURIComponent(ord.trim())}&phone=${encodeURIComponent(ph.trim())}`,
        { cache: 'no-store' }
      );
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Order not found');
      }
      setResult(data as TrackOrderPayload);
    } catch (err) {
      setResult(null);
      setError(err instanceof Error ? err.message : 'Could not find order');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialOrder && initialPhone) {
      void performLookup(initialOrder, initialPhone);
    }
  }, [initialOrder, initialPhone, performLookup]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orderNumber.trim() || !phone.trim()) {
      setError('Please enter both your Order Number and 10-digit Mobile Number.');
      return;
    }
    await performLookup(orderNumber, phone);
  };

  const whatsappUrl = result
    ? `https://wa.me/${storeWhatsApp.replace(/\D/g, '')}?text=${encodeURIComponent(
        `Assalamu Alaikum ALNOOR! Checking status for Order ${result.order.order_number} (Phone: ${result.order.customer_phone}).`
      )}`
    : '';

  return (
    <div className="container" style={{ paddingBlock: '48px 80px' }}>
      <div style={{ maxWidth: '880px', margin: '0 auto', display: 'grid', gap: '28px' }}>
        <div>
          <p className="eyebrow">Order Status</p>
          <h1 className="section-title" style={{ marginTop: '6px' }}>
            Track Your Order
          </h1>
          <p style={{ color: 'var(--color-muted)', marginTop: '6px' }}>
            Enter your ALNOOR Order Number (e.g. <strong>ALN-2026-0004</strong>) and the mobile number used at checkout.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="surface-card" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px', alignItems: 'end' }}>
          <div className="form-group">
            <label className="form-label" htmlFor="track-order-number">
              Order Number
            </label>
            <input
              id="track-order-number"
              type="text"
              required
              className="form-input"
              value={orderNumber}
              onChange={(e) => setOrderNumber(e.target.value.toUpperCase())}
              placeholder="e.g. ALN-2026-0001"
            />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="track-phone">
              Mobile Number
            </label>
            <input
              id="track-phone"
              type="tel"
              required
              className="form-input"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="10-digit mobile"
            />
          </div>
          <button type="submit" className="btn btn-primary" disabled={loading}>
            {loading ? 'Tracking...' : 'Track Order'}
          </button>
        </form>

        {error && (
          <div className="alert alert-danger" role="alert">
            {error}
          </div>
        )}

        {result && (
          <div className="surface-card" style={{ display: 'grid', gap: '24px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', borderBottom: '1px solid var(--color-border-cream)', paddingBottom: '16px' }}>
              <div>
                <p className="eyebrow" style={{ fontSize: '11px' }}>Order Number</p>
                <h2 className="font-display" style={{ fontSize: '30px', color: 'var(--color-maroon)' }}>
                  {result.order.order_number}
                </h2>
                <p style={{ fontSize: '13px', color: 'var(--color-muted)' }}>
                  Placed on {new Date(result.order.created_at).toLocaleDateString('en-IN', { dateStyle: 'medium' })} ·{' '}
                  {result.order.payment_method} ({result.order.payment_status})
                </p>
              </div>
              <div style={{ textAlign: 'right', display: 'grid', gap: '6px', justifyItems: 'end' }}>
                <span className="badge badge-maroon">{result.order.status}</span>
                <strong style={{ fontSize: '18px' }}>{formatInr(result.order.total)}</strong>
              </div>
            </div>

            {/* Timeline */}
            <div style={{ display: 'grid', gap: '10px' }}>
              <h3 className="font-display" style={{ fontSize: '22px', color: 'var(--color-maroon)' }}>
                Fulfillment Timeline
              </h3>
              <div className="timeline-steps">
                {result.timeline.map((step, idx) => (
                  <div
                    key={`${step.label}-${idx}`}
                    className={`timeline-step ${step.completed ? 'reached' : ''}`}
                  >
                    <p style={{ fontWeight: 600, color: step.completed ? 'var(--color-maroon)' : 'var(--color-muted)' }}>
                      {step.completed ? '✓ ' : '○ '}
                      {step.label}
                    </p>
                    {step.timestamp && (
                      <p style={{ fontSize: '11px', color: 'var(--color-muted)', marginTop: '4px' }}>
                        {new Date(step.timestamp).toLocaleDateString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                        })}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Shipment AWB Card */}
            {result.shipment && (
              <div className="alert alert-info" style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', alignItems: 'center' }}>
                <div style={{ display: 'grid', gap: '3px', fontSize: '14px' }}>
                  <strong>
                    Courier: {result.shipment.courier} · AWB: {result.shipment.awb_number}
                  </strong>
                  <span>
                    Status: {result.shipment.status.replace(/_/g, ' ')}
                    {result.shipment.estimated_delivery &&
                      ` · Est. delivery: ${new Date(result.shipment.estimated_delivery).toLocaleDateString('en-IN', { dateStyle: 'medium' })}`}
                  </span>
                </div>
                {result.shipment.tracking_url && (
                  <a
                    href={result.shipment.tracking_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-secondary btn-sm"
                  >
                    Courier Tracking ↗
                  </a>
                )}
              </div>
            )}

            {/* Items */}
            <div style={{ display: 'grid', gap: '10px' }}>
              <h3 className="font-display" style={{ fontSize: '22px', color: 'var(--color-maroon)' }}>
                Order Items
              </h3>
              {result.items.map((item) => (
                <div
                  key={item.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '12px',
                    padding: '10px 0',
                    borderBottom: '1px solid var(--color-border-cream)',
                  }}
                >
                  <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                    <img
                      src={item.image_url || '/images/hero-winter.webp'}
                      alt={item.title}
                      style={{ width: '48px', height: '64px', objectFit: 'cover', border: '1px solid var(--color-border-cream)' }}
                    />
                    <div>
                      <p style={{ fontWeight: 600 }}>{item.title}</p>
                      <p style={{ fontSize: '13px', color: 'var(--color-muted)' }}>
                        Size: {item.size} × {item.quantity}
                      </p>
                    </div>
                  </div>
                  <strong>{formatInr(item.line_total)}</strong>
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ fontSize: '13px', color: 'var(--color-muted)' }}>
                Delivering to: {result.order.shipping_city}, {result.order.shipping_state} ({result.order.shipping_pincode})
              </div>
              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                {result.order.status === 'Delivered' && (
                  <Link href="/returns" className="btn btn-secondary btn-sm">
                    Request Return / Exchange
                  </Link>
                )}
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-ghost btn-sm"
                >
                  Need Help on WhatsApp
                </a>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
