import '@/styles/storefront.css';
import { getDb } from '@/db';
import { getCartToken } from '@/lib/auth';
import {
  getCachedPublicStoreSettings,
  getCurrentWishlistProductIds,
} from '@/components/storefront/catalog-server';
import { StorefrontChrome } from '@/components/storefront/StorefrontChrome';

export const dynamic = 'force-dynamic';

export default async function StorefrontLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const db = getDb();

  const [settings, announcementRow, cartToken, wishlistIds] = await Promise.all([
    getCachedPublicStoreSettings(),
    db.get<{ body_json: string }>(
      `SELECT body_json FROM content_blocks WHERE key = 'announcement_bar' LIMIT 1`
    ),
    getCartToken(),
    getCurrentWishlistProductIds(),
  ]);

  let announcementText =
    'Free shipping above ₹1,499 · Extra 5% off on Prepaid UPI/Card · Cash on Delivery available';
  let announcementHref = '/collections/all';

  if (announcementRow?.body_json) {
    try {
      const parsed = JSON.parse(announcementRow.body_json) as {
        text?: string;
        href?: string;
      };
      if (parsed.text) announcementText = parsed.text;
      if (parsed.href) announcementHref = parsed.href;
    } catch {
      // fallback to defaults
    }
  }

  let initialCartCount = 0;
  if (cartToken) {
    const row = await db.get<{ qty: number }>(
      `SELECT COALESCE(SUM(ci.quantity), 0) AS qty
       FROM cart_items ci
       JOIN carts c ON c.id = ci.cart_id
       WHERE c.token = ?`,
      cartToken
    );
    initialCartCount = Number(row?.qty ?? 0);
  }

  return (
    <StorefrontChrome
      storeName={settings.store_name || 'ALNOOR'}
      footerTagline={settings.footer_tagline}
      footerCopyright={settings.footer_copyright}
      footerPaymentNote={settings.footer_payment_note}
      announcementText={announcementText}
      announcementHref={announcementHref}
      whatsappNumber={settings.whatsapp_number || '919876543210'}
      supportEmail={settings.support_email || 'care@alnoorindia.in'}
      initialCartCount={initialCartCount}
      initialWishlistCount={wishlistIds.length}
    >
      {children}
    </StorefrontChrome>
  );
}
