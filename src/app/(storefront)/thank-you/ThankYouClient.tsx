'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect } from 'react';
import type { OrderItemRow, OrderRow } from '@/types/domain';

interface ThankYouClientProps {
  order: Omit<OrderRow, 'receipt_token'> | null;
  items: Array<OrderItemRow & { image_url: string }>;
  whatsappHref: string;
  gstin: string;
  receiptPrivate?: boolean;
}

function formatInr(amount: number): string {
  const rounded = Math.round(amount * 100) / 100;
  return `₹${rounded.toLocaleString('en-IN', {
    minimumFractionDigits: Number.isInteger(rounded) ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export default function ThankYouClient({
  order,
  items,
  whatsappHref,
  gstin,
  receiptPrivate = false,
}: ThankYouClientProps) {
  const searchParams = useSearchParams();
  const queryOrderNumber = searchParams.get('orderNumber') || '';
  const displayOrderNumber = order?.order_number || queryOrderNumber;

  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent('alnoor:cart-updated', { detail: { openDrawer: false } })
    );
  }, []);

  if (!order && receiptPrivate) {
    return (
      <div className="container" style={{ paddingBlock: '56px 80px' }}>
        <div
          className="surface-card"
          style={{
            maxWidth: '680px',
            margin: '0 auto',
            padding: '40px 32px',
            display: 'grid',
            gap: '20px',
            textAlign: 'center',
            justifyItems: 'center',
          }}
        >
          <span className="badge badge-gold">PROTECTED ORDER RECEIPT</span>
          <h1 className="section-title">Order receipt is private</h1>
          <p style={{ color: 'var(--color-muted)', maxWidth: '500px', lineHeight: 1.6 }}>
            Order receipt is private — please sign in or use your order confirmation link to view
            your order items, shipping details, and GST invoice.
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', justifyContent: 'center', paddingTop: '8px' }}>
            <Link href="/account/login?next=/account/orders" className="btn btn-primary">
              Sign In with Mobile OTP
            </Link>
            <Link
              href={
                queryOrderNumber
                  ? `/track-order?orderNumber=${encodeURIComponent(queryOrderNumber)}`
                  : '/track-order'
              }
              className="btn btn-secondary"
            >
              Track Order Status
            </Link>
            <Link href="/collections/all" className="btn btn-ghost">
              Continue Shopping
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="container" style={{ paddingBlock: '56px 80px' }}>
      <div className="surface-card" style={{ maxWidth: '860px', margin: '0 auto', padding: '40px 32px', display: 'grid', gap: '24px' }}>
        <div style={{ textAlign: 'center', display: 'grid', gap: '10px', justifyItems: 'center' }}>
          <span className="badge badge-success">
            {order?.payment_method === 'COD' ? 'COD ORDER PLACED' : 'ORDER CONFIRMED'}
          </span>
          <h1 className="section-title">
            Shukriya{order?.customer_name ? `, ${order.customer_name}` : ''}!
          </h1>
          <p style={{ color: 'var(--color-muted)', maxWidth: '520px' }}>
            {displayOrderNumber ? (
              <>
                Your ALNOOR order <strong style={{ color: 'var(--color-maroon)' }}>{displayOrderNumber}</strong> has been received at our Kolkata atelier.
              </>
            ) : (
              'Your ALNOOR order has been received at our Kolkata atelier.'
            )}
          </p>
        </div>

        {order && (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px' }}>
              <div style={{ padding: '16px', backgroundColor: 'var(--color-cream)', border: '1px solid var(--color-border-cream)' }}>
                <p className="eyebrow" style={{ fontSize: '11px', marginBottom: '6px' }}>Order Status</p>
                <p style={{ fontWeight: 600 }}>{order.status}</p>
                <p style={{ fontSize: '13px', color: 'var(--color-muted)', marginTop: '4px' }}>
                  Payment: {order.payment_method} ({order.payment_status})
                </p>
              </div>
              <div style={{ padding: '16px', backgroundColor: 'var(--color-cream)', border: '1px solid var(--color-border-cream)' }}>
                <p className="eyebrow" style={{ fontSize: '11px', marginBottom: '6px' }}>Shipping Address</p>
                <p style={{ fontWeight: 600 }}>{order.shipping_name}</p>
                <p style={{ fontSize: '13px', color: 'var(--color-muted)' }}>
                  {order.shipping_line1}
                  {order.shipping_line2 ? `, ${order.shipping_line2}` : ''}
                </p>
                <p style={{ fontSize: '13px', color: 'var(--color-muted)' }}>
                  {order.shipping_city}, {order.shipping_state} — {order.shipping_pincode}
                </p>
              </div>
              <div style={{ padding: '16px', backgroundColor: 'var(--color-cream)', border: '1px solid var(--color-border-cream)' }}>
                <p className="eyebrow" style={{ fontSize: '11px', marginBottom: '6px' }}>GST Tax Summary</p>
                <p style={{ fontSize: '13px' }}>Taxable: {formatInr(order.taxable_amount)}</p>
                {order.igst_amount > 0 ? (
                  <p style={{ fontSize: '13px' }}>IGST: {formatInr(order.igst_amount)}</p>
                ) : (
                  <p style={{ fontSize: '13px' }}>
                    CGST: {formatInr(order.cgst_amount)} · SGST: {formatInr(order.sgst_amount)}
                  </p>
                )}
                <p style={{ fontSize: '12px', color: 'var(--color-muted)', marginTop: '4px' }}>
                  GSTIN: {gstin}
                </p>
              </div>
            </div>

            {items.length > 0 && (
              <div style={{ display: 'grid', gap: '12px' }}>
                <h2 className="font-display" style={{ fontSize: '24px', color: 'var(--color-maroon)' }}>
                  Items Ordered
                </h2>
                <div style={{ borderTop: '1px solid var(--color-border-cream)' }}>
                  {items.map((item) => (
                    <div
                      key={item.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '14px',
                        padding: '12px 0',
                        borderBottom: '1px solid var(--color-border-cream)',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <img
                          src={item.image_url || '/images/hero-winter.webp'}
                          alt={item.title}
                          style={{ width: '52px', height: '68px', objectFit: 'cover', border: '1px solid var(--color-border-cream)' }}
                        />
                        <div>
                          <p style={{ fontWeight: 600 }}>{item.title}</p>
                          <p style={{ fontSize: '13px', color: 'var(--color-muted)' }}>
                            Size: {item.size} · Qty: {item.quantity} · HSN: {item.hsn_code} ({item.gst_rate}% GST)
                          </p>
                        </div>
                      </div>
                      <strong>{formatInr(item.line_total)}</strong>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div style={{ display: 'grid', gap: '6px', maxWidth: '340px', marginLeft: 'auto', fontSize: '14px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Subtotal</span>
                <span>{formatInr(order.subtotal)}</span>
              </div>
              {order.coupon_discount > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--color-success)' }}>
                  <span>Coupon ({order.coupon_code})</span>
                  <span>−{formatInr(order.coupon_discount)}</span>
                </div>
              )}
              {order.prepaid_discount > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--color-success)' }}>
                  <span>Prepaid 5% Discount</span>
                  <span>−{formatInr(order.prepaid_discount)}</span>
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Shipping</span>
                <span>{order.shipping_fee === 0 ? 'FREE' : formatInr(order.shipping_fee)}</span>
              </div>
              {order.cod_fee > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>COD Fee</span>
                  <span>{formatInr(order.cod_fee)}</span>
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: '8px', borderTop: '1px solid var(--color-border-cream)', fontSize: '17px', fontWeight: 700, color: 'var(--color-maroon)' }}>
                <span>Total</span>
                <span>{formatInr(order.total)}</span>
              </div>
            </div>
          </>
        )}

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', justifyContent: 'center', paddingTop: '8px' }}>
          {order && (
            <Link
              href={`/track-order?orderNumber=${encodeURIComponent(order.order_number)}`}
              className="btn btn-primary"
            >
              Track Order Status
            </Link>
          )}
          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-secondary"
          >
            Get WhatsApp Updates
          </a>
          <Link href="/collections/all" className="btn btn-ghost">
            Continue Shopping
          </Link>
        </div>
      </div>
    </div>
  );
}
