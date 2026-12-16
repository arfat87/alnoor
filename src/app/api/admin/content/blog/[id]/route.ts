import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb } from '@/db';
import { ApiError, handleApiError, requireStaff } from '@/lib/rbac';
import type { BlogPostRow } from '@/types/domain';
import { parsePositiveIntId, slugify } from '@/app/api/admin/_helpers';

export const dynamic = 'force-dynamic';

const blogPatchSchema = z.object({
  slug: z.string().trim().min(2).max(160).optional(),
  title: z.string().trim().min(3).max(200).optional(),
  excerpt: z.string().trim().min(5).max(500).optional(),
  contentMd: z.string().trim().min(10).max(20000).optional(),
  content_md: z.string().trim().min(10).max(20000).optional(),
  coverUrl: z.string().trim().min(1).max(400).optional(),
  cover_url: z.string().trim().min(1).max(400).optional(),
  tag: z.string().trim().min(2).max(60).optional(),
  isPublished: z.boolean().optional(),
  is_published: z.union([z.boolean(), z.number()]).optional(),
  publishedAt: z.string().trim().optional(),
  published_at: z.string().trim().optional(),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireStaff('content:write');
    const { id } = await context.params;
    const postId = parsePositiveIntId(id, 'blog post ID');
    const db = getDb();
    const post = await db.get<BlogPostRow>('SELECT * FROM blog_posts WHERE id = ?', postId);
    if (!post) {
      throw new ApiError('Blog post not found', 404, 'BLOG_NOT_FOUND');
    }
    return NextResponse.json({ blogPost: post });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireStaff('content:write');
    const { id } = await context.params;
    const postId = parsePositiveIntId(id, 'blog post ID');

    const db = getDb();
    const existing = await db.get<BlogPostRow>('SELECT * FROM blog_posts WHERE id = ?', postId);
    if (!existing) {
      throw new ApiError('Blog post not found', 404, 'BLOG_NOT_FOUND');
    }

    const body = await request.json();
    const data = blogPatchSchema.parse(body);

    const nextSlug = data.slug ? slugify(data.slug) : existing.slug;
    if (nextSlug !== existing.slug) {
      const conflict = await db.get<{ id: number }>(
        'SELECT id FROM blog_posts WHERE slug = ? AND id != ?',
        nextSlug,
        postId
      );
      if (conflict) {
        throw new ApiError(`Blog slug "${nextSlug}" already exists`, 409, 'DUPLICATE_SLUG');
      }
    }

    const nextIsPublished =
      data.isPublished !== undefined
        ? data.isPublished
          ? 1
          : 0
        : data.is_published !== undefined
        ? Boolean(data.is_published)
          ? 1
          : 0
        : existing.is_published;

    await db.run(
      `UPDATE blog_posts
       SET slug = ?, title = ?, excerpt = ?, content_md = ?, cover_url = ?,
           tag = ?, is_published = ?, published_at = ?
       WHERE id = ?`,
      nextSlug,
      data.title ?? existing.title,
      data.excerpt ?? existing.excerpt,
      data.contentMd ?? data.content_md ?? existing.content_md,
      data.coverUrl ?? data.cover_url ?? existing.cover_url,
      data.tag ?? existing.tag,
      nextIsPublished,
      data.publishedAt ?? data.published_at ?? existing.published_at,
      postId
    );

    const updated = await db.get<BlogPostRow>('SELECT * FROM blog_posts WHERE id = ?', postId);
    return NextResponse.json({ blogPost: updated });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireStaff('content:write');
    const { id } = await context.params;
    const postId = parsePositiveIntId(id, 'blog post ID');
    const db = getDb();
    const res = await db.run('DELETE FROM blog_posts WHERE id = ?', postId);
    if (res.changes === 0) {
      throw new ApiError('Blog post not found', 404, 'BLOG_NOT_FOUND');
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
