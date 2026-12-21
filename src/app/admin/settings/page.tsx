'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { AccessDeniedCard } from '@/components/admin/AdminShell';

export default function AdminSettingsPage() {
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [modes, setModes] = useState<{
    razorpay: 'sandbox' | 'live';
    shiprocket: 'sandbox' | 'live';
    otp: 'sandbox' | 'live';
  }>({ razorpay: 'sandbox', shiprocket: 'sandbox', otp: 'sandbox' });

  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/settings', { cache: 'no-store' });
      if (res.status === 403) {
        setForbidden(true);
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to load settings');
        return;
      }
      setSettings(data.settings || {});
      if (data.modes) setModes(data.modes);
    } catch {
      setError('Network error loading settings');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to update settings');
        return;
      }
      setSettings(data.settings);
      if (data.modes) setModes(data.modes);
      setFeedback('Store settings saved. Secret keys preserved when masked.');
    } catch {
      setError('Network error saving settings');
    } finally {
      setSaving(false);
    }
  };

  if (forbidden) return <AccessDeniedCard />;
  if (loading) return <div className="surface-card">Loading store settings...</div>;

  const setField = (key: string, val: string) =>
    setSettings((prev) => ({ ...prev, [key]: val }));

  return (
    <>
      <div className="admin-page-header">
        <div>
          <div className="eyebrow">Module 14 · Store Configuration</div>
          <h1 className="admin-page-title">Store Settings &amp; Compliance</h1>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <span className="badge badge-gold">Razorpay: {modes.razorpay}</span>
          <span className="badge badge-gold">Shiprocket: {modes.shiprocket}</span>
          <span className="badge badge-gold">OTP: {modes.otp}</span>
        </div>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}
      {feedback && <div className="alert alert-success">{feedback}</div>}

      <form onSubmit={handleSave} style={{ display: 'grid', gap: 20 }}>
        <div className="surface-card" style={{ display: 'grid', gap: 14 }}>
          <h2 className="font-display" style={{ fontSize: 24, color: 'var(--color-maroon)' }}>
            Store Profile &amp; Tax Registration (India)
          </h2>
          <div className="admin-grid-2">
            <div className="form-group">
              <label className="form-label">Store Name</label>
              <input
                className="form-input"
                value={settings.store_name ?? 'ALNOOR'}
                onChange={(e) => setField('store_name', e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label">
                Legal Entity Name (E-Commerce Rules 2020 &amp; GST Invoice)
              </label>
              <input
                className="form-input"
                value={settings.legal_entity_name ?? ''}
                onChange={(e) => setField('legal_entity_name', e.target.value)}
                placeholder="ALNOOR Ethnic Wear"
              />
            </div>
            <div className="form-group">
              <label className="form-label">Support Email</label>
              <input
                type="email"
                className="form-input"
                value={settings.support_email ?? ''}
                onChange={(e) => setField('support_email', e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label">WhatsApp Business Number</label>
              <input
                className="form-input"
                value={settings.whatsapp_number ?? ''}
                onChange={(e) => setField('whatsapp_number', e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Return Window (Days)</label>
              <input
                type="number"
                className="form-input"
                value={settings.return_window_days ?? '7'}
                onChange={(e) => setField('return_window_days', e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label">GSTIN</label>
              <input
                className="form-input"
                value={settings.gstin ?? ''}
                onChange={(e) => setField('gstin', e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label">PAN</label>
              <input
                className="form-input"
                value={settings.pan ?? ''}
                onChange={(e) => setField('pan', e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Dispatch City</label>
              <input
                className="form-input"
                value={settings.dispatch_city ?? 'Kolkata'}
                onChange={(e) => setField('dispatch_city', e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Dispatch State (CGST/SGST vs IGST)</label>
              <input
                className="form-input"
                value={settings.dispatch_state ?? 'West Bengal'}
                onChange={(e) => setField('dispatch_state', e.target.value)}
              />
            </div>
          </div>
        </div>

        <div className="surface-card" style={{ display: 'grid', gap: 14 }}>
          <h2 className="font-display" style={{ fontSize: 24, color: 'var(--color-maroon)' }}>
            Footer Branding &amp; Tagline
          </h2>
          <p style={{ fontSize: 13, color: 'var(--color-muted)', marginTop: -6 }}>
            Appears in the dark footer below your Store Name wordmark across every storefront page.
          </p>
          <div className="form-group">
            <label className="form-label">Footer Tagline (below brand name)</label>
            <textarea
              className="form-textarea"
              rows={2}
              value={
                settings.footer_tagline ??
                'Designed in the Pakistani style · Made in India. Dispatched pan-India from Kolkata, West Bengal.'
              }
              onChange={(e) => setField('footer_tagline', e.target.value)}
              placeholder="Designed in the Pakistani style · Made in India. Dispatched pan-India from Kolkata, West Bengal."
            />
          </div>
          <div className="admin-grid-2">
            <div className="form-group">
              <label className="form-label">Footer Bottom Copyright Line</label>
              <input
                className="form-input"
                value={
                  settings.footer_copyright ??
                  '© 2026 ALNOOR India · Designed in the Pakistani style · Made in India'
                }
                onChange={(e) => setField('footer_copyright', e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Footer Bottom Payment &amp; Compliance Note</label>
              <input
                className="form-input"
                value={
                  settings.footer_payment_note ??
                  'UPI · Cards · Net Banking · Cash on Delivery · GST Compliant'
                }
                onChange={(e) => setField('footer_payment_note', e.target.value)}
              />
            </div>
          </div>
        </div>

        <div className="surface-card" style={{ display: 'grid', gap: 14 }}>
          <h2 className="font-display" style={{ fontSize: 24, color: 'var(--color-maroon)' }}>
            Grievance Officer (India Consumer Protection E-Commerce Rules)
          </h2>
          <div className="admin-grid-2">
            <div className="form-group">
              <label className="form-label">Grievance Officer Name</label>
              <input
                className="form-input"
                value={settings.grievance_officer_name ?? ''}
                onChange={(e) => setField('grievance_officer_name', e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Grievance Officer Designation</label>
              <input
                className="form-input"
                value={settings.grievance_officer_designation ?? ''}
                onChange={(e) => setField('grievance_officer_designation', e.target.value)}
                placeholder="Customer Grievance Officer"
              />
            </div>
            <div className="form-group">
              <label className="form-label">Grievance Email</label>
              <input
                type="email"
                className="form-input"
                value={settings.grievance_officer_email ?? ''}
                onChange={(e) => setField('grievance_officer_email', e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Grievance Officer Phone</label>
              <input
                type="tel"
                className="form-input"
                value={settings.grievance_officer_phone ?? ''}
                onChange={(e) => setField('grievance_officer_phone', e.target.value)}
                placeholder="+91 98765 43210"
              />
            </div>
          </div>
          <div className="form-group">
            <label className="form-label">Registered Atelier / Grievance Address</label>
            <input
              className="form-input"
              value={settings.grievance_address ?? ''}
              onChange={(e) => setField('grievance_address', e.target.value)}
            />
          </div>
        </div>

        <div className="surface-card" style={{ display: 'grid', gap: 14 }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 10,
            }}
          >
            <h2 className="font-display" style={{ fontSize: 24, color: 'var(--color-maroon)' }}>
              Live API Credentials (Masked on Read, Blank = Sandbox)
            </h2>
            <span className="badge badge-success">
              Secrets Encrypted (Supabase Vault on Postgres / AES-256-GCM locally)
            </span>
          </div>
          <div className="admin-grid-2">
            <div className="form-group">
              <label className="form-label">Razorpay Key ID</label>
              <input
                className="form-input"
                value={settings.razorpay_key_id ?? ''}
                onChange={(e) => setField('razorpay_key_id', e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Razorpay Key Secret (masked)</label>
              <input
                type="password"
                className="form-input"
                value={settings.razorpay_key_secret ?? ''}
                onChange={(e) => setField('razorpay_key_secret', e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Razorpay Webhook Secret (masked)</label>
              <input
                type="password"
                className="form-input"
                value={settings.razorpay_webhook_secret ?? ''}
                onChange={(e) => setField('razorpay_webhook_secret', e.target.value)}
                placeholder="whsec_..."
              />
            </div>
            <div className="form-group">
              <label className="form-label">Transactional Email — Resend API Key (masked)</label>
              <input
                type="password"
                className="form-input"
                value={settings.resend_api_key ?? ''}
                onChange={(e) => setField('resend_api_key', e.target.value)}
                placeholder="re_..."
              />
            </div>
            <div className="form-group">
              <label className="form-label">WhatsApp Business Cloud API Token (masked)</label>
              <input
                type="password"
                className="form-input"
                value={settings.whatsapp_cloud_token ?? ''}
                onChange={(e) => setField('whatsapp_cloud_token', e.target.value)}
                placeholder="EAA..."
              />
            </div>
            <div className="form-group">
              <label className="form-label">WhatsApp Business Phone Number ID</label>
              <input
                className="form-input"
                value={settings.whatsapp_phone_number_id ?? ''}
                onChange={(e) => setField('whatsapp_phone_number_id', e.target.value)}
                placeholder="105928374650123"
              />
            </div>
            <div className="form-group">
              <label className="form-label">Shiprocket API Token / Key (masked — recommended)</label>
              <input
                type="password"
                className="form-input"
                value={settings.shiprocket_api_token ?? ''}
                onChange={(e) => setField('shiprocket_api_token', e.target.value)}
                placeholder="Paste Shiprocket Bearer API token"
              />
            </div>
            <div className="form-group">
              <label className="form-label">Shiprocket Pickup Location Name</label>
              <input
                className="form-input"
                value={settings.shiprocket_pickup_location ?? 'Primary'}
                onChange={(e) => setField('shiprocket_pickup_location', e.target.value)}
                placeholder="Primary"
              />
            </div>
            <div className="form-group">
              <label className="form-label">Shiprocket Channel ID (optional)</label>
              <input
                className="form-input"
                value={settings.shiprocket_channel_id ?? ''}
                onChange={(e) => setField('shiprocket_channel_id', e.target.value)}
                placeholder="Leave blank for default adhoc channel"
              />
            </div>
            <div className="form-group">
              <label className="form-label">Shiprocket API User Email (optional fallback)</label>
              <input
                className="form-input"
                value={settings.shiprocket_email ?? ''}
                onChange={(e) => setField('shiprocket_email', e.target.value)}
                placeholder="Only needed if not using API Token"
              />
            </div>
            <div className="form-group">
              <label className="form-label">Shiprocket API User Password (optional fallback, masked)</label>
              <input
                type="password"
                className="form-input"
                value={settings.shiprocket_password ?? ''}
                onChange={(e) => setField('shiprocket_password', e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label">MSG91 Auth Key (masked)</label>
              <input
                type="password"
                className="form-input"
                value={settings.msg91_auth_key ?? ''}
                onChange={(e) => setField('msg91_auth_key', e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label">MSG91 Template ID</label>
              <input
                className="form-input"
                value={settings.msg91_template_id ?? ''}
                onChange={(e) => setField('msg91_template_id', e.target.value)}
              />
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving...' : 'Save All Store Settings'}
          </button>
        </div>
      </form>
    </>
  );
}
