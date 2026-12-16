import { NextResponse } from 'next/server';
import { getDb, getPublicStoreSettings } from '@/db';
import { handleApiError } from '@/lib/rbac';
import type {
  BlogPostRow,
  CollectionRow,
  ContentBlockRow,
  ReviewRow,
} from '@/types/domain';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const db = getDb();
    const [settings, blockRows, blogPosts, collections, featuredReviews] =
      await Promise.all([
        getPublicStoreSettings(db),
        db.all<ContentBlockRow>(
          'SELECT key, title, body_json, updated_at FROM content_blocks ORDER BY key ASC'
        ),
        db.all<
          Pick<
            BlogPostRow,
            'id' | 'slug' | 'title' | 'excerpt' | 'cover_url' | 'tag' | 'published_at'
          >
        >(
          `SELECT id, slug, title, excerpt, cover_url, tag, published_at
           FROM blog_posts
           WHERE is_published = 1
           ORDER BY published_at DESC, id DESC`
        ),
        db.all<CollectionRow>(
          `SELECT * FROM collections
           WHERE is_active = 1
           ORDER BY sort_order ASC, id ASC`
        ),
        db.all<ReviewRow & { product_title: string; product_slug: string }>(
          `SELECT r.*, p.title AS product_title, p.slug AS product_slug
           FROM reviews r
           JOIN products p ON p.id = r.product_id
           WHERE r.is_approved = 1 AND r.is_featured_home = 1 AND p.status = 'live'
           ORDER BY r.created_at DESC, r.id DESC`
        ),
      ]);

    const blocks: Record<
      string,
      { key: string; title: string; body: Record<string, unknown>; updatedAt: string }
    > = {};

    for (const row of blockRows) {
      let parsedBody: Record<string, unknown> = {};
      try {
        parsedBody = JSON.parse(row.body_json || '{}') as Record<string, unknown>;
      } catch {
        parsedBody = {};
      }
      blocks[row.key] = {
        key: row.key,
        title: row.title,
        body: parsedBody,
        updatedAt: row.updated_at,
      };
    }

    return NextResponse.json({
      settings,
      blocks,
      blogPosts,
      collections,
      featuredReviews,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
