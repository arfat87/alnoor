'use client';

import Link from 'next/link';
import { useState } from 'react';

interface AccountProfileClientProps {
  initialCustomer: {
    name: string;
    phone: string;
    email: string;
    tags: string[];
  };
  ordersCount: number;
  addressesCount: number;
}

export default function AccountProfileClient({
  initialCustomer,
  ordersCount,
  addressesCount,
}: AccountProfileClientProps) {
  const [name, setName] = useState(initialCustomer.name);
  const [email, setEmail] = useState(initialCustomer.email);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [error, setError] = useState('');

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatusMsg('');
    setError('');
    try {
      const res = await fetch('/api/account', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim(), email: email.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not update profile');
      }
      setStatusMsg('Profile updated successfully.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update profile');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ display: 'grid', gap: '24px' }}>
      {/* Quick Overview Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px' }}>
        <Link href="/account/orders" className="surface-card" style={{ display: 'grid', gap: '6px' }}>
          <span className="eyebrow" style={{ fontSize: '11px' }}>Orders &amp; GST Invoices</span>
          <strong className="font-display" style={{ fontSize: '32px', color: 'var(--color-maroon)' }}>
            {ordersCount}
          </strong>
          <span style={{ fontSize: '13px', color: 'var(--color-muted)' }}>View past orders →</span>
        </Link>

        <Link href="/account/addresses" className="surface-card" style={{ display: 'grid', gap: '6px' }}>
          <span className="eyebrow" style={{ fontSize: '11px' }}>Saved Addresses</span>
          <strong className="font-display" style={{ fontSize: '32px', color: 'var(--color-maroon)' }}>
            {addressesCount}
          </strong>
          <span style={{ fontSize: '13px', color: 'var(--color-muted)' }}>Manage delivery addresses →</span>
        </Link>

        <div className="surface-card" style={{ display: 'grid', gap: '6px' }}>
          <span className="eyebrow" style={{ fontSize: '11px' }}>Membership</span>
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
            {initialCustomer.tags.length > 0 ? (
              initialCustomer.tags.map((tag) => (
                <span key={tag} className="badge badge-gold">
                  {tag}
                </span>
              ))
            ) : (
              <span className="badge badge-neutral">ALNOOR Member</span>
            )}
          </div>
          <span style={{ fontSize: '13px', color: 'var(--color-muted)' }}>
            5% Prepaid Discount unlocked
          </span>
        </div>
      </div>

      {/* Edit Profile */}
      <form onSubmit={handleSave} className="surface-card" style={{ display: 'grid', gap: '16px', maxWidth: '580px' }}>
        <h2 className="font-display" style={{ fontSize: '26px', color: 'var(--color-maroon)' }}>
          Personal Details
        </h2>

        {statusMsg && <div className="alert alert-success">{statusMsg}</div>}
        {error && <div className="alert alert-danger">{error}</div>}

        <div className="form-group">
          <label className="form-label" htmlFor="acc-name">
            Full Name
          </label>
          <input
            id="acc-name"
            type="text"
            required
            className="form-input"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="acc-phone">
            Verified Mobile Number
          </label>
          <input
            id="acc-phone"
            type="text"
            disabled
            className="form-input"
            value={`+91 ${initialCustomer.phone}`}
            style={{ backgroundColor: 'var(--color-cream)' }}
          />
        </div>

        <div className="form-group">
          <label className="form-label" htmlFor="acc-email">
            Email Address
          </label>
          <input
            id="acc-email"
            type="email"
            className="form-input"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@example.in"
          />
        </div>

        <div>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </form>
    </div>
  );
}
