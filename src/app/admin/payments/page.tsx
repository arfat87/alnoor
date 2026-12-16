'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { AccessDeniedCard } from '@/components/admin/AdminShell';
import { formatDateTime, formatInr, paymentStatusBadgeClass } from '@/components/admin/admin-utils';

interface PaymentLedgerRow {
  id: number;
  order_id: number;
  order_number: string;
  customer_name: string;
  customer_phone: string;
  order_status: string;
  gateway: string;
  gateway_payment_id: string | null;
  method: string;
  amount: number;
  status: string;
  created_at: string;
}

export default function AdminPaymentsPage() {
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [razorpayMode, setRazorpayMode] = useState<'sandbox' | 'live'>('sandbox');
  const [summary, setSummary] = useState<{
    capturedTotal: number;
    codCollectedTotal: number;
    codPendingTotal: number;
    refundedTotal: number;
    failedTotal: number;
  } | null>(null);
  const [payments, setPayments] = useState<PaymentLedgerRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadPayments = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/payments', { cache: 'no-store' });
      if (res.status === 403) {
        setForbidden(true);
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to load payments');
        return;
      }
      setSettings(data.settings || {});
      setRazorpayMode(data.razorpayMode || 'sandbox');
      setSummary(data.summary || null);
      setPayments(data.payments || []);
    } catch {
      setError('Network error loading payments');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPayments();
  }, [loadPayments]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/payments', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to update payment settings');
        return;
      }
      setSettings(data.settings);
      setRazorpayMode(data.razorpayMode);
      setFeedback('Razorpay & COD rules saved successfully.');
    } catch {
      setError('Network error saving payment settings');
    } finally {
      setSaving(false);
    }
  };

  if (forbidden) return <AccessDeniedCard />;

  return (
    <>
      <div className="admin-page-header">
        <div>
          <div className="eyebrow">Module 9 · Finance</div>
          <h1 className="admin-page-title">Payments &amp; Settlements Ledger</h1>
        </div>
        <span className={razorpayMode === 'live' ? 'badge badge-success' : 'badge badge-gold'}>
          Razorpay Mode: {razorpayMode.toUpperCase()}
        </span>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}
      {feedback && <div className="alert alert-success">{feedback}</div>}

      {summary && (
        <div className="admin-kpi-grid">
          <div className="admin-kpi-card">
            <div className="admin-kpi-label">Razorpay Captured</div>
            <div className="admin-kpi-value">{formatInr(summary.capturedTotal)}</div>
          </div>
          <div className="admin-kpi-card">
            <div className="admin-kpi-label">COD Collected</div>
            <div className="admin-kpi-value">{formatInr(summary.codCollectedTotal)}</div>
          </div>
          <div className="admin-kpi-card">
            <div className="admin-kpi-label">COD Pending</div>
            <div className="admin-kpi-value">{formatInr(summary.codPendingTotal)}</div>
          </div>
          <div className="admin-kpi-card">
            <div className="admin-kpi-label">Refunded</div>
            <div className="admin-kpi-value">{formatInr(summary.refundedTotal)}</div>
          </div>
        </div>
      )}

      <form onSubmit={handleSave} className="surface-card" style={{ display: 'grid', gap: 14 }}>
        <h2 className="font-display" style={{ fontSize: 24, color: 'var(--color-maroon)' }}>
          Razorpay Credentials &amp; COD Guardrails
        </h2>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: 12,
          }}
        >
          <div className="form-group">
            <label className="form-label">Razorpay Key ID</label>
            <input
              className="form-input"
              value={settings.razorpay_key_id ?? ''}
              onChange={(e) => setSettings((s) => ({ ...s, razorpay_key_id: e.target.value }))}
              placeholder="rzp_live_... (blank = sandbox)"
            />
          </div>
          <div className="form-group">
            <label className="form-label">Razorpay Key Secret (masked)</label>
            <input
              type="password"
              className="form-input"
              value={settings.razorpay_key_secret ?? ''}
              onChange={(e) => setSettings((s) => ({ ...s, razorpay_key_secret: e.target.value }))}
              placeholder="Masked / Blank = preserve"
            />
          </div>
          <div className="form-group">
            <label className="form-label">Prepaid Discount %</label>
            <input
              type="number"
              min={0}
              max={50}
              className="form-input"
              value={settings.prepaid_discount_pct ?? '5'}
              onChange={(e) =>
                setSettings((s) => ({ ...s, prepaid_discount_pct: e.target.value }))
              }
            />
          </div>
          <div className="form-group">
            <label className="form-label">COD Max Amount Cap (₹)</label>
            <input
              type="number"
              min={0}
              className="form-input"
              value={settings.cod_max_amount ?? '5000'}
              onChange={(e) => setSettings((s) => ({ ...s, cod_max_amount: e.target.value }))}
            />
          </div>
          <div className="form-group">
            <label className="form-label">COD Fee (₹)</label>
            <input
              type="number"
              min={0}
              className="form-input"
              value={settings.cod_fee ?? '0'}
              onChange={(e) => setSettings((s) => ({ ...s, cod_fee: e.target.value }))}
            />
          </div>
          <div className="form-group">
            <label className="form-label">COD Enabled</label>
            <select
              className="form-select"
              value={settings.cod_enabled ?? 'true'}
              onChange={(e) => setSettings((s) => ({ ...s, cod_enabled: e.target.value }))}
            >
              <option value="true">Enabled</option>
              <option value="false">Disabled</option>
            </select>
          </div>
        </div>
        <div>
          <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
            {saving ? 'Saving...' : 'Save Payment Settings'}
          </button>
        </div>
      </form>

      <div className="surface-card" style={{ display: 'grid', gap: 12 }}>
        <h2 className="font-display" style={{ fontSize: 24, color: 'var(--color-maroon)' }}>
          Transactions &amp; Settlements Ledger
        </h2>
        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Order #</th>
                <th>Customer</th>
                <th>Gateway &amp; Method</th>
                <th>Status</th>
                <th>Amount</th>
                <th>Timestamp</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: 24 }}>
                    Loading payments...
                  </td>
                </tr>
              ) : payments.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: 24 }}>
                    No payment records yet.
                  </td>
                </tr>
              ) : (
                payments.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <Link
                        href={`/admin/orders/${p.order_id}`}
                        style={{ color: 'var(--color-maroon)', textDecoration: 'underline', fontWeight: 600 }}
                      >
                        {p.order_number}
                      </Link>
                    </td>
                    <td>
                      <div>{p.customer_name}</div>
                      <div style={{ fontSize: 12, color: 'var(--color-muted)' }}>
                        +91 {p.customer_phone}
                      </div>
                    </td>
                    <td>
                      <div>
                        {p.method} ({p.gateway})
                      </div>
                      {p.gateway_payment_id && (
                        <div style={{ fontSize: 11, fontFamily: 'monospace', color: 'var(--color-muted)' }}>
                          {p.gateway_payment_id}
                        </div>
                      )}
                    </td>
                    <td>
                      <span className={paymentStatusBadgeClass(p.status)}>{p.status}</span>
                    </td>
                    <td style={{ fontWeight: 700 }}>{formatInr(p.amount)}</td>
                    <td style={{ fontSize: 12 }}>{formatDateTime(p.created_at)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
