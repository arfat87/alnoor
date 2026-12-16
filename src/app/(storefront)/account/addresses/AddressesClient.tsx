'use client';

import { useState } from 'react';
import type { AddressRow } from '@/types/domain';

interface AddressesClientProps {
  initialAddresses: AddressRow[];
  defaultName: string;
  defaultPhone: string;
}

export default function AddressesClient({
  initialAddresses,
  defaultName,
  defaultPhone,
}: AddressesClientProps) {
  const [addresses, setAddresses] = useState<AddressRow[]>(initialAddresses);
  const [showForm, setShowForm] = useState(false);

  const [name, setName] = useState(defaultName);
  const [phone, setPhone] = useState(defaultPhone);
  const [pincode, setPincode] = useState('');
  const [line1, setLine1] = useState('');
  const [line2, setLine2] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [isDefault, setIsDefault] = useState(false);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleLookupPincode = async (pin: string) => {
    if (!/^[1-9]\d{5}$/.test(pin)) return;
    try {
      const res = await fetch(`/api/pincode?pincode=${encodeURIComponent(pin)}`);
      const data = await res.json();
      if (res.ok && data.serviceable) {
        setCity(data.city);
        setState(data.state);
      }
    } catch {
      // ignore
    }
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/account/addresses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          phone: phone.trim(),
          pincode: pincode.trim(),
          line1: line1.trim(),
          line2: line2.trim(),
          city: city.trim(),
          state: state.trim(),
          isDefault,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not save address');
      }
      const created = data.address as AddressRow;
      setAddresses((prev) => {
        const mapped = created.is_default === 1 ? prev.map((a) => ({ ...a, is_default: 0 })) : prev;
        return [created, ...mapped];
      });
      setShowForm(false);
      setPincode('');
      setLine1('');
      setLine2('');
      setCity('');
      setState('');
      setIsDefault(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save address');
    } finally {
      setBusy(false);
    }
  };

  const handleSetDefault = async (id: number) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/account/addresses/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isDefault: true }),
      });
      if (res.ok) {
        setAddresses((prev) =>
          prev.map((a) => ({ ...a, is_default: a.id === id ? 1 : 0 }))
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (id: number) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/account/addresses/${id}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        setAddresses((prev) => prev.filter((a) => a.id !== id));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: 'grid', gap: '20px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <h2 className="font-display" style={{ fontSize: '28px', color: 'var(--color-maroon)' }}>
          Saved Delivery Addresses
        </h2>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={() => setShowForm((s) => !s)}
        >
          {showForm ? 'Cancel' : '+ Add New Address'}
        </button>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}

      {showForm && (
        <form onSubmit={handleAddAddress} className="surface-card" style={{ display: 'grid', gap: '14px' }}>
          <h3 className="font-display" style={{ fontSize: '22px', color: 'var(--color-maroon)' }}>
            New Indian Delivery Address
          </h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
            <div className="form-group">
              <label className="form-label" htmlFor="addr-name">Recipient Name *</label>
              <input id="addr-name" className="form-input" required value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="addr-phone">Mobile Number *</label>
              <input id="addr-phone" className="form-input" required value={phone} onChange={(e) => setPhone(e.target.value)} />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px' }}>
            <div className="form-group">
              <label className="form-label" htmlFor="addr-pin">6-Digit Pincode *</label>
              <input
                id="addr-pin"
                className="form-input"
                required
                maxLength={6}
                value={pincode}
                onChange={(e) => {
                  const v = e.target.value.replace(/\D/g, '');
                  setPincode(v);
                  if (v.length === 6) void handleLookupPincode(v);
                }}
              />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="addr-city">City *</label>
              <input id="addr-city" className="form-input" required value={city} onChange={(e) => setCity(e.target.value)} />
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="addr-state">State *</label>
              <input id="addr-state" className="form-input" required value={state} onChange={(e) => setState(e.target.value)} />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="addr-line1">Address Line 1 *</label>
            <input id="addr-line1" className="form-input" required value={line1} onChange={(e) => setLine1(e.target.value)} />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="addr-line2">Landmark / Line 2</label>
            <input id="addr-line2" className="form-input" value={line2} onChange={(e) => setLine2(e.target.value)} />
          </div>

          <label style={{ display: 'flex', gap: '8px', alignItems: 'center', fontSize: '14px' }}>
            <input type="checkbox" checked={isDefault} onChange={(e) => setIsDefault(e.target.checked)} />
            Set as default shipping address
          </label>

          <div>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? 'Saving...' : 'Save Address'}
            </button>
          </div>
        </form>
      )}

      {addresses.length === 0 ? (
        <div className="surface-card" style={{ padding: '36px 24px', textAlign: 'center', color: 'var(--color-muted)' }}>
          No saved addresses yet. Add one above for faster checkout.
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px' }}>
          {addresses.map((addr) => (
            <div key={addr.id} className="surface-card" style={{ display: 'grid', gap: '10px', alignContent: 'space-between' }}>
              <div style={{ display: 'grid', gap: '4px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                  <strong>{addr.name}</strong>
                  {addr.is_default === 1 && <span className="badge badge-maroon">Default</span>}
                </div>
                <p style={{ fontSize: '14px', color: 'var(--color-muted)' }}>{addr.line1}</p>
                {addr.line2 && <p style={{ fontSize: '14px', color: 'var(--color-muted)' }}>{addr.line2}</p>}
                <p style={{ fontSize: '14px' }}>
                  {addr.city}, {addr.state} — <strong>{addr.pincode}</strong>
                </p>
                <p style={{ fontSize: '13px', color: 'var(--color-muted)' }}>Mobile: +91 {addr.phone}</p>
              </div>

              <div style={{ display: 'flex', gap: '8px', paddingTop: '8px', borderTop: '1px solid var(--color-border-cream)' }}>
                {addr.is_default !== 1 && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    disabled={busy}
                    onClick={() => void handleSetDefault(addr.id)}
                  >
                    Set Default
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  disabled={busy}
                  style={{ color: 'var(--color-danger)' }}
                  onClick={() => void handleDelete(addr.id)}
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
