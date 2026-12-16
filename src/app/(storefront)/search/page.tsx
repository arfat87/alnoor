import { Suspense } from 'react';
import { getDb, getPublicStoreSettings } from '@/db';
import type { CollectionRow, ProductRow } from '@/types/domain';
import {
  getCurrentWishlistProductIds,
  hydrateProductsFromDb,
} from '@/components/storefront/catalog-server';
import { SearchClient } from '@/components/storefront/SearchClient';

export const dynamic = 'force-dynamic';

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q } = await searchParams;
  const query = q?.trim().toLowerCase() || '';

  const db = getDb();
  const [settings, rows, collections, wishlistedIds] = await Promise.all([
    getPublicStoreSettings(db),
    db.all<ProductRow>(
      `SELECT * FROM products WHERE status = 'live' ORDER BY is_featured DESC, id ASC`
    ),
    db.all<CollectionRow>(
      'SELECT * FROM collections WHERE is_active = 1 ORDER BY sort_order ASC, id ASC'
    ),
    getCurrentWishlistProductIds(),
  ]);
  const hideOutOfStock = settings.hide_out_of_stock === 'true';

  let products = (await hydrateProductsFromDb(db, rows)).filter((p) => p.variants.length > 0);
  if (hideOutOfStock) {
    products = products.filter((p) => p.inStock);
  }
  if (query) {
    products = products.filter((p) =>
      [p.title, p.subtitle, p.description, p.category, p.fabric, p.work, p.colour, p.slug]
        .join(' ')
        .toLowerCase()
        .includes(query)
    );
  }

  return (
    <Suspense
      fallback={
        <div className="container" style={{ padding: '48px var(--gutter)' }}>
          Loading search…
        </div>
      }
    >
      <SearchClient
        initialProducts={products}
        collections={collections}
        initialWishlistedIds={wishlistedIds}
      />
    </Suspense>
  );
}
