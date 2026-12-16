import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getDb, getPublicStoreSettings } from '@/db';
import type { ProductRow, ReviewRow } from '@/types/domain';
import {
  getCurrentWishlistProductIds,
  hydrateProductsFromDb,
} from '@/components/storefront/catalog-server';
import { ProductDetailClient } from '@/components/storefront/ProductDetailClient';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const db = getDb();
  const row = await db.get<{
    title: string;
    subtitle: string;
    seo_title: string;
    seo_description: string;
  }>(
    `SELECT title, subtitle, seo_title, seo_description FROM products WHERE slug = ? AND status = 'live' LIMIT 1`,
    slug
  );

  if (!row) {
    return { title: 'Product Not Found' };
  }

  return {
    title: row.seo_title || row.title,
    description:
      row.seo_description ||
      `${row.subtitle} — Designed in the Pakistani style · Made in India.`,
  };
}

export default async function ProductPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const db = getDb();
  const [settings, row] = await Promise.all([
    getPublicStoreSettings(db),
    db.get<ProductRow>(
      `SELECT * FROM products WHERE slug = ? AND status = 'live' LIMIT 1`,
      slug
    ),
  ]);
  const hideOutOfStock = settings.hide_out_of_stock === 'true';

  if (!row) {
    notFound();
  }

  const [product] = await hydrateProductsFromDb(db, [row]);
  if (!product || product.variants.length === 0) {
    notFound();
  }

  const [reviews, candidateRelated, wishlistedIds] = await Promise.all([
    db.all<ReviewRow>(
      `SELECT * FROM reviews
       WHERE product_id = ? AND is_approved = 1
       ORDER BY created_at DESC, id DESC`,
      product.id
    ),
    db.all<ProductRow>(
      `SELECT * FROM products
       WHERE status = 'live' AND id != ?
       ORDER BY CASE WHEN category = ? THEN 0 ELSE 1 END, is_best_seller DESC, id ASC`,
      product.id,
      product.category
    ),
    getCurrentWishlistProductIds(),
  ]);

  const reviewCount = reviews.length;
  const ratingAvg =
    reviewCount > 0
      ? Math.round((reviews.reduce((s, r) => s + r.rating, 0) / reviewCount) * 10) / 10
      : 0;

  let relatedProducts = (await hydrateProductsFromDb(db, candidateRelated)).filter(
    (p) => p.variants.length > 0
  );
  if (hideOutOfStock) {
    relatedProducts = relatedProducts.filter((p) => p.inStock);
  }
  relatedProducts = relatedProducts.slice(0, 4);

  return (
    <ProductDetailClient
      product={product}
      reviews={reviews}
      ratingAvg={ratingAvg}
      reviewCount={reviewCount}
      relatedProducts={relatedProducts}
      whatsappNumber={settings.whatsapp_number || '919876543210'}
      initialWishlisted={wishlistedIds.includes(product.id)}
      wishlistedRelatedIds={wishlistedIds}
    />
  );
}
