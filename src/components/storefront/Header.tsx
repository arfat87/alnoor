'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { PwaInstallButton } from './PwaInstallButton';

export interface HeaderProps {
  cartCount: number;
  wishlistCount: number;
  onOpenCart: () => void;
}

const WOMEN_DROPDOWN_LINKS = [
  { label: 'Winter Khaddar', href: '/collections/winter-khaddar' },
  { label: 'Chiffon & Formals', href: '/collections/chiffon-formals' },
  { label: 'Cotton & Lawn', href: '/collections/cotton-lawn' },
  { label: 'Kurti Sets', href: '/collections/kurti-sets' },
  { label: 'Shawls & Dupattas', href: '/collections/shawls-dupattas' },
];

export function Header({ cartCount, wishlistCount, onOpenCart }: HeaderProps) {
  const pathname = usePathname();
  const [womenOpen, setWomenOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <>
      <header className="storefront-header no-print">
        <div className="header-inner">
          <div className="header-left">
            <button
              type="button"
              className="mobile-menu-btn"
              aria-label="Open menu"
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen(true)}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <path d="M3 6h18M3 12h18M3 18h18" />
              </svg>
            </button>
            <Link href="/" className="wordmark">
              ALNOOR
            </Link>
          </div>

          <nav className="header-nav" aria-label="Main navigation">
            <Link
              href="/collections/new-arrivals"
              className={`header-nav-link ${pathname === '/collections/new-arrivals' ? 'active' : ''}`}
            >
              New Arrivals
            </Link>
            <Link
              href="/collections/winter"
              className={`header-nav-link ${pathname === '/collections/winter' ? 'active' : ''}`}
            >
              Winter
            </Link>

            <div
              className="nav-dropdown"
              onMouseEnter={() => setWomenOpen(true)}
              onMouseLeave={() => setWomenOpen(false)}
            >
              <button
                type="button"
                className="nav-dropdown-trigger"
                aria-expanded={womenOpen}
                aria-haspopup="true"
                onClick={() => setWomenOpen((v) => !v)}
              >
                <span>Women</span>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M6 9l6 6 6-6" />
                </svg>
              </button>

              {womenOpen && (
                <div className="nav-dropdown-menu" role="menu">
                  {WOMEN_DROPDOWN_LINKS.map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      className="nav-dropdown-item"
                      role="menuitem"
                      onClick={() => setWomenOpen(false)}
                    >
                      <span>{item.label}</span>
                      <span aria-hidden="true">→</span>
                    </Link>
                  ))}
                  <Link
                    href="/collections/all"
                    className="nav-dropdown-item"
                    role="menuitem"
                    style={{
                      borderTop: '1px solid var(--color-border-cream)',
                      fontWeight: 600,
                      color: 'var(--color-maroon)',
                    }}
                    onClick={() => setWomenOpen(false)}
                  >
                    <span>Shop All Collections</span>
                    <span aria-hidden="true">→</span>
                  </Link>
                </div>
              )}
            </div>

            <Link
              href="/collections/men"
              className={`header-nav-link ${pathname === '/collections/men' ? 'active' : ''}`}
            >
              Men
            </Link>
            <Link
              href="/collections/kids"
              className={`header-nav-link ${pathname === '/collections/kids' ? 'active' : ''}`}
            >
              Kids
            </Link>
            <Link
              href="/collections/unstitched"
              className={`header-nav-link ${pathname === '/collections/unstitched' ? 'active' : ''}`}
            >
              Unstitched
            </Link>
            <Link
              href="/collections/sale"
              className={`header-nav-link ${pathname === '/collections/sale' ? 'active' : ''}`}
            >
              Sale
            </Link>
          </nav>

          <div className="header-icons">
            <PwaInstallButton />
            <Link href="/search" className="icon-btn" aria-label="Search">
              <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
                <circle cx="11" cy="11" r="7" />
                <path d="M20 20l-3.5-3.5" />
              </svg>
            </Link>

            <Link href="/account" className="icon-btn" aria-label="Account">
              <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                <path d="M20 21a8 8 0 0 0-16 0" />
                <circle cx="12" cy="7" r="4" />
              </svg>
            </Link>

            <Link href="/wishlist" className="icon-btn" aria-label="Wishlist">
              <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
              </svg>
              {wishlistCount > 0 && (
                <span className="icon-badge" data-testid="wishlist-badge">
                  {wishlistCount}
                </span>
              )}
            </Link>

            <button
              type="button"
              className="icon-btn"
              aria-label="Open Cart"
              data-testid="header-cart-btn"
              onClick={onOpenCart}
            >
              <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                <path d="M5 8h14l-1 12H6L5 8z" />
                <path d="M9 8a3 3 0 0 1 6 0" />
              </svg>
              <span className="icon-badge" data-testid="cart-badge">
                {cartCount}
              </span>
            </button>
          </div>
        </div>
      </header>

      {mobileMenuOpen && (
        <div
          className="drawer-backdrop no-print"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileMenuOpen(false);
          }}
        >
          <div className="mobile-drawer">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span className="wordmark" style={{ fontSize: 26 }}>
                ALNOOR
              </span>
              <button
                type="button"
                className="icon-btn"
                aria-label="Close menu"
                onClick={() => setMobileMenuOpen(false)}
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <path d="M18 6L6 18M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="mobile-drawer-links">
              <Link href="/collections/new-arrivals" className="mobile-drawer-link" onClick={() => setMobileMenuOpen(false)}>
                <span>New Arrivals</span><span>→</span>
              </Link>
              <Link href="/collections/winter" className="mobile-drawer-link" onClick={() => setMobileMenuOpen(false)}>
                <span>Winter Edit</span><span>→</span>
              </Link>
              {WOMEN_DROPDOWN_LINKS.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="mobile-drawer-link"
                  style={{ paddingLeft: 14, color: 'var(--color-muted)' }}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  <span>{item.label}</span><span>→</span>
                </Link>
              ))}
              <Link href="/collections/men" className="mobile-drawer-link" onClick={() => setMobileMenuOpen(false)}>
                <span>Men</span><span>→</span>
              </Link>
              <Link href="/collections/kids" className="mobile-drawer-link" onClick={() => setMobileMenuOpen(false)}>
                <span>Kids</span><span>→</span>
              </Link>
              <Link href="/collections/unstitched" className="mobile-drawer-link" onClick={() => setMobileMenuOpen(false)}>
                <span>Unstitched</span><span>→</span>
              </Link>
              <Link href="/collections/sale" className="mobile-drawer-link" onClick={() => setMobileMenuOpen(false)}>
                <span>Sale</span><span>→</span>
              </Link>
              <Link href="/collections/all" className="mobile-drawer-link" onClick={() => setMobileMenuOpen(false)}>
                <span>Shop All</span><span>→</span>
              </Link>
              <Link href="/track-order" className="mobile-drawer-link" onClick={() => setMobileMenuOpen(false)}>
                <span>Track Order</span><span>→</span>
              </Link>
              <Link href="/size-guide" className="mobile-drawer-link" onClick={() => setMobileMenuOpen(false)}>
                <span>Size Guide</span><span>→</span>
              </Link>
              <Link href="/account" className="mobile-drawer-link" onClick={() => setMobileMenuOpen(false)}>
                <span>My Account</span><span>→</span>
              </Link>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
