'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { AccessDeniedCard } from '@/components/admin/AdminShell';
import { useAdmin } from '@/components/admin/AdminContext';
import { formatDateTime, formatInr } from '@/components/admin/admin-utils';
import type { ReturnQcStatus, ReturnStatus } from '@/types/domain';

interface AdminReturnItem {
  id: number;
  order_id: number;
  order_number: string;
  customer_name: string;
  customer_phone: string;
  type: 'return_refund' | 'size_exchange';
  requested_size: string;
  reason: string;
  qc_status: ReturnQcStatus;
  status: ReturnStatus;
  refund_amount: number;
  admin_notes: string;
  order_total: number;
  stock_restocked: number;
  item_title: string | null;
  item_sku: string | null;
  item_size: string | null;
  item_line_total: number | null;
  created_at: string;
}

export default function AdminReturnsPage() {
  const { can } = useAdmin();
  const canManage = can('returns:manage');

  const [statusFilter, setStatusFilter] = useState('all');
  const [returnsList, setReturnsList] = useState<AdminReturnItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [drafts, setDrafts] = useState<
    Record<number, { qcStatus: ReturnQcStatus; refundAmount: number; adminNotes: string }>
  >({});

  const loadReturns = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = statusFilter !== 'all' ? `?status=${encodeURIComponent(statusFilter)}` : '';
      const res = await fetch(`/api/admin/returns${qs}`, { cache: 'no-store' });
      if (res.status === 403) {
        setForbidden(true);
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to load returns');
        return;
      }
      const list: AdminReturnItem[] = data.returns || [];
      setReturnsList(list);
      const nextDrafts: Record<
        number,
        { qcStatus: ReturnQcStatus; refundAmount: number; adminNotes: string }
      > = {};
      for (const r of list) {
        nextDrafts[r.id] = {
          qcStatus: r.qc_status,
          refundAmount: r.refund_amount || r.item_line_total || r.order_total,
          adminNotes: r.admin_notes || '',
        };
      }
      setDrafts(nextDrafts);
    } catch {
      setError('Network error loading returns');
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    void loadReturns();
  }, [loadReturns]);

  const updateReturn = async (id: number, targetStatus?: ReturnStatus) => {
    const draft = drafts[id];
    setBusyId(id);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/returns/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(targetStatus ? { status: targetStatus } : {}),
          qcStatus: draft?.qcStatus,
          refundAmount: Number(draft?.refundAmount ?? 0),
          adminNotes: draft?.adminNotes ?? '',
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to update return request');
        return;
      }
      setFeedback(
        `Return #${id} updated to "${data.returnRequest.status}"${
          data.restocked ? ' and stock restored idempotently.' : '.'
        }`
      );
      await loadReturns();
    } catch {
      setError('Network error updating return');
    } finally {
      setBusyId(null);
    }
  };

  if (forbidden) return <AccessDeniedCard />;

  return (
    <>
      <div className="admin-page-header">
        <div>
          <div className="eyebrow">Module 2 · Post-Purchase</div>
          <h1 className="admin-page-title">Returns &amp; Exchanges QC Queue</h1>
        </div>
        <Link href="/admin/orders" className="btn btn-ghost btn-sm">
          ← All Orders
        </Link>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}
      {feedback && <div className="alert alert-success">{feedback}</div>}

      <div className="admin-tabs">
        {['all', 'requested', 'approved', 'received', 'refunded', 'exchange_sent', 'rejected'].map(
          (tab) => (
            <button
              key={tab}
              type="button"
              className={`admin-tab ${statusFilter === tab ? 'active' : ''}`}
              onClick={() => setStatusFilter(tab)}
            >
              {tab}
            </button>
          )
        )}
      </div>

      <div style={{ display: 'grid', gap: 16 }}>
        {loading ? (
          <div className="surface-card">Loading returns queue...</div>
        ) : returnsList.length === 0 ? (
          <div className="surface-card" style={{ color: 'var(--color-muted)' }}>
            No return or exchange requests found.
          </div>
        ) : (
          returnsList.map((r) => {
            const draft = drafts[r.id] || {
              qcStatus: r.qc_status,
              refundAmount: r.refund_amount,
              adminNotes: r.admin_notes,
            };
            return (
              <div key={r.id} className="surface-card" style={{ display: 'grid', gap: 12 }}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    flexWrap: 'wrap',
                    gap: 12,
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: 16 }}>Return #{r.id}</strong>
                      <Link
                        href={`/admin/orders/${r.order_id}`}
                        style={{ color: 'var(--color-maroon)', textDecoration: 'underline', fontWeight: 600 }}
                      >
                        {r.order_number}
                      </Link>
                      <span className="badge badge-gold">
                        {r.type === 'size_exchange'
                          ? `Size Exchange → ${r.requested_size || 'Next Size'}`
                          : 'Return & Refund'}
                      </span>
                      <span
                        className={
                          r.status === 'refunded' || r.status === 'exchange_sent'
                            ? 'badge badge-success'
                            : r.status === 'rejected'
                            ? 'badge badge-danger'
                            : 'badge badge-warning'
                        }
                      >
                        {r.status}
                      </span>
                    </div>
                    <div style={{ fontSize: 13, color: 'var(--color-muted)', marginTop: 4 }}>
                      {r.customer_name} (+91 {r.customer_phone}) · Requested {formatDateTime(r.created_at)}
                    </div>
                    {r.item_title && (
                      <div style={{ fontSize: 13, marginTop: 4 }}>
                        Item: <strong>{r.item_title}</strong> ({r.item_size} · {r.item_sku})
                      </div>
                    )}
                    <div style={{ fontSize: 13, marginTop: 4 }}>
                      <strong>Reason:</strong> {r.reason}
                    </div>
                  </div>
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                    gap: 10,
                    paddingTop: 10,
                    borderTop: '1px solid var(--color-border-cream)',
                  }}
                >
                  <div className="form-group">
                    <label className="form-label">QC Inspection</label>
                    <select
                      className="form-select"
                      disabled={!canManage}
                      value={draft.qcStatus}
                      onChange={(e) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [r.id]: { ...draft, qcStatus: e.target.value as ReturnQcStatus },
                        }))
                      }
                    >
                      <option value="pending">Pending QC</option>
                      <option value="passed">Passed (Unused / Uncut)</option>
                      <option value="failed">Failed QC</option>
                    </select>
                  </div>

                  <div className="form-group">
                    <label className="form-label">Refund Amount (₹)</label>
                    <input
                      type="number"
                      min={0}
                      className="form-input"
                      disabled={!canManage}
                      value={draft.refundAmount}
                      onChange={(e) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [r.id]: { ...draft, refundAmount: Number(e.target.value) },
                        }))
                      }
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label">Admin QC Notes</label>
                    <input
                      className="form-input"
                      disabled={!canManage}
                      value={draft.adminNotes}
                      onChange={(e) =>
                        setDrafts((prev) => ({
                          ...prev,
                          [r.id]: { ...draft, adminNotes: e.target.value },
                        }))
                      }
                      placeholder="Tags intact, no tailoring..."
                    />
                  </div>
                </div>

                {canManage && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    {r.status === 'requested' && (
                      <>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          disabled={busyId === r.id}
                          onClick={() => void updateReturn(r.id, 'approved')}
                        >
                          Approve Pickup
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          disabled={busyId === r.id}
                          onClick={() => void updateReturn(r.id, 'rejected')}
                        >
                          Reject
                        </button>
                      </>
                    )}
                    {r.status === 'approved' && (
                      <>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          disabled={busyId === r.id}
                          onClick={() => void updateReturn(r.id, 'received')}
                        >
                          Mark Received at Atelier
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          disabled={busyId === r.id}
                          onClick={() => void updateReturn(r.id, 'rejected')}
                        >
                          Reject
                        </button>
                      </>
                    )}
                    {r.status === 'received' && (
                      <>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          disabled={busyId === r.id}
                          onClick={() => void updateReturn(r.id, 'refunded')}
                        >
                          Process Refund (Restock if QC Passed)
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          disabled={busyId === r.id}
                          onClick={() => void updateReturn(r.id, 'exchange_sent')}
                        >
                          Mark Exchange Sent
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          disabled={busyId === r.id}
                          onClick={() => void updateReturn(r.id, 'rejected')}
                        >
                          Reject After QC
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      disabled={busyId === r.id}
                      onClick={() => void updateReturn(r.id)}
                    >
                      Save QC Notes
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </>
  );
}
