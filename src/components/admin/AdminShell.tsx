'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAdmin } from '@/components/admin/AdminContext';
import type { Permission } from '@/types/domain';

interface NavItem {
  label: string;
  href: string;
  matchPrefix?: boolean;
  requiredAny: readonly Permission[];
}

interface NavGroup {
  heading: string;
  items: readonly NavItem[];
}

const ADMIN_NAV_GROUPS: readonly NavGroup[] = [
  {
    heading: 'Overview',
    items: [
      { label: 'Dashboard', href: '/admin', requiredAny: ['dashboard:read'] },
    ],
  },
  {
    heading: 'Fulfilment',
    items: [
      { label: 'All Orders', href: '/admin/orders', matchPrefix: true, requiredAny: ['orders:read'] },
      { label: 'Abandoned Carts', href: '/admin/orders/abandoned', requiredAny: ['orders:read'] },
      { label: 'Returns & QC', href: '/admin/orders/returns', requiredAny: ['returns:manage', 'orders:read'] },
    ],
  },
  {
    heading: 'Catalog & Stock',
    items: [
      { label: 'Products', href: '/admin/products', matchPrefix: true, requiredAny: ['products:read', 'products:write'] },
      { label: 'Collections', href: '/admin/collections', requiredAny: ['collections:write', 'products:read'] },
      { label: 'Inventory', href: '/admin/inventory', requiredAny: ['inventory:write', 'products:read'] },
    ],
  },
  {
    heading: 'Customers & Growth',
    items: [
      { label: 'Customers', href: '/admin/customers', matchPrefix: true, requiredAny: ['customers:read'] },
      { label: 'Discounts & Offers', href: '/admin/discounts', requiredAny: ['discounts:write'] },
      { label: 'Reviews & Inquiries', href: '/admin/reviews', requiredAny: ['reviews:moderate', 'orders:read'] },
      { label: 'Content & Blog', href: '/admin/content', requiredAny: ['content:write'] },
      { label: 'Marketing & Feeds', href: '/admin/marketing', requiredAny: ['marketing:write'] },
    ],
  },
  {
    heading: 'Finance & Config',
    items: [
      { label: 'Reports & GST', href: '/admin/reports', requiredAny: ['reports:sales', 'reports:gst'] },
      { label: 'Shipping & Pincodes', href: '/admin/shipping', requiredAny: ['shipping:write'] },
      { label: 'Payments & Ledger', href: '/admin/payments', requiredAny: ['payments:write'] },
      { label: 'Store Settings', href: '/admin/settings', requiredAny: ['settings:write'] },
      { label: 'Staff & RBAC', href: '/admin/staff', requiredAny: ['staff:manage'] },
    ],
  },
];

