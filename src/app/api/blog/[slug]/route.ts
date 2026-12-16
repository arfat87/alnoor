import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/db';
import { ApiError, handleApiError } from '@/lib/rbac';
import type { BlogPostRow } from '@/types/domain';

export const dynamic = 'force-dynamic';

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const db = getDb();

    const post = await db.get<BlogPostRow>(
      `SELECT * FROM blog_posts
       WHERE slug = ? AND is_published = 1
       LIMIT 1`,
      slug
    );

    if (!post) {
      throw new ApiError('Blog post not found', 404, 'NOT_FOUND');
    }

    const relatedPosts = await db.all<
      Pick<BlogPostRow, 'id' | 'slug' | 'title' | 'excerpt' | 'cover_url' | 'tag' | 'published_at'>
    >(
      `SELECT id, slug, title, excerpt, cover_url, tag, published_at
       FROM blog_posts
       WHERE is_published = 1 AND id != ?
       ORDER BY published_at DESC, id DESC
       LIMIT 3`,
      post.id
    );

    return NextResponse.json({
      post,
      relatedPosts,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
