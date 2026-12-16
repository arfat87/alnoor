import type { MetadataRoute } from 'next';
import { getDb } from '@/db';

export const dynamic = 'force-dynamic';

const STATIC_ROUTES: Array<{
  path: string;
  changeFrequency: MetadataRoute.Sitemap[number]['changeFrequency'];
  priority: number;
}> = [
  { path: '/', changeFrequency: 'daily', priority: 1.0 },
  { path: '/collections/all', changeFrequency: 'daily', priority: 0.9 },
  { path: '/blog', changeFrequency: 'weekly', priority: 0.7 },
  { path: '/about', changeFrequency: 'monthly', priority: 0.6 },
  { path: '/fabric-care', changeFrequency: 'monthly', priority: 0.5 },
  { path: '/size-guide', changeFrequency: 'monthly', priority: 0.5 },
  { path: '/shipping-policy', changeFrequency: 'monthly', priority: 0.5 },
  { path: '/returns', changeFrequency: 'monthly', priority: 0.5 },
  { path: '/faq', changeFrequency: 'monthly', priority: 0.5 },
  { path: '/contact', changeFrequency: 'monthly', priority: 0.5 },
  { path: '/track-order', changeFrequency: 'monthly', priority: 0.4 },
  { path: '/privacy', changeFrequency: 'yearly', priority: 0.3 },
  { path: '/terms', changeFrequency: 'yearly', priority: 0.3 },
];

function safeDate(value?: string | null): Date {
  if (!value) return new Date();
  const dt = new Date(value);
  return Number.isNaN(dt.getTime()) ? new Date() : dt;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = (
    process.env.NEXT_PUBLIC_SITE_URL?.trim() || 'https://alnoorindia.in'
  ).replace(/\/+$/, '');

  const now = new Date();
  const entries: MetadataRoute.Sitemap = STATIC_ROUTES.map((route) => ({
    url: `${siteUrl}${route.path}`,
    lastModified: now,
    changeFrequency: route.changeFrequency,
    priority: route.priority,
  }));

  try {
    const db = getDb();

    const [collections, products, posts] = await Promise.all([
      db.all<{ slug: string; created_at: string }>(
        `SELECT slug, created_at
         FROM collections
         WHERE is_active = 1
         ORDER BY sort_order ASC, id ASC`
      ),
      db.all<{ slug: string; updated_at: string; created_at: string }>(
        `SELECT slug, updated_at, created_at
         FROM products
         WHERE status = 'live'
         ORDER BY id ASC`
      ),
      db.all<{ slug: string; published_at: string; created_at: string }>(
        `SELECT slug, published_at, created_at
         FROM blog_posts
         WHERE is_published = 1
         ORDER BY published_at DESC, id DESC`
      ),
    ]);

    for (const col of collections) {
      entries.push({
        url: `${siteUrl}/collections/${encodeURIComponent(col.slug)}`,
        lastModified: safeDate(col.created_at),
        changeFrequency: 'weekly',
        priority: 0.85,
      });
    }

    for (const product of products) {
      entries.push({
        url: `${siteUrl}/products/${encodeURIComponent(product.slug)}`,
        lastModified: safeDate(product.updated_at || product.created_at),
        changeFrequency: 'weekly',
        priority: 0.8,
      });
    }

    for (const post of posts) {
      entries.push({
        url: `${siteUrl}/blog/${encodeURIComponent(post.slug)}`,
        lastModified: safeDate(post.published_at || post.created_at),
        changeFrequency: 'monthly',
        priority: 0.65,
      });
    }
  } catch {
    // Return static routes if DB is unavailable during static analysis/build
  }

  return entries;
}
