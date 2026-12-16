'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { AccessDeniedCard } from '@/components/admin/AdminShell';
import { useAdmin } from '@/components/admin/AdminContext';
import { formatDate, formatInr } from '@/components/admin/admin-utils';

interface AdminCustomerRow {
  id: number;
  name: string;
  phone: string;
  email: string | null;
  tagsList: string[];
  notes: string;
  orders_count: number;
  total_spent: number;
  last_order_at: string | null;
  created_at: string;
}

export default function AdminCustomersPage() {
  const { can } = useAdmin();
  const canExport = can('customers:export');

  const [customers, setCustomers] = useState<AdminCustomerRow[]>([]);
  const [q, setQ] = useState('');
  const [tag, setTag] = useState('all');
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadCustomers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set('q', q.trim());
      if (tag !== 'all') params.set('tag', tag);

      const res = await fetch(`/api/admin/customers?${params.toString()}`, { cache: 'no-store' });
      if (res.status === 403) {
        setForbidden(true);
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to load customers');
        return;
      }
      setCustomers(data.customers || []);
    } catch {
      setError('Network error loading customers');
    } finally {
      setLoading(false);
    }
  }, [q, tag]);

  useEffect(() => {
    void loadCustomers();
  }, [loadCustomers]);

  if (forbidden) return <AccessDeniedCard />;

  return (
    <>
      <div className="admin-page-header">
        <div>
          <div className="eyebrow">Module 6 · CRM</div>
          <h1 className="admin-page-title">Customers ({customers.length})</h1>
        </div>
        {canExport && (
          <a
            href="/api/admin/customers/export"
            download="alnoor-customers.csv"
            className="btn btn-secondary btn-sm"
          >
            Export Customers CSV
          </a>
        )}
      </div>

      {error && <div className="alert alert-danger">{error}</div>}

      <div className="admin-filters-bar">
        <input
          className="form-input"
          style={{ maxWidth: 280 }}
          placeholder="Search name, phone, email..."
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <select
          className="form-select"
          style={{ width: 180 }}
          value={tag}
          onChange={(e) => setTag(e.target.value)}
        >
          <option value="all">All Tags</option>
          <option value="VIP">VIP</option>
          <option value="COD-risk">COD-risk</option>
        </select>
      </div>

      <div className="data-table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Customer</th>
              <th>Tags</th>
              <th>Orders</th>
              <th>Total Spent</th>
              <th>Last Order</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={6} style={{ textAlign: 'center', padding: 28 }}>
                  Loading customers...
                </td>
              </tr>
            ) : customers.length === 0 ? (
              <tr>
                <td colSpan={6} style={{ textAlign: 'center', padding: 28, color: 'var(--color-muted)' }}>
                  No customers found.
                </td>
              </tr>
            ) : (
              customers.map((c) => (
                <tr key={c.id}>
                  <td>
                    <Link
                      href={`/admin/customers/${c.id}`}
                      style={{ fontWeight: 600, color: 'var(--color-maroon)', textDecoration: 'underline' }}
                    >
                      {c.name || 'Unnamed Customer'}
                    </Link>
                    <div style={{ fontSize: 12, color: 'var(--color-muted)' }}>
                      +91 {c.phone}
                      {c.email ? ` · ${c.email}` : ''}
                    </div>
                  </td>
                  <td>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {c.tagsList.length === 0 ? (
                        <span style={{ color: 'var(--color-muted)', fontSize: 12 }}>—</span>
                      ) : (
                        c.tagsList.map((t) => (
                          <span
                            key={t}
                            className={
                              t === 'VIP'
                                ? 'badge badge-gold'
                                : t === 'COD-risk'
                                ? 'badge badge-danger'
                                : 'badge badge-neutral'
                            }
                          >
                            {t}
                          </span>
                        ))
                      )}
                    </div>
                  </td>
                  <td>{c.orders_count}</td>
                  <td style={{ fontWeight: 600 }}>{formatInr(c.total_spent)}</td>
                  <td style={{ fontSize: 12 }}>{formatDate(c.last_order_at)}</td>
                  <td>
                    <Link href={`/admin/customers/${c.id}`} className="btn btn-ghost btn-sm">
                      Profile &amp; Tags
                    </Link>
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
