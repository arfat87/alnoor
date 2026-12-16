'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { AccessDeniedCard } from '@/components/admin/AdminShell';
import { useAdmin } from '@/components/admin/AdminContext';
import { formatDateTime } from '@/components/admin/admin-utils';
import type { ContactMessageRow, ContactMessageStatus } from '@/types/domain';

interface AdminReviewItem {
  id: number;
  product_id: number;
  product_title: string;
  product_slug: string;
  reviewer_name: string;
  reviewer_city: string;
  rating: number;
  title: string;
  body: string;
  is_verified_purchase: number;
  is_approved: number;
  is_featured_home: number;
  admin_reply: string;
  created_at: string;
}

function AdminReviewsAndInquiriesContent() {
  const { can } = useAdmin();
  const canModerate = can('reviews:moderate');
  const canReadOrders = can('orders:read');
  const searchParams = useSearchParams();

  const defaultTab =
    searchParams.get('tab') === 'inquiries' || !canModerate ? 'inquiries' : 'reviews';
  const [activeTab, setActiveTab] = useState<'reviews' | 'inquiries'>(defaultTab);

  // Reviews state
  const [reviewStatus, setReviewStatus] = useState('all');
  const [reviews, setReviews] = useState<AdminReviewItem[]>([]);
  const [replies, setReplies] = useState<Record<number, string>>({});

  // Inquiries state
  const [inquiryStatus, setInquiryStatus] = useState('all');
  const [messages, setMessages] = useState<ContactMessageRow[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadReviews = useCallback(async () => {
    if (!canModerate) return;
    const qs = reviewStatus !== 'all' ? `?status=${reviewStatus}` : '';
    const res = await fetch(`/api/admin/reviews${qs}`, { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      const list: AdminReviewItem[] = data.reviews || [];
      setReviews(list);
      const map: Record<number, string> = {};
      for (const r of list) map[r.id] = r.admin_reply || '';
      setReplies(map);
    }
  }, [canModerate, reviewStatus]);

  const loadInquiries = useCallback(async () => {
    if (!canReadOrders) return;
    const qs = inquiryStatus !== 'all' ? `?status=${inquiryStatus}` : '';
    const res = await fetch(`/api/admin/contact${qs}`, { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      setMessages(data.messages || []);
    }
  }, [canReadOrders, inquiryStatus]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      await Promise.all([loadReviews(), loadInquiries()]);
    } catch {
      setError('Network error loading reviews & inquiries');
    } finally {
      setLoading(false);
    }
  }, [loadInquiries, loadReviews]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handlePatchReview = async (
    id: number,
    patch: { isApproved?: boolean; isFeaturedHome?: boolean; adminReply?: string }
  ) => {
    setError(null);
    setFeedback(null);
    const res = await fetch(`/api/admin/reviews/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || 'Failed to update review');
      return;
    }
    setFeedback(`Review #${id} updated.`);
    await loadReviews();
  };

  const handleDeleteReview = async (id: number) => {
    const res = await fetch(`/api/admin/reviews/${id}`, { method: 'DELETE' });
    if (res.ok) {
      setFeedback(`Review #${id} deleted.`);
      await loadReviews();
    }
  };

  const handlePatchInquiry = async (id: number, status: ContactMessageStatus) => {
    setError(null);
    setFeedback(null);
    const res = await fetch(`/api/admin/contact/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || 'Failed to update inquiry status');
      return;
    }
    setFeedback(`Inquiry #${id} marked "${status}".`);
    await loadInquiries();
  };

  if (!canModerate && !canReadOrders) {
    return <AccessDeniedCard />;
  }

  return (
    <>
      <div className="admin-page-header">
        <div>
          <div className="eyebrow">Module 11 · Community &amp; Support</div>
          <h1 className="admin-page-title">Reviews &amp; Contact Inquiries</h1>
        </div>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}
      {feedback && <div className="alert alert-success">{feedback}</div>}

      <div className="admin-tabs">
        {canModerate && (
          <button
            type="button"
            className={`admin-tab ${activeTab === 'reviews' ? 'active' : ''}`}
            onClick={() => setActiveTab('reviews')}
          >
            Customer Reviews ({reviews.length})
          </button>
        )}
        {canReadOrders && (
          <button
            type="button"
            className={`admin-tab ${activeTab === 'inquiries' ? 'active' : ''}`}
            onClick={() => setActiveTab('inquiries')}
          >
            Contact Inquiries Inbox ({messages.length})
          </button>
        )}
      </div>

      {loading ? (
        <div className="surface-card">Loading...</div>
      ) : activeTab === 'reviews' && canModerate ? (
        <div style={{ display: 'grid', gap: 16 }}>
          <div className="admin-filters-bar">
            {['all', 'pending', 'approved'].map((st) => (
              <button
                key={st}
                type="button"
                className={`btn btn-sm ${reviewStatus === st ? 'btn-primary' : 'btn-ghost'}`}
                onClick={() => setReviewStatus(st)}
              >
                {st === 'all' ? 'All Reviews' : st === 'pending' ? 'Pending Approval' : 'Approved'}
              </button>
            ))}
          </div>

          {reviews.length === 0 ? (
            <div className="surface-card" style={{ color: 'var(--color-muted)' }}>
              No reviews found.
            </div>
          ) : (
            reviews.map((r) => (
              <div key={r.id} className="surface-card" style={{ display: 'grid', gap: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                  <div>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                      <strong>{r.reviewer_name}</strong> ({r.reviewer_city}) ·{' '}
                      <span style={{ color: 'var(--color-gold-dark)', fontWeight: 700 }}>
                        {'★'.repeat(r.rating)}
                      </span>
                      {r.is_verified_purchase === 1 && (
                        <span className="badge badge-success">Verified Buyer</span>
                      )}
                      <span className={r.is_approved ? 'badge badge-success' : 'badge badge-warning'}>
                        {r.is_approved ? 'Approved' : 'Pending'}
                      </span>
                      {r.is_featured_home === 1 && (
                        <span className="badge badge-gold">Featured on Home</span>
                      )}
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--color-muted)', marginTop: 2 }}>
                      Product: <strong>{r.product_title}</strong> · {formatDateTime(r.created_at)}
                    </div>
                  </div>
                </div>

                {r.title && <div style={{ fontWeight: 600 }}>{r.title}</div>}
                <p style={{ fontSize: 14 }}>{r.body}</p>

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  <input
                    className="form-input"
                    style={{ flex: '1 1 280px' }}
                    value={replies[r.id] ?? ''}
                    onChange={(e) => setReplies((prev) => ({ ...prev, [r.id]: e.target.value }))}
                    placeholder="Write official ALNOOR reply..."
                  />
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => void handlePatchReview(r.id, { adminReply: replies[r.id] ?? '' })}
                  >
                    Save Reply
                  </button>
                  <button
                    type="button"
                    className={`btn btn-sm ${r.is_approved ? 'btn-ghost' : 'btn-primary'}`}
                    onClick={() =>
                      void handlePatchReview(r.id, { isApproved: r.is_approved !== 1 })
                    }
                  >
                    {r.is_approved ? 'Unapprove' : 'Approve'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() =>
                      void handlePatchReview(r.id, { isFeaturedHome: r.is_featured_home !== 1 })
                    }
                  >
                    {r.is_featured_home ? 'Unfeature Home' : 'Feature on Home'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ color: 'var(--color-danger)' }}
                    onClick={() => void handleDeleteReview(r.id)}
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
        <div style={{ display: 'grid', gap: 16 }}>
          <div className="admin-filters-bar">
            {['all', 'new', 'in_progress', 'resolved'].map((st) => (
              <button
                key={st}
                type="button"
                className={`btn btn-sm ${inquiryStatus === st ? 'btn-primary' : 'btn-ghost'}`}
                onClick={() => setInquiryStatus(st)}
              >
                {st}
              </button>
            ))}
          </div>

          <div className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Sender</th>
                  <th>Subject &amp; Message</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {messages.length === 0 ? (
                  <tr>
                    <td colSpan={4} style={{ textAlign: 'center', padding: 24, color: 'var(--color-muted)' }}>
                      No contact inquiries found.
                    </td>
                  </tr>
                ) : (
                  messages.map((m) => (
                    <tr key={m.id}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{m.name}</div>
                        <div style={{ fontSize: 12, color: 'var(--color-muted)' }}>
                          +91 {m.phone}
                          {m.email ? ` · ${m.email}` : ''}
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--color-muted)' }}>
                          {formatDateTime(m.created_at)}
                        </div>
                      </td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{m.subject}</div>
                        <div style={{ fontSize: 13, marginTop: 4 }}>{m.message}</div>
                      </td>
                      <td>
                        <span
                          className={
                            m.status === 'resolved'
                              ? 'badge badge-success'
                              : m.status === 'in_progress'
                              ? 'badge badge-gold'
                              : 'badge badge-warning'
                          }
                        >
                          {m.status}
                        </span>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          {m.status !== 'in_progress' && (
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => void handlePatchInquiry(m.id, 'in_progress')}
                            >
                              In Progress
                            </button>
                          )}
                          {m.status !== 'resolved' && (
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() => void handlePatchInquiry(m.id, 'resolved')}
                            >
                              Resolve
                            </button>
                          )}
                          <a
                            href={`https://wa.me/91${m.phone.replace(/\D/g, '').slice(-10)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn btn-ghost btn-sm"
                          >
                            WhatsApp
                          </a>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
}

export default function AdminReviewsPage() {
  return (
    <Suspense fallback={<div className="surface-card">Loading reviews &amp; inquiries...</div>}>
      <AdminReviewsAndInquiriesContent />
    </Suspense>
  );
}
