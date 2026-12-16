'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';

function normalizePhone(input: string): string {
  const digits = input.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  return digits;
}

export default function AccountLoginClient({
  showDemoHint = process.env.NODE_ENV !== 'production',
}: {
  showDemoHint?: boolean;
}) {
  const isLiveHttpsProd =
    process.env.NODE_ENV === 'production' &&
    Boolean(process.env.NEXT_PUBLIC_SITE_URL?.startsWith('https://'));
  const canShowDemoHint = showDemoHint && !isLiveHttpsProd;
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextRaw = searchParams.get('next') || '/account';
  const safeNext =
    nextRaw.startsWith('/') && !nextRaw.startsWith('//') ? nextRaw : '/account';

  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [otp, setOtp] = useState('');
  const [demoOtp, setDemoOtp] = useState('');
  const [mode, setMode] = useState<'sandbox' | 'live'>('sandbox');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanPhone = normalizePhone(phone);
    if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
      setError('Enter a valid 10-digit Indian mobile number starting with 6–9.');
      return;
    }

    setBusy(true);
    try {
      const res = await fetch('/api/auth/otp/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: cleanPhone, purpose: 'login' }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not send OTP');
      }
      setPhone(cleanPhone);
      setMode(data.mode || 'sandbox');
      setDemoOtp(data.demoOtp ? String(data.demoOtp) : '');
      setStep('otp');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send OTP');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!/^\d{6}$/.test(otp.trim())) {
      setError('Enter the 6-digit OTP code.');
      return;
    }

    setBusy(true);
    try {
      const res = await fetch('/api/auth/otp/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: normalizePhone(phone),
          code: otp.trim(),
          purpose: 'login',
          ...(name.trim() ? { name: name.trim() } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Invalid or expired OTP');
      }
      router.push(safeNext);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'OTP verification failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="container" style={{ paddingBlock: '56px 80px' }}>
      <div className="surface-card" style={{ maxWidth: '480px', margin: '0 auto', padding: '36px 32px', display: 'grid', gap: '20px' }}>
        <div>
          <p className="eyebrow">Customer Sign In</p>
          <h1 className="section-title" style={{ marginTop: '6px', fontSize: '36px' }}>
            Sign In with Mobile OTP
          </h1>
          <p style={{ color: 'var(--color-muted)', marginTop: '6px', fontSize: '14px' }}>
            Access your ALNOOR orders, printable GST invoices, saved addresses, and quick returns.
          </p>
        </div>

        {error && (
          <div className="alert alert-danger" role="alert">
            {error}
          </div>
        )}

        {step === 'phone' ? (
          <form onSubmit={handleSendOtp} style={{ display: 'grid', gap: '16px' }}>
            <div className="form-group">
              <label className="form-label" htmlFor="login-phone">
                10-Digit Indian Mobile Number *
              </label>
              <input
                id="login-phone"
                type="tel"
                required
                maxLength={13}
                className="form-input"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="e.g. 9876543211"
              />
              {canShowDemoHint && (
                <span className="form-help">
                  Demo customer numbers with seeded orders: 9876543211 (Ayesha), 9876543212 (Fatimah)
                </span>
              )}
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="login-name">
                Your Name (for new customers)
              </label>
              <input
                id="login-name"
                type="text"
                className="form-input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Optional if returning customer"
              />
            </div>

            <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
              {busy ? 'Sending OTP...' : 'Send 6-Digit OTP'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} style={{ display: 'grid', gap: '16px' }}>
            {mode === 'sandbox' && demoOtp && (
              <div className="alert alert-info" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <div>
                  <strong style={{ display: 'block', fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                    Sandbox Mode OTP
                  </strong>
                  <span>
                    Your one-time code is <strong style={{ fontSize: '17px', letterSpacing: '0.12em', color: 'var(--color-maroon)' }}>{demoOtp}</strong>
                  </span>
                </div>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setOtp(demoOtp)}
                >
                  Fill OTP
                </button>
              </div>
            )}

            <div className="form-group">
              <label className="form-label" htmlFor="login-otp">
                Enter 6-Digit OTP sent to +91 {phone}
              </label>
              <input
                id="login-otp"
                type="text"
                required
                maxLength={6}
                inputMode="numeric"
                className="form-input"
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                placeholder="6-digit OTP"
              />
            </div>

            <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
              {busy ? 'Verifying...' : 'Verify & Sign In'}
            </button>

            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px' }}>
              <button
                type="button"
                onClick={() => {
                  setStep('phone');
                  setOtp('');
                  setDemoOtp('');
                  setError('');
                }}
                style={{ background: 'transparent', border: 'none', color: 'var(--color-maroon)', textDecoration: 'underline', padding: 0 }}
              >
                ← Change mobile number
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={(e) => void handleSendOtp(e)}
                style={{ background: 'transparent', border: 'none', color: 'var(--color-muted)', textDecoration: 'underline', padding: 0 }}
              >
                Resend OTP
              </button>
            </div>
          </form>
        )}

        <div style={{ borderTop: '1px solid var(--color-border-cream)', paddingTop: '16px', textAlign: 'center', fontSize: '13px', color: 'var(--color-muted)' }}>
          Just want to check a parcel?{' '}
          <Link href="/track-order" style={{ color: 'var(--color-maroon)', fontWeight: 600, textDecoration: 'underline' }}>
            Track Order as Guest
          </Link>
        </div>
      </div>
    </div>
  );
}