export function AccessDeniedCard({
  title = 'Access Restricted (403)',
  message = 'Your staff role does not have permission to view or modify this module.',
}: {
  title?: string;
  message?: string;
}) {
  const { staff } = useAdmin();
  return (
    <div className="surface-card" style={{ maxWidth: 640 }}>
      <div className="eyebrow" style={{ marginBottom: 8 }}>
        RBAC Protection
      </div>
      <h2 className="font-display" style={{ fontSize: 30, color: 'var(--color-maroon)', marginBottom: 10 }}>
        {title}
      </h2>
      <p style={{ color: 'var(--color-muted)', marginBottom: 16 }}>
        {message}
        {staff ? ` Signed in as ${staff.name} (${staff.role}).` : ''}
      </p>
      <Link href="/admin" className="btn btn-primary btn-sm">
        Return to Dashboard
      </Link>
    </div>
  );
}

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { staff, loading, logout, can } = useAdmin();
  const [mobileOpen, setMobileOpen] = useState(false);

  if (pathname === '/admin/login') {
    return <>{children}</>;
  }

  if (loading && !staff) {
    return (
      <div className="admin-login-shell">
        <div className="surface-card" style={{ minWidth: 320, textAlign: 'center' }}>
          <div className="eyebrow">ALNOOR Backoffice</div>
          <p style={{ marginTop: 8, color: 'var(--color-muted)' }}>Verifying staff session...</p>
        </div>
      </div>
    );
  }

  if (!staff) {
    return (
      <div className="admin-login-shell">
        <div className="surface-card" style={{ minWidth: 320, textAlign: 'center', display: 'grid', gap: 12 }}>
          <div className="eyebrow">ALNOOR Backoffice</div>
          <p style={{ color: 'var(--color-muted)' }}>Redirecting to staff login...</p>
          <Link href="/admin/login" className="btn btn-primary btn-sm">
            Go to Admin Login
          </Link>
        </div>
      </div>
    );
  }

  const isActiveLink = (item: NavItem) => {
    if (item.href === '/admin') return pathname === '/admin';
    if (item.href === '/admin/orders') {
      return (
        pathname === '/admin/orders' ||
        (pathname.startsWith('/admin/orders/') &&
          !pathname.startsWith('/admin/orders/abandoned') &&
          !pathname.startsWith('/admin/orders/returns'))
      );
    }
    if (item.matchPrefix) {
      return pathname === item.href || pathname.startsWith(`${item.href}/`);
    }
    return pathname === item.href;
  };

  return (
    <div className="admin-shell">
      <div
        className={`admin-drawer-overlay ${mobileOpen ? 'open' : ''}`}
        onClick={() => setMobileOpen(false)}
        aria-hidden="true"
      />

      <aside className={`admin-sidebar ${mobileOpen ? 'open' : ''}`} aria-label="Admin navigation">
        <div className="admin-sidebar-header">
          <div>
            <Link href="/admin" className="admin-brand" onClick={() => setMobileOpen(false)}>
              ALNOOR
            </Link>
            <div className="admin-brand-sub">Atelier Backoffice</div>
          </div>
          <button
            type="button"
            className="admin-mobile-toggle"
            style={{ color: 'var(--color-cream)', borderColor: 'var(--color-border-footer)' }}
            onClick={() => setMobileOpen(false)}
            aria-label="Close sidebar"
          >
            ✕
          </button>
        </div>

        <nav className="admin-nav">
          {ADMIN_NAV_GROUPS.map((group) => {
            const visibleItems = group.items.filter((item) => can(item.requiredAny));
            if (visibleItems.length === 0) return null;
            return (
              <div key={group.heading} style={{ marginBottom: 8 }}>
                <div
                  style={{
                    padding: '8px 20px 4px',
                    fontSize: 10,
                    fontWeight: 600,
                    letterSpacing: '0.14em',
                    textTransform: 'uppercase',
                    color: 'var(--color-gold-light)',
                    opacity: 0.78,
                  }}
                >
                  {group.heading}
                </div>
                {visibleItems.map((item) => {
                  const active = isActiveLink(item);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`admin-nav-link ${active ? 'active' : ''}`}
                      onClick={() => setMobileOpen(false)}
                    >
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            );
          })}
        </nav>

        <div className="admin-sidebar-footer">
          <div>
            <div style={{ fontWeight: 600, color: 'var(--color-cream)' }}>{staff.name}</div>
            <div style={{ fontSize: 12, color: 'var(--color-gold-light)' }}>{staff.role}</div>
            <div style={{ fontSize: 11, color: 'var(--color-soft-sand)', opacity: 0.8 }}>{staff.email}</div>
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
            <Link
              href="/"
              className="btn btn-gold btn-sm"
              style={{ flex: 1, minHeight: 34, padding: '0 10px', fontSize: 12 }}
            >
              Storefront
            </Link>
            <button
              type="button"
              onClick={() => void logout()}
              className="btn btn-ghost btn-sm"
              style={{
                flex: 1,
                minHeight: 34,
                padding: '0 10px',
                fontSize: 12,
                background: 'transparent',
                color: 'var(--color-soft-sand)',
                borderColor: 'var(--color-border-footer)',
              }}
            >
              Sign Out
            </button>
          </div>
        </div>
      </aside>

      <div className="admin-main">
        <header className="admin-topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <button
              type="button"
              className="admin-mobile-toggle"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
            >
              ☰
            </button>
            <div>
              <span className="eyebrow" style={{ fontSize: 11 }}>
                ALNOOR India · Designed in the Pakistani style · Made in India
              </span>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <span className="badge badge-gold">{staff.role}</span>
            <Link href="/admin/orders" className="btn btn-ghost btn-sm">
              Orders Queue
            </Link>
          </div>
        </header>

        <main className="admin-content">{children}</main>
      </div>
    </div>
  );
}
