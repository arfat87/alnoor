'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { CartSummary, PincodeCheckResult } from '@/types/domain';

function formatInr(amount: number): string {
  const rounded = Math.round(amount * 100) / 100;
  return `₹${rounded.toLocaleString('en-IN', {
    minimumFractionDigits: Number.isInteger(rounded) ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

function emitCartUpdated() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('alnoor:cart-updated', { detail: { openDrawer: false } })
    );
  }
}

export default function CartClient() {
  const [cart, setCart] = useState<CartSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [couponInput, setCouponInput] = useState('');
  const [couponBusy, setCouponBusy] = useState(false);
  const [couponMessage, setCouponMessage] = useState('');

  const [pincode, setPincode] = useState('');
  const [pincodeInfo, setPincodeInfo] = useState<PincodeCheckResult | null>(null);
  const [pincodeError, setPincodeError] = useState('');
  const [pincodeBusy, setPincodeBusy] = useState(false);

  const skipSelfEventRef = useRef(false);

  const loadCart = useCallback(async (pin?: string) => {
    try {
      const qs = pin ? `?pincode=${encodeURIComponent(pin)}` : '';
      const res = await fetch(`/api/cart${qs}`, { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not load your shopping bag');
      }
      setCart(data as CartSummary);
      if (data?.pricing?.couponCode) {
        setCouponInput(data.pricing.couponCode);
      }
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load your shopping bag');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCart();
  }, [loadCart]);

  useEffect(() => {
    const handler = () => {
      if (skipSelfEventRef.current) {
        skipSelfEventRef.current = false;
        return;
      }
      void loadCart(pincodeInfo?.pincode);
    };
    window.addEventListener('alnoor:cart-updated', handler);
    return () => window.removeEventListener('alnoor:cart-updated', handler);
  }, [loadCart, pincodeInfo?.pincode]);

  const mutateCart = async (payload: Record<string, unknown>, variantId?: number) => {
    if (variantId) setBusyId(variantId);
    setError('');
    try {
      const res = await fetch('/api/cart', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...payload,
          ...(pincodeInfo?.pincode ? { pincode: pincodeInfo.pincode, shippingState: pincodeInfo.state } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not update bag');
      }
      setCart(data as CartSummary);
      skipSelfEventRef.current = true;
      emitCartUpdated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update bag');
    } finally {
      setBusyId(null);
    }
  };

  const handleApplyCoupon = async (codeOverride?: string) => {
    const code = (codeOverride ?? couponInput).trim().toUpperCase();
    if (!code) {
      setCouponMessage('Please enter a coupon code.');
      return;
    }
    setCouponBusy(true);
    setCouponMessage('');
    setError('');
    try {
      const res = await fetch('/api/cart', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'apply_coupon',
          couponCode: code,
          ...(pincodeInfo?.pincode ? { pincode: pincodeInfo.pincode, shippingState: pincodeInfo.state } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Invalid coupon code');
      }
      setCart(data as CartSummary);
      setCouponInput(code);
      setCouponMessage(`Coupon ${code} applied!`);
      skipSelfEventRef.current = true;
      emitCartUpdated();
    } catch (err) {
      setCouponMessage(err instanceof Error ? err.message : 'Invalid coupon code');
    } finally {
      setCouponBusy(false);
    }
  };

  const handleRemoveCoupon = async () => {
    setCouponBusy(true);
    setCouponMessage('');
    try {
      const res = await fetch('/api/cart', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'remove_coupon',
          ...(pincodeInfo?.pincode ? { pincode: pincodeInfo.pincode, shippingState: pincodeInfo.state } : {}),
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setCart(data as CartSummary);
        setCouponInput('');
        setCouponMessage('Coupon removed.');
        skipSelfEventRef.current = true;
        emitCartUpdated();
      }
    } finally {
      setCouponBusy(false);
    }
  };

  const handleCheckPincode = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = pincode.trim();
    if (!/^[1-9]\d{5}$/.test(cleaned)) {
      setPincodeError('Enter a valid 6-digit Indian pincode.');
      setPincodeInfo(null);
      return;
    }
    setPincodeBusy(true);
    setPincodeError('');
    try {
      const res = await fetch(`/api/pincode?pincode=${encodeURIComponent(cleaned)}`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not check pincode');
      }
      setPincodeInfo(data as PincodeCheckResult);
      await loadCart(cleaned);
    } catch (err) {
      setPincodeError(err instanceof Error ? err.message : 'Could not check pincode');
      setPincodeInfo(null);
    } finally {
      setPincodeBusy(false);
    }
  };

  const pricing = cart?.pricing;
  const threshold = pricing?.freeShippingThreshold ?? 1499;
  const afterCoupon = pricing?.afterCoupon ?? 0;
  const progressPct = Math.min(100, Math.round((afterCoupon / Math.max(1, threshold)) * 100));

  return (
    <div className="container" style={{ paddingBlock: '48px 80px' }}>
      <div style={{ marginBottom: '28px', borderBottom: '1px solid var(--color-border-cream)', paddingBottom: '20px' }}>
        <p className="eyebrow">Shopping Bag</p>
        <h1 className="section-title" style={{ marginTop: '6px' }}>
          Your ALNOOR Bag
        </h1>
        <p style={{ color: 'var(--color-muted)', marginTop: '6px', fontSize: '15px' }}>
          Designed in the Pakistani style · Made in India · GST-inclusive pricing
        </p>
      </div>

      {error && (
        <div className="alert alert-danger" style={{ marginBottom: '20px' }} role="alert">
          {error}
        </div>
      )}

      {loading ? (
        <div className="surface-card" style={{ padding: '48px', textAlign: 'center' }}>
          <p style={{ color: 'var(--color-muted)' }}>Loading your shopping bag...</p>
        </div>
      ) : !cart || cart.items.length === 0 ? (
        <div className="surface-card" style={{ padding: '56px 24px', textAlign: 'center', display: 'grid', gap: '16px', justifyItems: 'center' }}>
          <h2 className="font-display" style={{ fontSize: '32px', color: 'var(--color-maroon)' }}>
            Your shopping bag is currently empty
          </h2>
          <p style={{ color: 'var(--color-muted)', maxWidth: '460px' }}>
            Explore our winter khaddar suits, festive chiffons, Swiss lawn sets, and woven jamawar shawls crafted in India.
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', justifyContent: 'center', marginTop: '8px' }}>
            <Link href="/collections/all" className="btn btn-primary">
              Shop All Collections
            </Link>
            <Link href="/collections/winter" className="btn btn-secondary">
              Explore Winter Edit
            </Link>
          </div>
        </div>
      ) : (
        <div className="cart-layout">
          {/* Left column: Free Shipping Progress + Items */}
          <div style={{ display: 'grid', gap: '20px' }}>
            <div className="surface-card" style={{ padding: '18px 20px', display: 'grid', gap: '10px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '14px', fontWeight: 600 }}>
                {pricing && pricing.freeShippingGap > 0 ? (
                  <span>
                    Add <strong style={{ color: 'var(--color-maroon)' }}>{formatInr(pricing.freeShippingGap)}</strong> more for <strong>Free Pan-India Shipping</strong> (orders {formatInr(threshold)}+)
                  </span>
                ) : (
                  <span style={{ color: 'var(--color-success)' }}>
                    You qualify for Free Pan-India Shipping from Kolkata!
                  </span>
                )}
                <span style={{ color: 'var(--color-muted)', fontSize: '12px' }}>{progressPct}%</span>
              </div>
              <div className="shipping-progress-track">
                <div className="shipping-progress-fill" style={{ width: `${progressPct}%` }} />
              </div>
            </div>

            <div className="surface-card" style={{ padding: '8px 24px' }}>
              {cart.items.map((item) => {
                const lineTotal = item.price * item.quantity;
                const lineMrp = item.mrp * item.quantity;
                const isBusy = busyId === item.variant_id;
                return (
                  <div key={item.variant_id} className="cart-item-row">
                    <Link
                      href={`/products/${item.slug}`}
                      style={{
                        display: 'block',
                        backgroundColor: item.swatch_hex || 'var(--swatch-khaddar)',
                      }}
                    >
                      <img
                        src={item.image_url || '/images/hero-winter.webp'}
                        alt={item.title}
                        className="cart-item-thumb"
                      />
                    </Link>

                    <div style={{ display: 'grid', gap: '6px' }}>
                      <span className="product-card-kicker">{item.category}</span>
                      <Link
                        href={`/products/${item.slug}`}
                        className="font-display"
                        style={{ fontSize: '22px', fontWeight: 600, lineHeight: 1.2 }}
                      >
                        {item.title}
                      </Link>
                      <div style={{ fontSize: '13px', color: 'var(--color-muted)', display: 'flex', flexWrap: 'wrap', gap: '12px' }}>
                        <span>Size: <strong style={{ color: 'var(--color-ink)' }}>{item.size}</strong></span>
                        <span>Fabric: {item.fabric}</span>
                        <span>SKU: {item.sku}</span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginTop: '6px' }}>
                        <div className="qty-stepper" aria-label={`Quantity for ${item.title}`}>
                          <button
                            type="button"
                            disabled={isBusy}
                            aria-label="Decrease quantity"
                            onClick={() =>
                              void mutateCart(
                                {
                                  action: item.quantity <= 1 ? 'remove' : 'update',
                                  variantId: item.variant_id,
                                  ...(item.quantity > 1 ? { quantity: item.quantity - 1 } : {}),
                                },
                                item.variant_id
                              )
                            }
                          >
                            −
                          </button>
                          <span>{item.quantity}</span>
                          <button
                            type="button"
                            disabled={isBusy || item.quantity >= item.stock}
                            aria-label="Increase quantity"
                            onClick={() =>
                              void mutateCart(
                                {
                                  action: 'update',
                                  variantId: item.variant_id,
                                  quantity: item.quantity + 1,
                                },
                                item.variant_id
                              )
                            }
                          >
                            +
                          </button>
                        </div>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void mutateCart(
                              { action: 'remove', variantId: item.variant_id },
                              item.variant_id
                            )
                          }
                          style={{
                            background: 'transparent',
                            border: 'none',
                            color: 'var(--color-danger)',
                            fontSize: '13px',
                            fontWeight: 600,
                            textDecoration: 'underline',
                            padding: '4px 0',
                          }}
                        >
                          Remove
                        </button>

                        {item.stock <= 3 && (
                          <span className="badge badge-warning">Only {item.stock} left</span>
                        )}
                      </div>
                    </div>

                    <div style={{ textAlign: 'right', display: 'grid', gap: '4px' }}>
                      <strong style={{ fontSize: '16px' }}>{formatInr(lineTotal)}</strong>
                      {lineMrp > lineTotal && (
                        <span className="price-mrp">{formatInr(lineMrp)}</span>
                      )}
                      <span style={{ fontSize: '11px', color: 'var(--color-muted)' }}>
                        Incl. {item.gst_rate}% GST
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
              <Link href="/collections/all" className="btn btn-ghost">
                ← Continue Shopping
              </Link>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => void mutateCart({ action: 'clear' })}
              >
                Clear Bag
              </button>
            </div>
          </div>

          {/* Right column: Coupon, Pincode, Summary */}
          <aside style={{ display: 'grid', gap: '20px' }}>
            {/* Coupon Box */}
            <div className="surface-card" style={{ display: 'grid', gap: '12px' }}>
              <h2 className="font-display" style={{ fontSize: '24px', color: 'var(--color-maroon)' }}>
                Apply Coupon
              </h2>
              <div style={{ display: 'flex', gap: '8px' }}>
                <input
                  type="text"
                  className="form-input"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                  placeholder="Enter code (e.g. WELCOME10)"
                  aria-label="Coupon code"
                />
                {pricing?.couponApplied ? (
                  <button
                    type="button"
                    className="btn btn-ghost"
                    disabled={couponBusy}
                    onClick={() => void handleRemoveCoupon()}
                  >
                    Remove
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={couponBusy}
                    onClick={() => void handleApplyCoupon()}
                  >
                    {couponBusy ? 'Applying...' : 'Apply'}
                  </button>
                )}
              </div>

              {couponMessage && (
                <p
                  style={{
                    fontSize: '13px',
                    color: pricing?.couponApplied ? 'var(--color-success)' : 'var(--color-danger)',
                    fontWeight: 500,
                  }}
                >
                  {couponMessage}
                </p>
              )}

              {pricing?.couponError && (
                <p className="form-error">{pricing.couponError}</p>
              )}

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', paddingTop: '4px' }}>
                {['WELCOME10', 'WINTER200', 'FREESHIP'].map((code) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => void handleApplyCoupon(code)}
                    className="badge badge-gold"
                    style={{ cursor: 'pointer' }}
                  >
                    {code}
                  </button>
                ))}
              </div>
              <p className="form-help">
                WELCOME10 (10% off ₹1,299+), WINTER200 (₹200 off ₹1,999+), FREESHIP (Free delivery ₹799+)
              </p>
            </div>

            {/* Pincode Checker */}
            <div className="surface-card" style={{ display: 'grid', gap: '12px' }}>
              <h2 className="font-display" style={{ fontSize: '24px', color: 'var(--color-maroon)' }}>
                Check Delivery &amp; COD
              </h2>
              <form onSubmit={handleCheckPincode} className="pincode-row">
                <input
                  type="text"
                  maxLength={6}
                  inputMode="numeric"
                  className="form-input"
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value.replace(/\D/g, ''))}
                  placeholder="Enter 6-digit pincode (e.g. 400001)"
                  aria-label="Delivery pincode"
                />
                <button type="submit" className="btn btn-ghost" disabled={pincodeBusy}>
                  {pincodeBusy ? '...' : 'Check'}
                </button>
              </form>
              {pincodeError && <p className="form-error">{pincodeError}</p>}
              {pincodeInfo && (
                <div className={pincodeInfo.serviceable ? 'alert alert-info' : 'alert alert-danger'}>
                  {pincodeInfo.serviceable ? (
                    <div style={{ display: 'grid', gap: '4px', fontSize: '13px' }}>
                      <strong>
                        {pincodeInfo.city}, {pincodeInfo.state} ({pincodeInfo.zone})
                      </strong>
                      <span>
                        Estimated delivery: {pincodeInfo.etaMin}–{pincodeInfo.etaMax} business days via {pincodeInfo.preferredCourier}
                      </span>
                      <span>
                        COD: {pincodeInfo.codAvailable ? 'Available (up to ₹5,000)' : 'Prepaid only for this pincode'}
                      </span>
                      {pincodeInfo.extraShippingFee > 0 && (
                        <span>Remote zone surcharge: {formatInr(pincodeInfo.extraShippingFee)}</span>
                      )}
                    </div>
                  ) : (
                    <span>Delivery is currently unavailable for pincode {pincodeInfo.pincode}.</span>
                  )}
                </div>
              )}
            </div>

            {/* Order Summary */}
            {pricing && (
              <div className="surface-card" style={{ display: 'grid', gap: '12px' }}>
                <h2 className="font-display" style={{ fontSize: '26px', color: 'var(--color-maroon)' }}>
                  Order Summary
                </h2>
                <div style={{ display: 'grid', gap: '8px', fontSize: '14px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>Items ({cart.itemCount})</span>
                    <span>{formatInr(pricing.subtotal)}</span>
                  </div>
                  {pricing.totalSavings > 0 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--color-success)' }}>
                      <span>MRP Savings</span>
                      <span>−{formatInr(pricing.totalSavings)}</span>
                    </div>
                  )}
                  {pricing.couponDiscount > 0 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--color-success)' }}>
                      <span>Coupon ({pricing.couponCode})</span>
                      <span>−{formatInr(pricing.couponDiscount)}</span>
                    </div>
                  )}
                  {pricing.prepaidDiscount > 0 && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--color-success)' }}>
                      <span>5% Prepaid Discount (UPI/Card)</span>
                      <span>−{formatInr(pricing.prepaidDiscount)}</span>
                    </div>
                  )}
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span>Shipping</span>
                    <span>{pricing.shippingFee === 0 ? 'FREE' : formatInr(pricing.shippingFee)}</span>
                  </div>
                </div>

                <div
                  style={{
                    borderTop: '1px solid var(--color-border-cream)',
                    paddingTop: '12px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'baseline',
                  }}
                >
                  <strong style={{ fontSize: '16px' }}>Estimated Total (Prepaid)</strong>
                  <strong style={{ fontSize: '22px', color: 'var(--color-maroon)' }}>
                    {formatInr(pricing.total)}
                  </strong>
                </div>
                <p className="form-help">
                  Includes {formatInr(pricing.taxAmount)} GST. Choose UPI/Card/Netbanking at checkout for 5% instant prepaid discount, or Cash on Delivery up to ₹{pricing.codMaxAmount.toLocaleString('en-IN')}.
                </p>

                <Link href="/checkout" className="btn btn-primary btn-block">
                  Proceed to Checkout
                </Link>
              </div>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
