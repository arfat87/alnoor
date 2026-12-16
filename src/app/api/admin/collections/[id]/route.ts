import { NextResponse } from 'next/server';
import { getDb } from '@/db';
import { ApiError, handleApiError, requireAnyStaffPermission, requireStaff } from '@/lib/rbac';
import { collectionUpdateSchema } from '@/lib/validators';
import type { CollectionRow } from '@/types/domain';
import { parsePositiveIntId, safeJsonParse, slugify } from '@/app/api/admin/_helpers';

export const dynamic = 'force-dynamic';

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAnyStaffPermission(['collections:write', 'products:read']);
    const { id } = await context.params;
    const collectionId = parsePositiveIntId(id, 'collection ID');

    const db = getDb();
    const col = await db.get<CollectionRow>(
      'SELECT * FROM collections WHERE id = ?',
      collectionId
    );
    if (!col) {
      throw new ApiError('Collection not found', 404, 'COLLECTION_NOT_FOUND');
    }

    const links = await db.all<{ product_id: number }>(
      'SELECT product_id FROM collection_products WHERE collection_id = ? ORDER BY sort_order ASC',
      collectionId
    );

    return NextResponse.json({
      collection: {
        ...col,
        rule: safeJsonParse<Record<string, unknown>>(col.rule_json, {}),
        productIds: links.map((l) => l.product_id),
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireStaff('collections:write');
    const { id } = await context.params;
    const collectionId = parsePositiveIntId(id, 'collection ID');

    const db = getDb();
    const existing = await db.get<CollectionRow>(
      'SELECT * FROM collections WHERE id = ?',
      collectionId
    );
    if (!existing) {
      throw new ApiError('Collection not found', 404, 'COLLECTION_NOT_FOUND');
    }

    const body = await request.json();
    const data = collectionUpdateSchema.parse(body);

    const nextSlug = data.slug ? slugify(data.slug) : existing.slug;
    if (nextSlug !== existing.slug) {
      const conflict = await db.get<{ id: number }>(
        'SELECT id FROM collections WHERE slug = ? AND id != ?',
        nextSlug,
        collectionId
      );
      if (conflict) {
        throw new ApiError(`Collection slug "${nextSlug}" already exists`, 409, 'DUPLICATE_SLUG');
      }
    }

    if (data.ruleJson !== undefined) {
      try {
        JSON.parse(data.ruleJson || '{}');
      } catch {
        throw new ApiError('ruleJson must be valid JSON', 400, 'INVALID_RULE_JSON');
      }
    }

    await db.transaction(async (tx) => {
      await tx.run(
        `UPDATE collections
         SET slug = ?, name = ?, description = ?, banner_url = ?, swatch_hex = ?,
             type = ?, rule_json = ?, sort_order = ?, is_active = ?
         WHERE id = ?`,
        nextSlug,
        data.name ?? existing.name,
        data.description ?? existing.description,
        data.bannerUrl ?? existing.banner_url,
        data.swatchHex ?? existing.swatch_hex,
        data.type ?? existing.type,
        data.ruleJson ?? existing.rule_json,
        data.sortOrder ?? existing.sort_order,
        data.isActive !== undefined ? (data.isActive ? 1 : 0) : existing.is_active,
        collectionId
      );

      if (data.productIds !== undefined) {
        await tx.run('DELETE FROM collection_products WHERE collection_id = ?', collectionId);
        for (let idx = 0; idx < data.productIds.length; idx++) {
          const pid = data.productIds[idx];
          await tx.run(
            `INSERT OR IGNORE INTO collection_products (collection_id, product_id, sort_order)
             VALUES (?, ?, ?)`,
            collectionId,
            pid,
            idx
          );
        }
      }
    });

    const updated = (await db.get<CollectionRow>(
      'SELECT * FROM collections WHERE id = ?',
      collectionId
    ))!;
    const links = await db.all<{ product_id: number }>(
      'SELECT product_id FROM collection_products WHERE collection_id = ? ORDER BY sort_order ASC',
      collectionId
    );

    return NextResponse.json({
      collection: {
        ...updated,
        rule: safeJsonParse<Record<string, unknown>>(updated.rule_json, {}),
        productIds: links.map((l) => l.product_id),
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireStaff('collections:write');
    const { id } = await context.params;
    const collectionId = parsePositiveIntId(id, 'collection ID');

    const db = getDb();
    const res = await db.run('DELETE FROM collections WHERE id = ?', collectionId);
    if (res.changes === 0) {
      throw new ApiError('Collection not found', 404, 'COLLECTION_NOT_FOUND');
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
