import { getDb } from '@/db';
import { getCurrentCustomer, getWishlistToken } from '@/lib/auth';
import type { ProductRow, ProductWithDetails } from '@/types/domain';
import { hydrateProductsFromDb } from '@/components/storefront/catalog-server';
import { WishlistClient } from '@/components/storefront/WishlistClient';

export const dynamic = 'force-dynamic';

export default async function WishlistPage() {
  const db = getDb();
  const visitorToken = await getWishlistToken();
  const customer = await getCurrentCustomer();

  let rows: ProductRow[] = [];
  if (visitorToken && customer) {
    rows = await db.all<ProductRow>(
      `SELECT p.*
       FROM products p
       JOIN (
         SELECT product_id, MAX(id) AS latest_id
         FROM wishlist_items
         WHERE visitor_token = ? OR customer_id = ?
         GROUP BY product_id
       ) w ON w.product_id = p.id
       WHERE p.status = 'live'
       ORDER BY w.latest_id DESC`,
      visitorToken,
      customer.id
    );
  } else if (visitorToken) {
    rows = await db.all<ProductRow>(
      `SELECT p.*
       FROM products p
       JOIN (
         SELECT product_id, MAX(id) AS latest_id
         FROM wishlist_items
         WHERE visitor_token = ?
         GROUP BY product_id
       ) w ON w.product_id = p.id
       WHERE p.status = 'live'
       ORDER BY w.latest_id DESC`,
      visitorToken
    );
  } else if (customer) {
    rows = await db.all<ProductRow>(
      `SELECT p.*
       FROM products p
       JOIN (
         SELECT product_id, MAX(id) AS latest_id
         FROM wishlist_items
         WHERE customer_id = ?
         GROUP BY product_id
       ) w ON w.product_id = p.id
       WHERE p.status = 'live'
       ORDER BY w.latest_id DESC`,
      customer.id
    );
  }

  const items: ProductWithDetails[] = await hydrateProductsFromDb(db, rows);

  return <WishlistClient initialItems={items} />;
}
