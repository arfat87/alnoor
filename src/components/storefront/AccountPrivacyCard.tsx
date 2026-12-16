'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

export function AccountPrivacyCard() {
  const router = useRouter();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');

  async function handleDeleteAccount() {
    setDeleting(true);
    setError('');
    try {
      const res = await fetch('/api/account', {
        method: 'DELETE',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Could not delete your account. Please try again.');
      }
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('alnoor:cart-updated', { detail: { openDrawer: false } })
        );
      }
      router.push('/');
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not delete your account. Please try again.'
      );
      setDeleting(false);
    }
  }

  return (
    <section
      className="surface-card"
      style={{ display: 'grid', gap: '16px', marginTop: '20px' }}
      aria-labelledby="privacy-data-rights-title"
    >
      <div>
        <p className="eyebrow" style={{ fontSize: '11px' }}>
          Digital Personal Data Protection Act, 2023
        </p>
        <h2
          id="privacy-data-rights-title"
          className="font-display"
          style={{ fontSize: '26px', color: 'var(--color-maroon)', marginTop: '4px' }}
        >
          Privacy &amp; Data Rights (DPDP Act)
        </h2>
        <p style={{ fontSize: '14px', color: 'var(--color-muted)', marginTop: '6px', lineHeight: 1.6 }}>
          You have the right to access, download, and erase your personal data stored with ALNOOR.
          Read our{' '}
          <Link
            href="/privacy"
            style={{ color: 'var(--color-maroon)', textDecoration: 'underline' }}
          >
            Privacy Policy
          </Link>{' '}
          for retention and statutory GST invoice details.
        </p>
      </div>

      {error && (
        <div className="alert alert-danger" role="alert">
          {error}
        </div>
      )}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center' }}>
        <a
          href="/api/account/export"
          download
          className="btn btn-secondary btn-sm"
        >
          Download My Data (JSON)
        </a>

        {!confirmOpen && (
          <button
            type="button"
            className="btn btn-danger btn-sm"
            onClick={() => {
              setError('');
              setConfirmOpen(true);
            }}
          >
            Delete My Account
          </button>
        )}
      </div>

      {confirmOpen && (
        <div
          className="alert alert-warning"
          role="region"
          aria-label="Confirm account erasure"
          style={{ display: 'grid', gap: '12px' }}
        >
          <div style={{ fontSize: '13px', lineHeight: 1.55 }}>
            <strong>Confirm Permanent Account Erasure</strong>
            <p style={{ marginTop: '4px' }}>
              This will permanently erase your profile, saved delivery addresses, active sessions,
              and marketing preferences. Statutory GST order invoices are retained in anonymized
              form solely as required under Indian tax law.
            </p>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
            <button
              type="button"
              className="btn btn-danger btn-sm"
              disabled={deleting}
              onClick={() => void handleDeleteAccount()}
            >
              {deleting ? 'Deleting Account...' : 'Yes, Permanently Delete My Account'}
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              disabled={deleting}
              onClick={() => setConfirmOpen(false)}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
