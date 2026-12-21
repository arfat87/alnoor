'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useAdmin } from '@/components/admin/AdminContext';

function AdminLoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { setSession } = useAdmin();
  const nextPath = searchParams.get('next') || '/admin';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const performLogin = async (loginEmail: string, loginPassword: string) => {
    setSubmitting(true);
    setError(null);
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
      const safeNext = nextPath.startsWith('/admin') && nextPath !== '/admin/login' ? nextPath : '/admin';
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
            Sign in with your staff email and password to manage orders, GST reports, and catalog.
          </p>
        </div>

        {error && <div className="alert alert-danger">{error}</div>}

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
            <label htmlFor="admin-password" className="form-label">
              Password
            </label>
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
