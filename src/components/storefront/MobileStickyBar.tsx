'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { buildWhatsAppLink } from '@/lib/adapters/whatsapp';

export interface MobileStickyBarProps {
  cartCount: number;
  whatsappNumber: string;
  onOpenCart: () => void;
}

export function MobileStickyBar({
  cartCount,
  whatsappNumber,
  onOpenCart,
}: MobileStickyBarProps) {
  const pathname = usePathname();
  const waHref = buildWhatsAppLink(
    whatsappNumber,
    'Assalamu Alaikum ALNOOR! I would like help choosing an outfit.'
  );

  return (
    <nav className="mobile-sticky-bar no-print" aria-label="Mobile quick navigation">
      <Link
        href="/"
        className={`mobile-sticky-item ${pathname === '/' ? 'active' : ''}`}
      >
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
          <path d="M3 10.5L12 3l9 7.5V21a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1V10.5z" />
        </svg>
        <span>Home</span>
      </Link>

      <Link
        href="/collections/all"
        className={`mobile-sticky-item ${pathname.startsWith('/collections') ? 'active' : ''}`}
      >
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
          <rect x="3" y="3" width="7" height="7" />
          <rect x="14" y="3" width="7" height="7" />
          <rect x="3" y="14" width="7" height="7" />
          <rect x="14" y="14" width="7" height="7" />
        </svg>
        <span>Categories</span>
      </Link>

      <Link
        href="/search"
        className={`mobile-sticky-item ${pathname === '/search' ? 'active' : ''}`}
      >
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
          <circle cx="11" cy="11" r="7" />
          <path d="M20 20l-3.5-3.5" />
        </svg>
        <span>Search</span>
      </Link>

      <button
        type="button"
        className="mobile-sticky-item"
        style={{ background: 'transparent', border: 'none', padding: 0 }}
        onClick={onOpenCart}
        aria-label="Open Cart"
      >
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
          <path d="M5 8h14l-1 12H6L5 8z" />
          <path d="M9 8a3 3 0 0 1 6 0" />
        </svg>
        {cartCount > 0 && <span className="mobile-sticky-badge">{cartCount}</span>}
        <span>Cart</span>
      </button>

      <a
        href={waHref}
        target="_blank"
        rel="noopener noreferrer"
        className="mobile-sticky-item"
      >
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
          <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
        </svg>
        <span>WhatsApp</span>
      </a>
    </nav>
  );
}
