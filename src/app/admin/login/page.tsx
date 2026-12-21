'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAdmin } from '@/components/admin/AdminContext';

type LoginMode = 'login' | 'forgot_request' | 'forgot_reset';

function AdminLoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { setSession } = useAdmin();
  const nextPath = searchParams.get('next') || '/admin';

  const [mode, setMode] = useState<LoginMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [sandboxCode, setSandboxCode] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const performLogin = async (loginEmail: string, loginPassword: string) => {
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch('/api/admin/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Invalid credentials');
        return;
      }
      setSession(data.staff, data.permissions || []);
      const safeNext =
        nextPath.startsWith('/admin') && nextPath !== '/admin/login' ? nextPath : '/admin';
      router.replace(safeNext);
    } catch {
      setError('Network error while signing in');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await performLogin(email, password);
  };

  const handleRequestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setNotice(null);
    setSandboxCode(null);
    try {
      const res = await fetch('/api/admin/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not send reset code');
        return;
      }
      setNotice(data.message || 'Reset code sent. Check your email.');
      if (data.sandboxCode) {
        setSandboxCode(String(data.sandboxCode));
      }
      setMode('forgot_reset');
    } catch {
      setError('Network error while requesting reset code');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/admin/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          code: resetCode.trim(),
          newPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not reset password');
        return;
      }
      setPassword('');
      setResetCode('');
      setNewPassword('');
      setConfirmPassword('');
      setSandboxCode(null);
      setNotice(data.message || 'Password updated! Please sign in with your new password.');
      setMode('login');
    } catch {
      setError('Network error while resetting password');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="admin-login-shell">
      <div className="admin-login-card" style={{ maxWidth: 520 }}>
        <div style={{ textAlign: 'center', display: 'grid', gap: 6 }}>
          <div
            style={{
              fontFamily: 'var(--font-display)',
              fontSize: 34,
              fontWeight: 700,
              letterSpacing: '0.22em',
              color: 'var(--color-maroon)',
              lineHeight: 1,
            }}
          >
            ALNOOR
          </div>
          <div className="eyebrow" style={{ fontSize: 11 }}>
            Admin & Atelier Backoffice
          </div>
          <p style={{ fontSize: 13, color: 'var(--color-muted)' }}>
            {mode === 'login'
              ? 'Sign in with your staff email and password to manage orders, GST reports, and catalog.'
              : mode === 'forgot_request'
                ? 'Enter your registered staff email to receive a 6-digit password reset code.'
                : 'Enter the 6-digit reset code and choose a new password for your staff account.'}
          </p>
        </div>

        {error && <div className="alert alert-danger">{error}</div>}
        {notice && (
          <div
            className="alert"
            style={{
              background: '#EEF6EE',
              border: '1px solid #B7D8B7',
              color: '#1E4620',
            }}
          >
            {notice}
          </div>
        )}
        {sandboxCode && mode === 'forgot_reset' && (
          <div
            className="alert"
            style={{
              background: '#FDF7EA',
              border: '1px solid #D9B77A',
              color: '#5B1A2B',
              textAlign: 'center',
            }}
          >
            Reset Code: <strong style={{ letterSpacing: '0.18em', fontSize: 16 }}>{sandboxCode}</strong>
          </div>
        )}

        {mode === 'login' && (
          <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 14 }}>
            <div className="form-group">
              <label htmlFor="admin-email" className="form-label">
                Staff Email
              </label>
              <input
                id="admin-email"
                type="email"
                required
                className="form-input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="staff@alnoorindia.in"
              />
            </div>

            <div className="form-group">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label htmlFor="admin-password" className="form-label" style={{ marginBottom: 0 }}>
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setNotice(null);
                    setSandboxCode(null);
                    setMode('forgot_request');
                  }}
                  style={{
                    background: 'none',
                    border: 'none',
                    padding: 0,
                    fontSize: 12,
                    color: 'var(--color-maroon)',
                    textDecoration: 'underline',
                    cursor: 'pointer',
                  }}
                >
                  Forgot password?
                </button>
              </div>
              <input
                id="admin-password"
                type="password"
                required
                className="form-input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
              />
            </div>

            <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
              {submitting ? 'Signing In...' : 'Sign In to Admin Panel'}
            </button>
          </form>
        )}

        {mode === 'forgot_request' && (
          <form onSubmit={handleRequestReset} style={{ display: 'grid', gap: 14 }}>
            <div className="form-group">
              <label htmlFor="reset-email" className="form-label">
                Registered Staff Email
              </label>
              <input
                id="reset-email"
                type="email"
                required
                className="form-input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="owner@alnoorindia.in"
              />
            </div>

            <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
              {submitting ? 'Sending Code...' : 'Send 6-Digit Reset Code'}
            </button>

            <button
              type="button"
              className="btn btn-ghost btn-block"
              onClick={() => {
                setError(null);
                setNotice(null);
                setMode('login');
              }}
            >
              ← Back to Sign In
            </button>
          </form>
        )}

        {mode === 'forgot_reset' && (
          <form onSubmit={handleResetPassword} style={{ display: 'grid', gap: 14 }}>
            <div className="form-group">
              <label htmlFor="reset-code" className="form-label">
                6-Digit Reset Code
              </label>
              <input
                id="reset-code"
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                className="form-input"
                value={resetCode}
                onChange={(e) => setResetCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="Enter 6-digit code"
              />
            </div>

            <div className="form-group">
              <label htmlFor="new-password" className="form-label">
                New Password
              </label>
              <input
                id="new-password"
                type="password"
                minLength={8}
                required
                className="form-input"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimum 8 characters"
              />
            </div>

            <div className="form-group">
              <label htmlFor="confirm-password" className="form-label">
                Confirm New Password
              </label>
              <input
                id="confirm-password"
                type="password"
                minLength={8}
                required
                className="form-input"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter new password"
              />
            </div>

            <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
              {submitting ? 'Updating Password...' : 'Reset Password'}
            </button>

            <button
              type="button"
              className="btn btn-ghost btn-block"
              onClick={() => {
                setError(null);
                setNotice(null);
                setMode('forgot_request');
              }}
            >
              Resend Code
            </button>
          </form>
        )}

        <div style={{ textAlign: 'center', fontSize: 13 }}>
          <Link href="/" style={{ color: 'var(--color-maroon)', textDecoration: 'underline' }}>
            ← Back to ALNOOR Storefront
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function AdminLoginPage() {
  return (
    <Suspense
      fallback={
        <div className="admin-login-shell">
          <div className="surface-card">Loading login...</div>
        </div>
      }
    >
      <AdminLoginForm />
    </Suspense>
  );
}
