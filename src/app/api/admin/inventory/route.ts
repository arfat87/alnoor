import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb, getStoreSettings } from '@/db';
import { ApiError, handleApiError, requireAnyStaffPermission, requireStaff } from '@/lib/rbac';

export const dynamic = 'force-dynamic';

const inventoryItemUpdateSchema = z.object({
  variantId: z.coerce.number().int().positive(),
  stock: z.coerce.number().int().min(0),
  lowStockThreshold: z.coerce.number().int().min(0).optional(),
  isActive: z.boolean().optional(),
});

const inventoryPatchSchema = z.object({
  hideOutOfStock: z.boolean().optional(),
  variantId: z.coerce.number().int().positive().optional(),
  stock: z.coerce.number().int().min(0).optional(),
  lowStockThreshold: z.coerce.number().int().min(0).optional(),
  isActive: z.boolean().optional(),
  updates: z.array(inventoryItemUpdateSchema).optional(),
});

export async function GET(request: Request) {
  try {
    await requireAnyStaffPermission(['inventory:write', 'products:read']);
    const db = getDb();
    const { searchParams } = new URL(request.url);

    const q = searchParams.get('q')?.trim() || '';
    const category = searchParams.get('category')?.trim() || '';
    const lowStockOnly = searchParams.get('lowStockOnly') === 'true';
    const outOfStockOnly = searchParams.get('outOfStockOnly') === 'true';

    const conditions: string[] = [];
    const params: unknown[] = [];

    if (category && category !== 'all') {
      conditions.push('p.category = ?');
      params.push(category);
    }
    if (q) {
      const like = `%${q}%`;
      conditions.push('(p.title LIKE ? OR v.sku LIKE ? OR v.size LIKE ?)');
      params.push(like, like, like);
    }
    if (lowStockOnly) {
      conditions.push('v.stock <= v.low_stock_threshold');
    }
    if (outOfStockOnly) {
      conditions.push('v.stock = 0');
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const items = await db.all(
      `SELECT
         v.id as variant_id,
         v.product_id,
         p.title as product_title,
         p.slug as product_slug,
         p.category,
         p.status as product_status,
         v.size,
         v.sku,
         v.price,
         v.mrp,
         v.stock,
         v.low_stock_threshold,
         v.is_active,
         (SELECT url FROM product_images pi WHERE pi.product_id = p.id ORDER BY pi.is_primary DESC, pi.sort_order ASC LIMIT 1) as image_url
       FROM variants v
       JOIN products p ON p.id = v.product_id
       ${where}
       ORDER BY v.stock ASC, p.title ASC, v.id ASC`,
      ...params
    );

    const counts = await db.get<{ low_stock_count: number; out_of_stock_count: number }>(
      `SELECT
         COALESCE(SUM(CASE WHEN is_active = 1 AND stock <= low_stock_threshold THEN 1 ELSE 0 END), 0) as low_stock_count,
         COALESCE(SUM(CASE WHEN is_active = 1 AND stock = 0 THEN 1 ELSE 0 END), 0) as out_of_stock_count
       FROM variants`
    );

    const settings = await getStoreSettings(db);

    return NextResponse.json({
      items,
      hideOutOfStock: settings.hide_out_of_stock === 'true',
      lowStockCount: Number(counts?.low_stock_count || 0),
      outOfStockCount: Number(counts?.out_of_stock_count || 0),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    await requireStaff('inventory:write');
    const body = await request.json();
    const parsed = inventoryPatchSchema.parse(body);

    const db = getDb();
    const nowIso = new Date().toISOString();

    const itemUpdates: Array<z.infer<typeof inventoryItemUpdateSchema>> = [
      ...(parsed.updates ?? []),
    ];
    if (parsed.variantId !== undefined && parsed.stock !== undefined) {
      itemUpdates.push({
        variantId: parsed.variantId,
        stock: parsed.stock,
        lowStockThreshold: parsed.lowStockThreshold,
        isActive: parsed.isActive,
      });
    }

    if (parsed.hideOutOfStock === undefined && itemUpdates.length === 0) {
      throw new ApiError('No inventory updates provided', 400, 'NO_UPDATES');
    }

    let updatedCount = 0;

    await db.transaction(async (tx) => {
      if (parsed.hideOutOfStock !== undefined) {
        await tx.run(
          `INSERT INTO store_settings (key, value, updated_at)
           VALUES ('hide_out_of_stock', ?, ?)
           ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = EXCLUDED.updated_at`,
          parsed.hideOutOfStock ? 'true' : 'false',
          nowIso
        );
      }

      for (const upd of itemUpdates) {
        const res = await tx.run(
          `UPDATE variants
           SET stock = ?,
               low_stock_threshold = COALESCE(?, low_stock_threshold),
               is_active = COALESCE(?, is_active)
           WHERE id = ?`,
          upd.stock,
          upd.lowStockThreshold ?? null,
          upd.isActive !== undefined ? (upd.isActive ? 1 : 0) : null,
          upd.variantId
        );
        if (res.changes === 0) {
          throw new ApiError(`Variant ${upd.variantId} not found`, 404, 'VARIANT_NOT_FOUND');
        }
        updatedCount++;
      }
    });

    const settings = await getStoreSettings(db);

    return NextResponse.json({
      ok: true,
      updatedCount,
      hideOutOfStock: settings.hide_out_of_stock === 'true',
    });
  } catch (err) {
    return handleApiError(err);
  }
}
