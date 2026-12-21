import '@/styles/storefront.css';
import { getDb, getPublicStoreSettings } from '@/db';
import { getCartToken, getCurrentCustomer, getWishlistToken } from '@/lib/auth';
import { StorefrontChrome } from '@/components/storefront/StorefrontChrome';

export const dynamic = 'force-dynamic';

export default async function StorefrontLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const db = getDb();
  const [settings, announcementRow] = await Promise.all([
    getPublicStoreSettings(db),
    db.get<{ body_json: string }>(
      `SELECT body_json FROM content_blocks WHERE key = 'announcement_bar' LIMIT 1`
    ),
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
  const cartToken = await getCartToken();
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

  let initialWishlistCount = 0;
  const wishlistToken = await getWishlistToken();
  const customer = await getCurrentCustomer();
  if (wishlistToken && customer) {
    const row = await db.get<{ cnt: number }>(
      `SELECT COUNT(DISTINCT w.product_id) AS cnt
       FROM wishlist_items w
       JOIN products p ON p.id = w.product_id
       WHERE (w.visitor_token = ? OR w.customer_id = ?) AND p.status = 'live'`,
      wishlistToken,
      customer.id
    );
    initialWishlistCount = Number(row?.cnt ?? 0);
  } else if (wishlistToken) {
    const row = await db.get<{ cnt: number }>(
      `SELECT COUNT(DISTINCT w.product_id) AS cnt
       FROM wishlist_items w
       JOIN products p ON p.id = w.product_id
       WHERE w.visitor_token = ? AND p.status = 'live'`,
      wishlistToken
    );
    initialWishlistCount = Number(row?.cnt ?? 0);
  } else if (customer) {
    const row = await db.get<{ cnt: number }>(
      `SELECT COUNT(DISTINCT w.product_id) AS cnt
       FROM wishlist_items w
       JOIN products p ON p.id = w.product_id
       WHERE w.customer_id = ? AND p.status = 'live'`,
      customer.id
    );
    initialWishlistCount = Number(row?.cnt ?? 0);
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
      initialWishlistCount={initialWishlistCount}
    >
      {children}
    </StorefrontChrome>
  );
}
