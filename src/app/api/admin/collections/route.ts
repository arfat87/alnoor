import { NextResponse } from 'next/server';
import { getDb } from '@/db';
import { ApiError, handleApiError, requireAnyStaffPermission, requireStaff } from '@/lib/rbac';
import { collectionCreateSchema } from '@/lib/validators';
import type { CollectionRow } from '@/types/domain';
import { safeJsonParse, slugify } from '@/app/api/admin/_helpers';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await requireAnyStaffPermission(['collections:write', 'products:read']);
    const db = getDb();

    const collections = await db.all<CollectionRow>(
      'SELECT * FROM collections ORDER BY sort_order ASC, id ASC'
    );

    const links = await db.all<{ collection_id: number; product_id: number }>(
      'SELECT collection_id, product_id FROM collection_products ORDER BY sort_order ASC'
    );

    const productMap = new Map<number, number[]>();
    for (const link of links) {
      const arr = productMap.get(link.collection_id) ?? [];
      arr.push(link.product_id);
      productMap.set(link.collection_id, arr);
    }

    return NextResponse.json({
      collections: collections.map((c) => ({
        ...c,
        rule: safeJsonParse<Record<string, unknown>>(c.rule_json, {}),
        productIds: productMap.get(c.id) ?? [],
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    await requireStaff('collections:write');
    const body = await request.json();
    const data = collectionCreateSchema.parse(body);

    const db = getDb();
    const slug = slugify(data.slug);
    const conflict = await db.get<{ id: number }>(
      'SELECT id FROM collections WHERE slug = ?',
      slug
    );
    if (conflict) {
      throw new ApiError(`Collection slug "${slug}" already exists`, 409, 'DUPLICATE_SLUG');
    }

    // Validate JSON string for ruleJson
    try {
      JSON.parse(data.ruleJson || '{}');
    } catch {
      throw new ApiError('ruleJson must be valid JSON', 400, 'INVALID_RULE_JSON');
    }

    const nowIso = new Date().toISOString();

    const collectionId = await db.transaction(async (tx) => {
      const res = await tx.run(
        `INSERT INTO collections (
           slug, name, description, banner_url, swatch_hex, type, rule_json, sort_order, is_active, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        slug,
        data.name,
        data.description,
        data.bannerUrl,
        data.swatchHex,
        data.type,
        data.ruleJson || '{}',
        data.sortOrder,
        data.isActive ? 1 : 0,
        nowIso
      );
      const id = Number(res.lastInsertRowid);

      if (data.productIds && data.productIds.length > 0) {
        for (let idx = 0; idx < data.productIds.length; idx++) {
          const pid = data.productIds[idx];
          await tx.run(
            `INSERT OR IGNORE INTO collection_products (collection_id, product_id, sort_order)
             VALUES (?, ?, ?)`,
            id,
            pid,
            idx
          );
        }
      }

      return id;
    });

    const created = (await db.get<CollectionRow>(
      'SELECT * FROM collections WHERE id = ?',
      collectionId
    ))!;

    return NextResponse.json(
      {
        collection: {
          ...created,
          rule: safeJsonParse<Record<string, unknown>>(created.rule_json, {}),
          productIds: data.productIds ?? [],
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
