'use client';

import Link from 'next/link';
import { useState } from 'react';

export function NewsletterSignup({ source = 'homepage' }: { source?: string }) {
  const [channel, setChannel] = useState<'whatsapp' | 'email'>('whatsapp');
  const [contact, setContact] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!contact.trim()) return;
    setSubmitting(true);
    setMessage(null);
    try {
      const res = await fetch('/api/subscribers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          channel,
          contact: contact.trim(),
          source,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessage({
          type: 'error',
          text: data?.error || 'Please check your input and try again.',
        });
        return;
      }
      setMessage({
        type: 'success',
        text: data?.message || 'You are on the ALNOOR VIP list!',
      });
      setContact('');
    } catch {
      setMessage({
        type: 'error',
        text: 'Network error while subscribing. Please try again.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="vip-signup-section" aria-label="VIP Early Access Signup">
      <div className="vip-signup-box">
        <div style={{ flex: '1 1 320px' }}>
          <p className="eyebrow">VIP Early Access</p>
          <h2 className="section-title" style={{ marginTop: 8 }}>
            First look at festive drops &amp; restocks
          </h2>
          <p style={{ marginTop: 10, color: 'var(--color-muted)', fontSize: 15 }}>
            Join our WhatsApp broadcast or email lookbook for early access to limited Pakistani-style
            khaddar and chiffon editions made in India.
          </p>
        </div>

        <div style={{ flex: '1 1 360px', display: 'grid', gap: 10, maxWidth: 520 }}>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className={`btn btn-sm ${channel === 'whatsapp' ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => {
                setChannel('whatsapp');
                setContact('');
                setMessage(null);
              }}
            >
              WhatsApp VIP
            </button>
            <button
              type="button"
              className={`btn btn-sm ${channel === 'email' ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => {
                setChannel('email');
                setContact('');
                setMessage(null);
              }}
            >
              Email Lookbook
            </button>
          </div>

          <form className="vip-signup-form" onSubmit={handleSubmit}>
            <input
              type={channel === 'whatsapp' ? 'tel' : 'email'}
              className="form-input"
              required
              aria-label={channel === 'whatsapp' ? '10-digit WhatsApp number' : 'Email address'}
              placeholder={
                channel === 'whatsapp'
                  ? '10-digit WhatsApp number (e.g. 9876543210)'
                  : 'you@example.com'
              }
              value={contact}
              onChange={(e) => setContact(e.target.value)}
            />
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Joining…' : 'Join VIP List'}
            </button>
          </form>

          <p style={{ fontSize: '12px', color: 'var(--color-muted)', lineHeight: 1.5 }}>
            By subscribing, you consent under India&apos;s DPDP Act, 2023 to receive ALNOOR festive
            drop and restock updates via your selected channel. Opt out anytime.{' '}
            <Link
              href="/privacy"
              style={{ color: 'var(--color-maroon)', textDecoration: 'underline' }}
            >
              Privacy Policy
            </Link>
          </p>

          {message && (
            <div
              className={`alert ${message.type === 'success' ? 'alert-success' : 'alert-danger'}`}
              role="status"
            >
              {message.text}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
