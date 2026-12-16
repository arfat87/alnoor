import { Suspense } from 'react';
import Link from 'next/link';
import {
  getCollectionWithProducts,
  getCurrentWishlistProductIds,
} from '@/components/storefront/catalog-server';
import { CatalogBrowser } from '@/components/storefront/CatalogBrowser';

export const dynamic = 'force-dynamic';

export default async function AllCollectionsPage() {
  const [data, wishlistedIds] = await Promise.all([
    getCollectionWithProducts('all'),
    getCurrentWishlistProductIds(),
  ]);
  const products = data?.products ?? [];

  return (
    <>
      <section className="collection-hero">
        <div className="container">
          <p style={{ fontSize: 13, color: 'var(--color-muted)', marginBottom: 10 }}>
            <Link href="/">Home</Link> / <span>Shop All</span>
          </p>
          <p className="eyebrow">ALNOOR Complete Catalogue</p>
          <h1 className="section-title" style={{ marginTop: 8 }}>
            Shop All Collections
          </h1>
          <p style={{ marginTop: 10, maxWidth: 660, color: 'var(--color-muted)', fontSize: 16 }}>
            Pakistani-style khaddar, chiffon formals, Swiss cotton lawn, stitched kurti sets,
            jamawar shawls, men and kids wear — designed in the Pakistani style, made in India.
          </p>
        </div>
      </section>

      <Suspense
        fallback={
          <div className="container" style={{ padding: '48px var(--gutter)' }}>
            Loading collection…
          </div>
        }
      >
        <CatalogBrowser
          collectionSlug="all"
          initialProducts={products}
          initialWishlistedIds={wishlistedIds}
        />
      </Suspense>
    </>
  );
}
