import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb } from '@/db';
import { ApiError, handleApiError, requireStaff } from '@/lib/rbac';
import type { BlogPostRow } from '@/types/domain';
import { slugify } from '@/app/api/admin/_helpers';

export const dynamic = 'force-dynamic';

const blogCreateSchema = z.object({
  slug: z.string().trim().min(2).max(160).optional(),
  title: z.string().trim().min(3).max(200),
  excerpt: z.string().trim().min(5).max(500),
  contentMd: z.string().trim().min(10).max(20000).optional(),
  content_md: z.string().trim().min(10).max(20000).optional(),
  coverUrl: z.string().trim().min(1).max(400).optional(),
  cover_url: z.string().trim().min(1).max(400).optional(),
  tag: z.string().trim().min(2).max(60).optional().default('Lookbook'),
  isPublished: z.boolean().optional(),
  is_published: z.union([z.boolean(), z.number()]).optional(),
  publishedAt: z.string().trim().optional(),
  published_at: z.string().trim().optional(),
});

export async function GET() {
  try {
    await requireStaff('content:write');
    const db = getDb();
    const blogPosts = await db.all<BlogPostRow>(
      'SELECT * FROM blog_posts ORDER BY published_at DESC, id DESC'
    );
    return NextResponse.json({ blogPosts });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    await requireStaff('content:write');
    const body = await request.json();
    const data = blogCreateSchema.parse(body);

    const contentMd = data.contentMd ?? data.content_md;
    if (!contentMd) {
      throw new ApiError('contentMd is required', 400, 'VALIDATION_ERROR');
    }
    const coverUrl = data.coverUrl ?? data.cover_url ?? '/images/hero-winter.webp';
    const isPublished =
      data.isPublished !== undefined
        ? data.isPublished
        : data.is_published !== undefined
        ? Boolean(data.is_published)
        : true;

    const db = getDb();
    let slug = slugify(data.slug || data.title);
    if (data.slug) {
      const conflict = await db.get<{ id: number }>(
        'SELECT id FROM blog_posts WHERE slug = ?',
        slug
      );
      if (conflict) {
        throw new ApiError(`Blog slug "${slug}" already exists`, 409, 'DUPLICATE_SLUG');
      }
    } else {
      let counter = 2;
      const base = slug;
      while (await db.get<{ id: number }>('SELECT id FROM blog_posts WHERE slug = ?', slug)) {
        slug = `${base}-${counter}`;
        counter++;
      }
    }

    const nowIso = new Date().toISOString();
    const publishedAt = data.publishedAt ?? data.published_at ?? nowIso;

    const res = await db.run(
      `INSERT INTO blog_posts (
         slug, title, excerpt, content_md, cover_url, tag, is_published, published_at, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      slug,
      data.title,
      data.excerpt,
      contentMd,
      coverUrl,
      data.tag,
      isPublished ? 1 : 0,
      publishedAt,
      nowIso
    );

    const post = await db.get<BlogPostRow>(
      'SELECT * FROM blog_posts WHERE id = ?',
      Number(res.lastInsertRowid)
    );

    return NextResponse.json({ blogPost: post }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
