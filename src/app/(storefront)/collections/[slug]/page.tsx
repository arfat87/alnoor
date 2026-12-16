import { Suspense } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  getCollectionWithProducts,
  getCurrentWishlistProductIds,
} from '@/components/storefront/catalog-server';
import { CatalogBrowser } from '@/components/storefront/CatalogBrowser';

export const dynamic = 'force-dynamic';

export default async function CollectionSlugPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const data = await getCollectionWithProducts(slug);

  if (!data) {
    notFound();
  }

  const wishlistedIds = await getCurrentWishlistProductIds();

  return (
    <>
      <section
        className="collection-hero"
        style={{ backgroundColor: data.collection.swatch_hex || 'var(--color-surface)' }}
      >
        <div className="container">
          <p style={{ fontSize: 13, color: 'var(--color-muted)', marginBottom: 10 }}>
            <Link href="/">Home</Link> / <Link href="/collections/all">Collections</Link> /{' '}
            <span>{data.collection.name}</span>
          </p>
          <p className="eyebrow">Curated Edit</p>
          <h1 className="section-title" style={{ marginTop: 8 }}>
            {data.collection.name}
          </h1>
          {data.collection.description && (
            <p style={{ marginTop: 10, maxWidth: 640, color: 'var(--color-ink)', fontSize: 16 }}>
              {data.collection.description}
            </p>
          )}
        </div>
      </section>

      <Suspense
        fallback={
          <div className="container" style={{ padding: '48px var(--gutter)' }}>
            Loading {data.collection.name}…
          </div>
        }
      >
        <CatalogBrowser
          collectionSlug={data.collection.slug}
          initialProducts={data.products}
          initialWishlistedIds={wishlistedIds}
        />
      </Suspense>
    </>
  );
}
