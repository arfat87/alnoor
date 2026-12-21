import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb } from '@/db';
import { ApiError, handleApiError, requireStaff } from '@/lib/rbac';
import { DEFAULT_SHOP_THE_LOOK, normalizeShopTheLookConfig } from '@/lib/shop-the-look';
import type { BlogPostRow, ContentBlockRow } from '@/types/domain';
import { safeJsonParse } from '@/app/api/admin/_helpers';

export const dynamic = 'force-dynamic';

const singleBlockSchema = z.object({
  key: z.string().trim().min(2).max(80),
  title: z.string().trim().min(1).max(160).optional(),
  body: z.record(z.string(), z.unknown()).optional(),
  body_json: z.string().optional(),
});

const contentPatchSchema = z.union([
  z.object({
    blocks: z.array(singleBlockSchema).min(1),
  }),
  singleBlockSchema,
]);

export async function GET() {
  try {
    await requireStaff('content:write');
    const db = getDb();

    const [rawBlocks, blogPosts, catalogProducts] = await Promise.all([
      db.all<ContentBlockRow>('SELECT * FROM content_blocks ORDER BY key ASC'),
      db.all<BlogPostRow>('SELECT * FROM blog_posts ORDER BY published_at DESC, id DESC'),
      db.all<{
        id: number;
        slug: string;
        title: string;
        subtitle: string;
        category: string;
        minPrice: number;
        imageUrl: string;
      }>(
        `SELECT
          p.id,
          p.slug,
          p.title,
          p.subtitle,
          p.category,
          COALESCE(
            (SELECT MIN(v.price) FROM variants v WHERE v.product_id = p.id AND v.is_active = 1),
            0
          ) AS "minPrice",
          COALESCE(
            (SELECT pi.url FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.is_primary DESC, pi.sort_order ASC, pi.id ASC LIMIT 1),
            ''
          ) AS "imageUrl"
         FROM products p
         WHERE p.status = 'live'
         ORDER BY p.is_featured DESC, p.id ASC`
      ),
    ]);

    const blocks = rawBlocks.map((b) => {
      const parsedBody = safeJsonParse<Record<string, unknown>>(b.body_json, {});
      return {
        ...b,
        body:
          b.key === 'shop_the_look'
            ? (normalizeShopTheLookConfig(parsedBody) as unknown as Record<string, unknown>)
            : parsedBody,
      };
    });

    if (!blocks.some((b) => b.key === 'shop_the_look')) {
      const defaultShopTheLook = normalizeShopTheLookConfig(
        DEFAULT_SHOP_THE_LOOK
      ) as unknown as Record<string, unknown>;
      blocks.push({
        key: 'shop_the_look',
        title: 'Shop the Look & Bundle',
        body_json: JSON.stringify(defaultShopTheLook),
        updated_at: new Date().toISOString(),
        body: defaultShopTheLook,
      });
      blocks.sort((a, b) => a.key.localeCompare(b.key));
    }

    return NextResponse.json({ blocks, blogPosts, catalogProducts });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    await requireStaff('content:write');
    const body = await request.json();
    const parsed = contentPatchSchema.parse(body);

    const items = 'blocks' in parsed ? parsed.blocks : [parsed];
    const db = getDb();
    const nowIso = new Date().toISOString();

    await db.transaction(async (tx) => {
      for (const item of items) {
        const existing = await tx.get<ContentBlockRow>(
          'SELECT * FROM content_blocks WHERE key = ?',
          item.key
        );

        let bodyJson: string;
        if (item.body !== undefined) {
          bodyJson = JSON.stringify(item.body);
        } else if (item.body_json !== undefined) {
          try {
            JSON.parse(item.body_json);
          } catch {
            throw new ApiError(`Invalid JSON in body_json for "${item.key}"`, 400, 'INVALID_JSON');
          }
          bodyJson = item.body_json;
        } else {
          bodyJson = existing?.body_json ?? '{}';
        }

        const title = item.title ?? existing?.title ?? item.key;
        await tx.run(
          `INSERT INTO content_blocks (key, title, body_json, updated_at)
           VALUES (?, ?, ?, ?)
           ON CONFLICT (key) DO UPDATE SET
             title = EXCLUDED.title,
             body_json = EXCLUDED.body_json,
             updated_at = EXCLUDED.updated_at`,
          item.key,
          title,
          bodyJson,
          nowIso
        );
      }
    });

    const updatedRows = await db.all<ContentBlockRow>(
      'SELECT * FROM content_blocks ORDER BY key ASC'
    );

    return NextResponse.json({
      blocks: updatedRows.map((b) => ({
        ...b,
        body: safeJsonParse<Record<string, unknown>>(b.body_json, {}),
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
