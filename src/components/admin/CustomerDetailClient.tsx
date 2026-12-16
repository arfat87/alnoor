'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { AccessDeniedCard } from '@/components/admin/AdminShell';
import { formatDateTime, formatInr, orderStatusBadgeClass } from '@/components/admin/admin-utils';
import type { AddressRow, CustomerRow, OrderRow, ReturnRow } from '@/types/domain';

interface CustomerBundle {
  customer: CustomerRow & { tagsList: string[] };
  addresses: AddressRow[];
  orders: OrderRow[];
  returns: Array<ReturnRow & { order_number: string }>;
}

export function CustomerDetailClient({ customerId }: { customerId: string }) {
  const [data, setData] = useState<CustomerBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [notes, setNotes] = useState('');
  const [tags, setTags] = useState<string[]>([]);

  const loadCustomer = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/customers/${customerId}`, { cache: 'no-store' });
      if (res.status === 403) {
        setForbidden(true);
        return;
      }
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Customer not found');
        return;
      }
      setData(json);
      setName(json.customer.name || '');
      setEmail(json.customer.email || '');
      setNotes(json.customer.notes || '');
      setTags(json.customer.tagsList || []);
    } catch {
      setError('Network error loading customer');
    } finally {
      setLoading(false);
    }
  }, [customerId]);

  useEffect(() => {
    void loadCustomer();
  }, [loadCustomer]);

  const toggleTag = (tagName: string) => {
    setTags((prev) =>
      prev.includes(tagName) ? prev.filter((t) => t !== tagName) : [...prev, tagName]
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/customers/${customerId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          notes: notes.trim(),
          tags,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Failed to update customer');
        return;
      }
      setFeedback('Customer profile & risk/VIP tags saved.');
      await loadCustomer();
    } catch {
      setError('Network error saving customer');
    } finally {
      setSaving(false);
    }
  };

  if (forbidden) return <AccessDeniedCard />;
  if (loading) return <div className="surface-card">Loading customer profile...</div>;
  if (!data) {
    return (
      <div className="surface-card" style={{ display: 'grid', gap: 12 }}>
        <div className="alert alert-danger">{error || 'Customer not found'}</div>
        <Link href="/admin/customers" className="btn btn-ghost btn-sm" style={{ width: 'fit-content' }}>
          ← Back to Customers
        </Link>
      </div>
    );
  }

  return (
    <>
      <div className="admin-page-header">
        <div>
          <div className="eyebrow">Module 6 · Customer Profile</div>
          <h1 className="admin-page-title">{data.customer.name || data.customer.phone}</h1>
          <div style={{ fontSize: 13, color: 'var(--color-muted)', marginTop: 4 }}>
            +91 {data.customer.phone} · Joined {formatDateTime(data.customer.created_at)}
          </div>
        </div>
        <Link href="/admin/customers" className="btn btn-ghost btn-sm">
          ← All Customers
        </Link>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}
      {feedback && <div className="alert alert-success">{feedback}</div>}

      <div className="admin-grid-2">
        <form onSubmit={handleSave} className="surface-card" style={{ display: 'grid', gap: 14 }}>
          <h2 className="font-display" style={{ fontSize: 24, color: 'var(--color-maroon)' }}>
            Edit Profile &amp; Tags
          </h2>
          <div className="form-group">
            <label className="form-label">Full Name</label>
            <input
              className="form-input"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label className="form-label">Email</label>
            <input
              type="email"
              className="form-input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label className="form-label">Customer Tags</label>
            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', paddingTop: 4 }}>
              {['VIP', 'COD-risk', 'Wholesale', 'Repeat Buyer'].map((t) => (
                <label key={t} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 14 }}>
                  <input
                    type="checkbox"
                    checked={tags.includes(t)}
                    onChange={() => toggleTag(t)}
                  />
                  <span>{t}</span>
                </label>
              ))}
            </div>
          </div>
          <div className="form-group">
            <label className="form-label">Support &amp; Atelier Notes</label>
            <textarea
              className="form-textarea"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
          <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
            {saving ? 'Saving...' : 'Save Customer Profile'}
          </button>
        </form>

        <div className="surface-card" style={{ display: 'grid', gap: 14 }}>
          <h2 className="font-display" style={{ fontSize: 24, color: 'var(--color-maroon)' }}>
            Saved Addresses ({data.addresses.length})
          </h2>
          {data.addresses.length === 0 ? (
            <p style={{ color: 'var(--color-muted)', fontSize: 14 }}>No saved addresses.</p>
          ) : (
            <div style={{ display: 'grid', gap: 10 }}>
              {data.addresses.map((addr) => (
                <div
                  key={addr.id}
                  style={{ padding: 12, border: '1px solid var(--color-border-cream)', fontSize: 13 }}
                >
                  <div style={{ fontWeight: 600 }}>
                    {addr.name} {addr.is_default === 1 && <span className="badge badge-gold">Default</span>}
                  </div>
                  <div>
                    {addr.line1}
                    {addr.line2 ? `, ${addr.line2}` : ''}
                  </div>
                  <div>
                    {addr.city}, {addr.state} — {addr.pincode}
                  </div>
                  <div style={{ color: 'var(--color-muted)' }}>+91 {addr.phone}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="surface-card" style={{ display: 'grid', gap: 12 }}>
        <h3 className="font-display" style={{ fontSize: 22, color: 'var(--color-maroon)' }}>
          Order History ({data.orders.length})
        </h3>
        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Order #</th>
                <th>Date</th>
                <th>Payment</th>
                <th>Status</th>
                <th>Total</th>
              </tr>
            </thead>
            <tbody>
              {data.orders.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center', padding: 20, color: 'var(--color-muted)' }}>
                    No orders found.
                  </td>
                </tr>
              ) : (
                data.orders.map((o) => (
                  <tr key={o.id}>
                    <td>
                      <Link
                        href={`/admin/orders/${o.id}`}
                        style={{ color: 'var(--color-maroon)', textDecoration: 'underline', fontWeight: 600 }}
                      >
                        {o.order_number}
                      </Link>
                    </td>
                    <td style={{ fontSize: 12 }}>{formatDateTime(o.created_at)}</td>
                    <td>
                      {o.payment_method} ({o.payment_status})
                    </td>
                    <td>
                      <span className={orderStatusBadgeClass(o.status)}>{o.status}</span>
                    </td>
                    <td style={{ fontWeight: 600 }}>{formatInr(o.total)}</td>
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
