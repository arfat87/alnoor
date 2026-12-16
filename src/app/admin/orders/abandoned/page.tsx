'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { AccessDeniedCard } from '@/components/admin/AdminShell';
import { formatDateTime, formatInr } from '@/components/admin/admin-utils';

interface AbandonedRow {
  id: number;
  cart_token: string;
  customer_name: string;
  phone: string;
  email: string;
  subtotal: number;
  status: string;
  last_reminded_at: string | null;
  updated_at: string;
  items: Array<{ title?: string; size?: string; quantity?: number; price?: number }>;
  whatsappRemindUrl: string | null;
}

export default function AdminAbandonedOrdersPage() {
  const [status, setStatus] = useState('all');
  const [rows, setRows] = useState<AbandonedRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = status !== 'all' ? `?status=${encodeURIComponent(status)}` : '';
      const res = await fetch(`/api/admin/orders/abandoned${qs}`, { cache: 'no-store' });
      if (res.status === 403) {
        setForbidden(true);
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to load abandoned checkouts');
        return;
      }
      setRows(data.abandonedCheckouts || []);
    } catch {
      setError('Network error loading abandoned checkouts');
    } finally {
      setLoading(false);
    }
  }, [status]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleRemind = async (id: number) => {
    setBusyId(id);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/orders/abandoned/${id}/remind`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to log reminder');
        return;
      }
      setFeedback(
        `Reminder logged (stage: ${data.abandoned.status}). WhatsApp recovery link ready.`
      );
      if (data.whatsappUrl && typeof window !== 'undefined') {
        window.open(data.whatsappUrl, '_blank', 'noopener,noreferrer');
      }
      await loadData();
    } catch {
      setError('Network error sending recovery reminder');
    } finally {
      setBusyId(null);
    }
  };

  if (forbidden) return <AccessDeniedCard />;

  return (
    <>
      <div className="admin-page-header">
        <div>
          <div className="eyebrow">Module 2 · Recovery</div>
          <h1 className="admin-page-title">Abandoned Checkouts</h1>
        </div>
        <Link href="/admin/orders" className="btn btn-ghost btn-sm">
          ← All Orders
        </Link>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}
      {feedback && <div className="alert alert-success">{feedback}</div>}

      <div className="admin-tabs">
        {['all', 'open', 'reminded_1h', 'reminded_24h', 'recovered'].map((tab) => (
          <button
            key={tab}
            type="button"
            className={`admin-tab ${status === tab ? 'active' : ''}`}
            onClick={() => setStatus(tab)}
          >
            {tab === 'all' ? 'All' : tab}
          </button>
        ))}
      </div>

      <div className="data-table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Customer</th>
              <th>Items Snapshot</th>
              <th>Subtotal</th>
              <th>Status</th>
              <th>Last Activity</th>
              <th>Recovery Action</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={6} style={{ textAlign: 'center', padding: 28 }}>
                  Loading abandoned checkouts...
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={6} style={{ textAlign: 'center', padding: 28, color: 'var(--color-muted)' }}>
                  No abandoned checkouts in this status.
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.id}>
                  <td>
                    <div style={{ fontWeight: 600 }}>{row.customer_name || 'Guest Shopper'}</div>
                    <div style={{ fontSize: 12, color: 'var(--color-muted)' }}>
                      {row.phone ? `+91 ${row.phone}` : 'No phone'}
                      {row.email ? ` · ${row.email}` : ''}
                    </div>
                  </td>
                  <td>
                    {row.items.length === 0 ? (
                      <span style={{ color: 'var(--color-muted)', fontSize: 12 }}>Empty snapshot</span>
                    ) : (
                      row.items.map((item, idx) => (
                        <div key={idx} style={{ fontSize: 12 }}>
                          {item.title || 'Item'} ({item.size || '—'}) × {item.quantity || 1}
                        </div>
                      ))
                    )}
                  </td>
                  <td style={{ fontWeight: 700 }}>{formatInr(row.subtotal)}</td>
                  <td>
                    <span
                      className={
                        row.status === 'recovered'
                          ? 'badge badge-success'
                          : row.status === 'open'
                          ? 'badge badge-warning'
                          : 'badge badge-gold'
                      }
                    >
                      {row.status}
                    </span>
                    {row.last_reminded_at && (
                      <div style={{ fontSize: 11, color: 'var(--color-muted)', marginTop: 4 }}>
                        Reminded: {formatDateTime(row.last_reminded_at)}
                      </div>
                    )}
                  </td>
                  <td style={{ fontSize: 12 }}>{formatDateTime(row.updated_at)}</td>
                  <td>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {row.status !== 'recovered' && row.phone && (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          disabled={busyId === row.id}
                          onClick={() => void handleRemind(row.id)}
                        >
                          {busyId === row.id ? 'Logging...' : '1-Click WhatsApp Recover'}
                        </button>
                      )}
                      {row.whatsappRemindUrl && (
                        <a
                          href={row.whatsappRemindUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn-ghost btn-sm"
                        >
                          Preview WA
                        </a>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
