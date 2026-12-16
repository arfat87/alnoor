'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

interface AccountShellProps {
  active: 'profile' | 'orders' | 'addresses';
  customerName: string;
  customerPhone: string;
  children: React.ReactNode;
}

export default function AccountShell({
  active,
  customerName,
  customerPhone,
  children,
}: AccountShellProps) {
  const router = useRouter();
  const [loggingOut, setLoggingOut] = useState(false);

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
      router.push('/account/login');
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <div className="container" style={{ paddingBlock: '44px 80px' }}>
      <div
        className="no-print"
        style={{
          marginBottom: '28px',
          paddingBottom: '18px',
          borderBottom: '1px solid var(--color-border-cream)',
          display: 'flex',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px',
          alignItems: 'flex-end',
        }}
      >
        <div>
          <p className="eyebrow">Customer Account</p>
          <h1 className="section-title" style={{ marginTop: '4px' }}>
            {customerName ? `Welcome, ${customerName}` : 'My ALNOOR Account'}
          </h1>
          <p style={{ fontSize: '14px', color: 'var(--color-muted)', marginTop: '4px' }}>
            Signed in with +91 {customerPhone}
          </p>
        </div>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          disabled={loggingOut}
          onClick={() => void handleLogout()}
        >
          {loggingOut ? 'Signing out...' : 'Sign Out'}
        </button>
      </div>

      <div className="account-layout">
        <nav className="account-nav no-print" aria-label="Account navigation">
          <Link
            href="/account"
            className={`account-nav-link ${active === 'profile' ? 'active' : ''}`}
          >
            Profile &amp; Overview
          </Link>
          <Link
            href="/account/orders"
            className={`account-nav-link ${active === 'orders' ? 'active' : ''}`}
          >
            My Orders &amp; Invoices
          </Link>
          <Link
            href="/account/addresses"
            className={`account-nav-link ${active === 'addresses' ? 'active' : ''}`}
          >
            Saved Addresses
          </Link>
          <Link href="/track-order" className="account-nav-link">
            Track Order
          </Link>
          <Link href="/returns" className="account-nav-link">
            Returns &amp; Exchanges
          </Link>
        </nav>

        <div>{children}</div>
      </div>
    </div>
  );
}
