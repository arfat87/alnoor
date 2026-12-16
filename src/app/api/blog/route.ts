import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/db';
import { handleApiError } from '@/lib/rbac';
import type { BlogPostRow } from '@/types/domain';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const db = getDb();
    const { searchParams } = new URL(request.url);
    const tag = searchParams.get('tag')?.trim() || '';

    let posts: BlogPostRow[];
    if (tag) {
      posts = await db.all<BlogPostRow>(
        `SELECT * FROM blog_posts
         WHERE is_published = 1 AND LOWER(tag) = LOWER(?)
         ORDER BY published_at DESC, id DESC`,
        tag
      );
    } else {
      posts = await db.all<BlogPostRow>(
        `SELECT * FROM blog_posts
         WHERE is_published = 1
         ORDER BY published_at DESC, id DESC`
      );
    }

    return NextResponse.json({ posts });
  } catch (err) {
    return handleApiError(err);
  }
}
