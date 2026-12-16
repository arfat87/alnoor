'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { AccessDeniedCard } from '@/components/admin/AdminShell';
import { formatInr } from '@/components/admin/admin-utils';
import type { CouponRow, CouponType } from '@/types/domain';

export default function AdminDiscountsPage() {
  const [coupons, setCoupons] = useState<CouponRow[]>([]);
  const [prepaidEnabled, setPrepaidEnabled] = useState(true);
  const [prepaidPct, setPrepaidPct] = useState('5');
  const [freeShippingThreshold, setFreeShippingThreshold] = useState('1499');
  const [standardShippingFee, setStandardShippingFee] = useState('99');

  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [savingOffers, setSavingOffers] = useState(false);
  const [savingCoupon, setSavingCoupon] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Coupon form
  const [editingId, setEditingId] = useState<number | null>(null);
  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [type, setType] = useState<CouponType>('percentage');
  const [value, setValue] = useState(10);
  const [maxDiscount, setMaxDiscount] = useState<string>('');
  const [minOrder, setMinOrder] = useState(999);
  const [usageLimit, setUsageLimit] = useState<string>('');
  const [expiresAt, setExpiresAt] = useState('');
  const [isActive, setIsActive] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/discounts', { cache: 'no-store' });
      if (res.status === 403) {
        setForbidden(true);
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to load discounts');
        return;
      }
      setCoupons(data.coupons || []);
      if (data.offers) {
        setPrepaidEnabled(data.offers.prepaid_discount_enabled === 'true');
        setPrepaidPct(String(data.offers.prepaid_discount_pct ?? '5'));
        setFreeShippingThreshold(String(data.offers.free_shipping_threshold ?? '1499'));
        setStandardShippingFee(String(data.offers.standard_shipping_fee ?? '99'));
      }
    } catch {
      setError('Network error loading discounts');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSaveOffers = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingOffers(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/discounts', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prepaid_discount_enabled: prepaidEnabled,
          prepaid_discount_pct: Number(prepaidPct),
          free_shipping_threshold: Number(freeShippingThreshold),
          standard_shipping_fee: Number(standardShippingFee),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to update automatic offers');
        return;
      }
      setFeedback('Automatic Prepaid Discount & Free Shipping rules updated.');
    } catch {
      setError('Network error saving automatic offers');
    } finally {
      setSavingOffers(false);
    }
  };

  const resetCouponForm = () => {
    setEditingId(null);
    setCode('');
    setTitle('');
    setType('percentage');
    setValue(10);
    setMaxDiscount('');
    setMinOrder(999);
    setUsageLimit('');
    setExpiresAt('');
    setIsActive(true);
  };

  const handleSaveCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCoupon(true);
    setError(null);
    setFeedback(null);
    try {
      const payload = {
        code: code.trim().toUpperCase(),
        title: title.trim(),
        type,
        value: type === 'free_shipping' ? 0 : Number(value),
        maxDiscount: maxDiscount.trim() ? Number(maxDiscount) : null,
        minOrder: Number(minOrder),
        usageLimit: usageLimit.trim() ? Number(usageLimit) : null,
        expiresAt: expiresAt.trim() ? expiresAt.trim() : null,
        isActive,
      };
      const url = editingId ? `/api/admin/discounts/${editingId}` : '/api/admin/discounts';
      const res = await fetch(url, {
        method: editingId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to save coupon');
        return;
      }
      setFeedback(`Coupon ${data.coupon.code} saved.`);
      resetCouponForm();
      await loadData();
    } catch {
      setError('Network error saving coupon');
    } finally {
      setSavingCoupon(false);
    }
  };

  const handleToggleCoupon = async (c: CouponRow) => {
    const res = await fetch(`/api/admin/discounts/${c.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive: c.is_active !== 1 }),
    });
    if (res.ok) {
      setFeedback(`Coupon ${c.code} ${c.is_active === 1 ? 'disabled' : 'enabled'}.`);
      await loadData();
    }
  };

  const handleDeleteCoupon = async (c: CouponRow) => {
    const res = await fetch(`/api/admin/discounts/${c.id}`, { method: 'DELETE' });
    if (res.ok) {
      setFeedback(`Coupon ${c.code} deleted.`);
      if (editingId === c.id) resetCouponForm();
      await loadData();
    }
  };

  if (forbidden) return <AccessDeniedCard />;

  return (
    <>
      <div className="admin-page-header">
        <div>
          <div className="eyebrow">Module 7 · Promotions</div>
          <h1 className="admin-page-title">Discounts &amp; Automatic Offers</h1>
        </div>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}
      {feedback && <div className="alert alert-success">{feedback}</div>}

      {/* Automatic Offers */}
      <form onSubmit={handleSaveOffers} className="surface-card" style={{ display: 'grid', gap: 14 }}>
        <h2 className="font-display" style={{ fontSize: 24, color: 'var(--color-maroon)' }}>
          Automatic Prepaid &amp; Free Shipping Rules
        </h2>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
            gap: 14,
            alignItems: 'end',
          }}
        >
          <div className="form-group">
            <label className="form-label">Prepaid Discount Status</label>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 44 }}>
              <input
                type="checkbox"
                checked={prepaidEnabled}
                onChange={(e) => setPrepaidEnabled(e.target.checked)}
              />
              Enable UPI/Card/NetBanking Discount
            </label>
          </div>
          <div className="form-group">
            <label className="form-label">Prepaid Discount (%)</label>
            <input
              type="number"
              min={0}
              max={50}
              className="form-input"
              value={prepaidPct}
              onChange={(e) => setPrepaidPct(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label className="form-label">Free Shipping Threshold (₹)</label>
            <input
              type="number"
              min={0}
              className="form-input"
              value={freeShippingThreshold}
              onChange={(e) => setFreeShippingThreshold(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label className="form-label">Standard Shipping Fee (₹)</label>
            <input
              type="number"
              min={0}
              className="form-input"
              value={standardShippingFee}
              onChange={(e) => setStandardShippingFee(e.target.value)}
            />
          </div>
        </div>
        <div>
          <button type="submit" className="btn btn-primary btn-sm" disabled={savingOffers}>
            {savingOffers ? 'Saving...' : 'Save Automatic Rules'}
          </button>
        </div>
      </form>

      {/* Coupons CRUD */}
      <div className="admin-grid-2">
        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Code &amp; Title</th>
                <th>Discount</th>
                <th>Min Order / Usage</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center', padding: 24 }}>
                    Loading coupons...
                  </td>
                </tr>
              ) : (
                coupons.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <div style={{ fontWeight: 700, fontFamily: 'monospace', color: 'var(--color-maroon)' }}>
                        {c.code}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--color-muted)' }}>{c.title}</div>
                    </td>
                    <td>
                      {c.type === 'percentage'
                        ? `${c.value}%${c.max_discount ? ` (cap ${formatInr(c.max_discount)})` : ''}`
                        : c.type === 'fixed'
                        ? formatInr(c.value)
                        : 'Free Shipping'}
                    </td>
                    <td style={{ fontSize: 12 }}>
                      <div>Min: {formatInr(c.min_order)}</div>
                      <div>
                        Used: {c.used_count}
                        {c.usage_limit ? ` / ${c.usage_limit}` : ''}
                      </div>
                    </td>
                    <td>
                      <span className={c.is_active ? 'badge badge-success' : 'badge badge-neutral'}>
                        {c.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => {
                            setEditingId(c.id);
                            setCode(c.code);
                            setTitle(c.title);
                            setType(c.type);
                            setValue(c.value);
                            setMaxDiscount(c.max_discount ? String(c.max_discount) : '');
                            setMinOrder(c.min_order);
                            setUsageLimit(c.usage_limit ? String(c.usage_limit) : '');
                            setExpiresAt(c.expires_at ?? '');
                            setIsActive(c.is_active === 1);
                          }}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => void handleToggleCoupon(c)}
                        >
                          {c.is_active ? 'Pause' : 'Enable'}
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          style={{ color: 'var(--color-danger)' }}
                          onClick={() => void handleDeleteCoupon(c)}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <form onSubmit={handleSaveCoupon} className="surface-card" style={{ display: 'grid', gap: 12 }}>
          <h2 className="font-display" style={{ fontSize: 24, color: 'var(--color-maroon)' }}>
            {editingId ? 'Edit Coupon' : 'Create Coupon'}
          </h2>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div className="form-group">
              <label className="form-label">Coupon Code *</label>
              <input
                className="form-input"
                required
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="EID15"
              />
            </div>
            <div className="form-group">
              <label className="form-label">Type *</label>
              <select
                className="form-select"
                value={type}
                onChange={(e) => setType(e.target.value as CouponType)}
              >
                <option value="percentage">Percentage (%)</option>
                <option value="fixed">Fixed Amount (₹)</option>
                <option value="free_shipping">Free Shipping</option>
              </select>
            </div>
          </div>
          <div className="form-group">
            <label className="form-label">Display Title *</label>
            <input
              className="form-input"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="15% Off Festive Formals"
            />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div className="form-group">
              <label className="form-label">Value ({type === 'percentage' ? '%' : '₹'})</label>
              <input
                type="number"
                min={0}
                disabled={type === 'free_shipping'}
                className="form-input"
                value={value}
                onChange={(e) => setValue(Number(e.target.value))}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Max Discount Cap (₹, optional)</label>
              <input
                type="number"
                min={0}
                className="form-input"
                value={maxDiscount}
                onChange={(e) => setMaxDiscount(e.target.value)}
                placeholder="e.g. 500"
              />
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div className="form-group">
              <label className="form-label">Minimum Order (₹)</label>
              <input
                type="number"
                min={0}
                className="form-input"
                value={minOrder}
                onChange={(e) => setMinOrder(Number(e.target.value))}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Usage Limit (optional)</label>
              <input
                type="number"
                min={1}
                className="form-input"
                value={usageLimit}
                onChange={(e) => setUsageLimit(e.target.value)}
                placeholder="Unlimited"
              />
            </div>
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
            />
            Coupon Active
          </label>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="submit" className="btn btn-primary btn-sm" disabled={savingCoupon}>
              {savingCoupon ? 'Saving...' : editingId ? 'Update Coupon' : 'Create Coupon'}
            </button>
            {editingId && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={resetCouponForm}>
                Cancel
              </button>
            )}
          </div>
        </form>
      </div>
    </>
  );
}
