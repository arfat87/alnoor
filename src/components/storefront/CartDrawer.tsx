'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { CartSummary } from '@/types/domain';
import { emitCartUpdated } from './storefront-events';

export interface CartDrawerProps {
  open: boolean;
  onClose: () => void;
  cart: CartSummary | null;
  loading: boolean;
  onCartChanged: (updated: CartSummary) => void;
}

function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export function CartDrawer({
  open,
  onClose,
  cart,
  loading,
  onCartChanged,
}: CartDrawerProps) {
  const [busyVariantId, setBusyVariantId] = useState<number | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  async function handleMutation(payload: {
    action: 'update' | 'remove';
    variantId: number;
    quantity?: number;
  }) {
    setBusyVariantId(payload.variantId);
    setError('');
    try {
      const res = await fetch('/api/cart', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || 'Could not update bag');
        return;
      }
      onCartChanged(data as CartSummary);
      emitCartUpdated({ openDrawer: false });
    } catch {
      setError('Network error while updating bag');
    } finally {
      setBusyVariantId(null);
    }
  }

  const items = cart?.items ?? [];
  const pricing = cart?.pricing;
  const threshold = pricing?.freeShippingThreshold ?? 1499;
  const subtotal = pricing?.subtotal ?? 0;
  const gap = pricing?.freeShippingGap ?? Math.max(0, threshold - subtotal);
  const progressPct =
    threshold > 0 ? Math.min(100, Math.round(((pricing?.afterCoupon ?? subtotal) / threshold) * 100)) : 100;

  return (
    <div
      className="cart-drawer-backdrop no-print"
      role="dialog"
      aria-modal="true"
      aria-label="Shopping Bag"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside className="cart-drawer">
        <div className="cart-drawer-header">
          <div>
            <p className="eyebrow" style={{ fontSize: 11 }}>
              ALNOOR Bag
            </p>
            <h2
              className="font-display"
              style={{ fontSize: 28, fontWeight: 600, color: 'var(--color-maroon)' }}
            >
              Your Selection ({cart?.itemCount ?? 0})
            </h2>
          </div>
          <button
            type="button"
            className="icon-btn"
            aria-label="Close bag drawer"
            onClick={onClose}
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div
          style={{
            padding: '12px 24px',
            backgroundColor: 'var(--color-cream)',
            borderBottom: '1px solid var(--color-border-cream)',
          }}
        >
          <p style={{ fontSize: 13, marginBottom: 8, color: 'var(--color-ink)' }}>
            {gap <= 0
              ? 'You unlocked Free Pan-India Shipping!'
              : `Add ${formatInr(gap)} more for Free Shipping across India`}
          </p>
          <div className="shipping-progress-track">
            <div
              className="shipping-progress-fill"
              style={{ width: `${items.length === 0 ? 0 : progressPct}%` }}
            />
          </div>
        </div>

        <div className="cart-drawer-body">
          {error ? (
            <div className="alert alert-danger" role="alert">
              {error}
            </div>
          ) : null}

          {loading && items.length === 0 ? (
            <p style={{ color: 'var(--color-muted)', fontSize: 14 }}>Loading your bag…</p>
          ) : items.length === 0 ? (
            <div style={{ padding: '40px 0', textAlign: 'center', display: 'grid', gap: 14 }}>
              <p className="font-display" style={{ fontSize: 26, color: 'var(--color-maroon)' }}>
                Your bag is empty
              </p>
              <p style={{ fontSize: 14, color: 'var(--color-muted)' }}>
                Explore Pakistani-style khaddar, chiffon, and Swiss lawn ensembles crafted in India.
              </p>
              <div>
                <Link
                  href="/collections/new-arrivals"
                  className="btn btn-primary"
                  onClick={onClose}
                >
                  Shop New Arrivals
                </Link>
              </div>
            </div>
          ) : (
            items.map((item) => {
              const isBusy = busyVariantId === item.variant_id;
              return (
                <div
                  key={item.variant_id}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '76px 1fr',
                    gap: 14,
                    paddingBottom: 16,
                    borderBottom: '1px solid var(--color-border-cream)',
                  }}
                >
                  <Link href={`/products/${item.slug}`} onClick={onClose}>
                    <img
                      src={item.image_url || '/images/noor-khaddar.webp'}
                      alt={item.title}
                      style={{
                        width: 76,
                        aspectRatio: '3 / 4',
                        objectFit: 'cover',
                        backgroundColor: item.swatch_hex || 'var(--swatch-khaddar)',
                        border: '1px solid var(--color-border-cream)',
                      }}
                    />
                  </Link>

                  <div style={{ display: 'grid', gap: 6, alignContent: 'start' }}>
                    <Link
                      href={`/products/${item.slug}`}
                      onClick={onClose}
                      className="font-display"
                      style={{ fontSize: 20, fontWeight: 600, lineHeight: 1.15 }}
                    >
                      {item.title}
                    </Link>
                    <p style={{ fontSize: 12, color: 'var(--color-muted)' }}>
                      Size: <strong>{item.size}</strong> · {item.fabric}
                    </p>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <strong style={{ fontSize: 15 }}>{formatInr(item.price)}</strong>
                      {item.mrp > item.price ? (
                        <span className="price-mrp">{formatInr(item.mrp)}</span>
                      ) : null}
                    </div>

                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        marginTop: 4,
                      }}
                    >
                      <div className="qty-stepper">
                        <button
                          type="button"
                          aria-label={`Decrease quantity for ${item.title}`}
                          disabled={isBusy}
                          onClick={() =>
                            item.quantity <= 1
                              ? handleMutation({ action: 'remove', variantId: item.variant_id })
                              : handleMutation({
                                  action: 'update',
                                  variantId: item.variant_id,
                                  quantity: item.quantity - 1,
                                })
                          }
                        >
                          −
                        </button>
                        <span>{item.quantity}</span>
                        <button
                          type="button"
                          aria-label={`Increase quantity for ${item.title}`}
                          disabled={isBusy || item.quantity >= item.stock}
                          onClick={() =>
                            handleMutation({
                              action: 'update',
                              variantId: item.variant_id,
                              quantity: item.quantity + 1,
                            })
                          }
                        >
                          +
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          handleMutation({ action: 'remove', variantId: item.variant_id })
                        }
                        disabled={isBusy}
                        style={{
                          background: 'transparent',
                          border: 'none',
                          fontSize: 12,
                          color: 'var(--color-muted)',
                          textDecoration: 'underline',
                        }}
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {items.length > 0 && (
          <div className="cart-drawer-footer">
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 15 }}>
              <span>Subtotal (incl. GST)</span>
              <strong style={{ fontSize: 18 }}>{formatInr(subtotal)}</strong>
            </div>
            <p style={{ fontSize: 12, color: 'var(--color-muted)' }}>
              Extra 5% prepaid discount on UPI/Card at checkout. COD up to ₹5,000.
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <Link href="/cart" className="btn btn-secondary" onClick={onClose}>
                View Bag
              </Link>
              <Link href="/checkout" className="btn btn-primary" onClick={onClose}>
                Checkout
              </Link>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
