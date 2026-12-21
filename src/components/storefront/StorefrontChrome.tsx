'use client';

import { useCallback, useEffect, useState } from 'react';
import type { CartSummary } from '@/types/domain';
import { AnnouncementBar } from './AnnouncementBar';
import { CartDrawer } from './CartDrawer';
import { Footer } from './Footer';
import { Header } from './Header';
import { MobileStickyBar } from './MobileStickyBar';
import {
  ALNOOR_CART_EVENT,
  ALNOOR_WISHLIST_EVENT,
  type CartUpdatedDetail,
} from './storefront-events';

export interface StorefrontChromeProps {
  storeName?: string;
  footerTagline?: string;
  footerCopyright?: string;
  footerPaymentNote?: string;
  announcementText: string;
  announcementHref?: string;
  whatsappNumber: string;
  supportEmail: string;
  initialCartCount: number;
  initialWishlistCount: number;
  children: React.ReactNode;
}

export function StorefrontChrome({
  storeName,
  footerTagline,
  footerCopyright,
  footerPaymentNote,
  announcementText,
  announcementHref,
  whatsappNumber,
  supportEmail,
  initialCartCount,
  initialWishlistCount,
  children,
}: StorefrontChromeProps) {
  const [cartCount, setCartCount] = useState(initialCartCount);
  const [wishlistCount, setWishlistCount] = useState(initialWishlistCount);
  const [cartDrawerOpen, setCartDrawerOpen] = useState(false);
  const [cartSummary, setCartSummary] = useState<CartSummary | null>(null);
  const [cartLoading, setCartLoading] = useState(false);

  const fetchCart = useCallback(async () => {
    setCartLoading(true);
    try {
      const res = await fetch('/api/cart', { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as CartSummary;
        setCartSummary(data);
        setCartCount(data.itemCount ?? 0);
      }
    } catch {
      // ignore transient network errors
    } finally {
      setCartLoading(false);
    }
  }, []);

  const fetchWishlist = useCallback(async () => {
    try {
      const res = await fetch('/api/wishlist', { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as { productIds?: number[] };
        setWishlistCount(data.productIds?.length ?? 0);
      }
    } catch {
      // ignore transient network errors
    }
  }, []);

  useEffect(() => {
    setCartCount(initialCartCount);
  }, [initialCartCount]);

  useEffect(() => {
    setWishlistCount(initialWishlistCount);
  }, [initialWishlistCount]);

  useEffect(() => {
    const onCartEvent = (ev: Event) => {
      const custom = ev as CustomEvent<CartUpdatedDetail>;
      fetchCart();
      if (custom.detail?.openDrawer) {
        setCartDrawerOpen(true);
      }
    };
    const onWishlistEvent = () => {
      fetchWishlist();
    };
    window.addEventListener(ALNOOR_CART_EVENT, onCartEvent);
    window.addEventListener(ALNOOR_WISHLIST_EVENT, onWishlistEvent);
    return () => {
      window.removeEventListener(ALNOOR_CART_EVENT, onCartEvent);
      window.removeEventListener(ALNOOR_WISHLIST_EVENT, onWishlistEvent);
    };
  }, [fetchCart, fetchWishlist]);

  function handleOpenCart() {
    setCartDrawerOpen(true);
    fetchCart();
  }

  return (
    <div className="storefront-shell">
      <AnnouncementBar text={announcementText} href={announcementHref} />
      <Header
        cartCount={cartCount}
        wishlistCount={wishlistCount}
        onOpenCart={handleOpenCart}
      />

      <main className="storefront-main">{children}</main>

      <Footer
        storeName={storeName}
        footerTagline={footerTagline}
        footerCopyright={footerCopyright}
        footerPaymentNote={footerPaymentNote}
        whatsappNumber={whatsappNumber}
        supportEmail={supportEmail}
      />

      <MobileStickyBar
        cartCount={cartCount}
        whatsappNumber={whatsappNumber}
        onOpenCart={handleOpenCart}
      />

      <CartDrawer
        open={cartDrawerOpen}
        onClose={() => setCartDrawerOpen(false)}
        cart={cartSummary}
        loading={cartLoading}
        onCartChanged={(updated) => {
          setCartSummary(updated);
          setCartCount(updated.itemCount ?? 0);
        }}
      />
    </div>
  );
}
