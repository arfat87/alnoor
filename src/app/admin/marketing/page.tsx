'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { AccessDeniedCard } from '@/components/admin/AdminShell';
import { formatDateTime } from '@/components/admin/admin-utils';
import type { NotificationLogRow, SubscriberRow } from '@/types/domain';

export default function AdminMarketingPage() {
  const [subscribers, setSubscribers] = useState<SubscriberRow[]>([]);
  const [stats, setStats] = useState({ totalSubscribers: 0, whatsappCount: 0, emailCount: 0 });
  const [feeds, setFeeds] = useState({
    metaCsv: '/api/feeds/catalogue.csv',
    googleXml: '/api/feeds/catalogue.xml',
  });
  const [logs, setLogs] = useState<NotificationLogRow[]>([]);

  const [channel, setChannel] = useState<'whatsapp' | 'email'>('whatsapp');
  const [subject, setSubject] = useState('ALNOOR Winter Khaddar & Festive Drops');
  const [message, setMessage] = useState(
    'Discover ALNOOR Winter Khaddar & Wedding Chiffon suits — Designed in the Pakistani style, Made in India. Enjoy 5% off prepaid orders!'
  );
  const [broadcastLinks, setBroadcastLinks] = useState<
    Array<{ contact: string; whatsappUrl?: string }>
  >([]);

  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadMarketing = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/marketing', { cache: 'no-store' });
      if (res.status === 403) {
        setForbidden(true);
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to load marketing module');
        return;
      }
      setSubscribers(data.subscribers || []);
      setStats(data.stats || { totalSubscribers: 0, whatsappCount: 0, emailCount: 0 });
      setFeeds(data.feeds || feeds);
      setLogs(data.notificationLogs || []);
    } catch {
      setError('Network error loading marketing');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMarketing();
  }, [loadMarketing]);

  const handleBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/marketing/broadcast', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channel, subject, message }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Broadcast failed');
        return;
      }
      setBroadcastLinks(data.recipients || []);
      setFeedback(
        `Broadcast sent (${data.status}) to ${data.sentCount} ${channel} subscribers.`
      );
      await loadMarketing();
    } catch {
      setError('Network error sending broadcast');
    } finally {
      setSending(false);
    }
  };

  if (forbidden) return <AccessDeniedCard />;

  return (
    <>
      <div className="admin-page-header">
        <div>
          <div className="eyebrow">Module 12 · Growth &amp; Feeds</div>
          <h1 className="admin-page-title">Marketing, Feeds &amp; Broadcasts</h1>
        </div>
        <a
          href="/api/admin/marketing/subscribers.csv"
          download="alnoor-subscribers.csv"
          className="btn btn-secondary btn-sm"
        >
          Export Subscribers CSV
        </a>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}
      {feedback && <div className="alert alert-success">{feedback}</div>}

      <div className="admin-kpi-grid">
        <div className="admin-kpi-card">
          <div className="admin-kpi-label">Total Subscribers</div>
          <div className="admin-kpi-value">{stats.totalSubscribers}</div>
        </div>
        <div className="admin-kpi-card">
          <div className="admin-kpi-label">WhatsApp VIP List</div>
          <div className="admin-kpi-value">{stats.whatsappCount}</div>
        </div>
        <div className="admin-kpi-card">
          <div className="admin-kpi-label">Email Subscribers</div>
          <div className="admin-kpi-value">{stats.emailCount}</div>
        </div>
      </div>

      <div className="admin-grid-2">
        <div className="surface-card" style={{ display: 'grid', gap: 12 }}>
          <h2 className="font-display" style={{ fontSize: 24, color: 'var(--color-maroon)' }}>
            Meta &amp; Google Merchant Product Feeds
          </h2>
          <div style={{ display: 'grid', gap: 10 }}>
            <div style={{ padding: 12, border: '1px solid var(--color-border-cream)' }}>
              <div style={{ fontWeight: 600 }}>Meta / Instagram Commerce Feed (CSV)</div>
              <div style={{ fontSize: 12, fontFamily: 'monospace', color: 'var(--color-muted)', margin: '4px 0 8px' }}>
                {feeds.metaCsv}
              </div>
              <a
                href="/api/feeds/catalogue.csv"
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-ghost btn-sm"
              >
                Open / Download CSV Feed
              </a>
            </div>
            <div style={{ padding: 12, border: '1px solid var(--color-border-cream)' }}>
              <div style={{ fontWeight: 600 }}>Google Merchant Center Feed (XML)</div>
              <div style={{ fontSize: 12, fontFamily: 'monospace', color: 'var(--color-muted)', margin: '4px 0 8px' }}>
                {feeds.googleXml}
              </div>
              <a
                href="/api/feeds/catalogue.xml"
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-ghost btn-sm"
              >
                Open XML Feed
              </a>
            </div>
          </div>
        </div>

        <form onSubmit={handleBroadcast} className="surface-card" style={{ display: 'grid', gap: 12 }}>
          <h2 className="font-display" style={{ fontSize: 24, color: 'var(--color-maroon)' }}>
            Send Campaign Broadcast
          </h2>
          <div style={{ display: 'grid', gridTemplateColumns: '160px 1fr', gap: 10 }}>
            <div className="form-group">
              <label className="form-label">Channel</label>
              <select
                className="form-select"
                value={channel}
                onChange={(e) => setChannel(e.target.value as 'whatsapp' | 'email')}
              >
                <option value="whatsapp">WhatsApp</option>
                <option value="email">Email</option>
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Campaign Subject</label>
              <input
                className="form-input"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
              />
            </div>
          </div>
          <div className="form-group">
            <label className="form-label">Broadcast Message *</label>
            <textarea
              className="form-textarea"
              required
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
          </div>
          <button type="submit" className="btn btn-primary btn-sm" disabled={sending}>
            {sending ? 'Sending...' : 'Log & Dispatch Broadcast'}
          </button>

          {broadcastLinks.length > 0 && (
            <div style={{ fontSize: 12, display: 'grid', gap: 4, paddingTop: 6 }}>
              <strong>Generated Sandbox Links ({broadcastLinks.length}):</strong>
              {broadcastLinks.slice(0, 5).map((r, i) => (
                <div key={i}>
                  {r.contact}{' '}
                  {r.whatsappUrl && (
                    <a
                      href={r.whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ color: 'var(--color-maroon)', textDecoration: 'underline' }}
                    >
                      Open WhatsApp
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}
        </form>
      </div>

      <div className="admin-grid-2">
        <div className="surface-card" style={{ display: 'grid', gap: 12 }}>
          <h3 className="font-display" style={{ fontSize: 22, color: 'var(--color-maroon)' }}>
            Subscribers ({subscribers.length})
          </h3>
          <div className="data-table-wrap" style={{ maxHeight: 340 }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Channel</th>
                  <th>Contact</th>
                  <th>Source</th>
                  <th>Joined</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={4} style={{ textAlign: 'center', padding: 20 }}>
                      Loading...
                    </td>
                  </tr>
                ) : (
                  subscribers.map((s) => (
                    <tr key={s.id}>
                      <td>
                        <span className="badge badge-gold">{s.channel}</span>
                      </td>
                      <td>{s.contact}</td>
                      <td>{s.source}</td>
                      <td style={{ fontSize: 12 }}>{formatDateTime(s.created_at)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="surface-card" style={{ display: 'grid', gap: 12 }}>
          <h3 className="font-display" style={{ fontSize: 22, color: 'var(--color-maroon)' }}>
            Recent Notification Logs
          </h3>
          <div className="data-table-wrap" style={{ maxHeight: 340 }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Event &amp; Channel</th>
                  <th>Recipient</th>
                  <th>Status</th>
                  <th>Time</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{l.event_type}</div>
                      <div style={{ fontSize: 11, color: 'var(--color-muted)' }}>{l.channel}</div>
                    </td>
                    <td style={{ fontSize: 12 }}>{l.recipient}</td>
                    <td>
                      <span className="badge badge-neutral">{l.status}</span>
                    </td>
                    <td style={{ fontSize: 11 }}>{formatDateTime(l.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </>
  );
}
