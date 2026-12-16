import { NextResponse } from 'next/server';
import { getDb } from '@/db';
import { ApiError, handleApiError, requireStaff } from '@/lib/rbac';
import { productUpdateSchema } from '@/lib/validators';
import type { ProductImageRow, ProductRow, VariantRow } from '@/types/domain';
import { parsePositiveIntId, slugify } from '@/app/api/admin/_helpers';

export const dynamic = 'force-dynamic';

async function getProductWithDetails(productId: number) {
  const db = getDb();
  const product = await db.get<ProductRow>('SELECT * FROM products WHERE id = ?', productId);
  if (!product) return null;

  const images = await db.all<ProductImageRow>(
    'SELECT * FROM product_images WHERE product_id = ? ORDER BY is_primary DESC, sort_order ASC, id ASC',
    productId
  );
  const variants = await db.all<VariantRow>(
    'SELECT * FROM variants WHERE product_id = ? ORDER BY id ASC',
    productId
  );

  return {
    ...product,
    images,
    variants,
  };
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireStaff('products:read');
    const { id } = await context.params;
    const productId = parsePositiveIntId(id, 'product ID');
    const product = await getProductWithDetails(productId);
    if (!product) {
      throw new ApiError('Product not found', 404, 'PRODUCT_NOT_FOUND');
    }
    return NextResponse.json({ product });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireStaff('products:write');
    const { id } = await context.params;
    const productId = parsePositiveIntId(id, 'product ID');

    const db = getDb();
    const existing = await db.get<ProductRow>('SELECT * FROM products WHERE id = ?', productId);
    if (!existing) {
      throw new ApiError('Product not found', 404, 'PRODUCT_NOT_FOUND');
    }

    const body = await request.json();
    const data = productUpdateSchema.parse(body);

    const nextSlug = data.slug ? slugify(data.slug) : existing.slug;
    if (nextSlug !== existing.slug) {
      const conflict = await db.get<{ id: number }>(
        'SELECT id FROM products WHERE slug = ? AND id != ?',
        nextSlug,
        productId
      );
      if (conflict) {
        throw new ApiError(`Slug "${nextSlug}" is already in use`, 409, 'DUPLICATE_SLUG');
      }
    }

    const nowIso = new Date().toISOString();

    await db.transaction(async (tx) => {
      await tx.run(
        `UPDATE products
         SET slug = ?,
             title = ?,
             subtitle = ?,
             description = ?,
             category = ?,
             fabric = ?,
             stitch_type = ?,
             pieces = ?,
             work = ?,
             colour = ?,
             swatch_hex = ?,
             care_instructions = ?,
             country_of_origin = ?,
             origin_statement = ?,
             hsn_code = ?,
             gst_rate = ?,
             status = ?,
             is_new_arrival = ?,
             is_best_seller = ?,
             is_featured = ?,
             video_url = ?,
             seo_title = ?,
             seo_description = ?,
             updated_at = ?
         WHERE id = ?`,
        nextSlug,
        data.title ?? existing.title,
        data.subtitle ?? existing.subtitle,
        data.description ?? existing.description,
        data.category ?? existing.category,
        data.fabric ?? existing.fabric,
        data.stitchType ?? existing.stitch_type,
        data.pieces ?? existing.pieces,
        data.work ?? existing.work,
        data.colour ?? existing.colour,
        data.swatchHex ?? existing.swatch_hex,
        data.careInstructions ?? existing.care_instructions,
        data.countryOfOrigin ?? existing.country_of_origin,
        data.originStatement ?? existing.origin_statement,
        data.hsnCode ?? existing.hsn_code,
        data.gstRate !== undefined ? Number(data.gstRate) : existing.gst_rate,
        data.status ?? existing.status,
        data.isNewArrival !== undefined ? (data.isNewArrival ? 1 : 0) : existing.is_new_arrival,
        data.isBestSeller !== undefined ? (data.isBestSeller ? 1 : 0) : existing.is_best_seller,
        data.isFeatured !== undefined ? (data.isFeatured ? 1 : 0) : existing.is_featured,
        data.videoUrl ?? existing.video_url,
        data.seoTitle ?? existing.seo_title,
        data.seoDescription ?? existing.seo_description,
        nowIso,
        productId
      );

      if (data.images) {
        await tx.run('DELETE FROM product_images WHERE product_id = ?', productId);
        const primaryIdx = data.images.findIndex((i) => i.isPrimary);
        const effectivePrimaryIdx = primaryIdx >= 0 ? primaryIdx : 0;
        for (let idx = 0; idx < data.images.length; idx++) {
          const img = data.images[idx];
          await tx.run(
            `INSERT INTO product_images (product_id, url, alt_text, sort_order, is_primary)
             VALUES (?, ?, ?, ?, ?)`,
            productId,
            img.url,
            img.altText,
            img.sortOrder ?? idx,
            idx === effectivePrimaryIdx ? 1 : 0
          );
        }
      }

      if (data.variants) {
        const existingVars = await tx.all<VariantRow>(
          'SELECT * FROM variants WHERE product_id = ?',
          productId
        );
        const existingById = new Map(existingVars.map((v) => [v.id, v]));
        const existingBySku = new Map(existingVars.map((v) => [v.sku, v]));
        const keptVariantIds = new Set<number>();

        for (const v of data.variants) {
          const sku = v.sku.trim();
          const conflictSku = await tx.get<{ id: number; product_id: number }>(
            'SELECT id, product_id FROM variants WHERE sku = ?',
            sku
          );

          const matched =
            (v.id ? existingById.get(v.id) : undefined) ?? existingBySku.get(sku);

          if (conflictSku && (!matched || conflictSku.id !== matched.id)) {
            throw new ApiError(`Variant SKU "${sku}" already exists`, 409, 'DUPLICATE_SKU');
          }

          if (matched) {
            await tx.run(
              `UPDATE variants
               SET size = ?, sku = ?, price = ?, mrp = ?, stock = ?, low_stock_threshold = ?, is_active = ?
               WHERE id = ? AND product_id = ?`,
              v.size,
              sku,
              v.price,
              v.mrp,
              v.stock,
              v.lowStockThreshold,
              v.isActive ? 1 : 0,
              matched.id,
              productId
            );
            keptVariantIds.add(matched.id);
          } else {
            const ins = await tx.run(
              `INSERT INTO variants (
                 product_id, size, sku, price, mrp, stock, low_stock_threshold, is_active
               ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
              productId,
              v.size,
              sku,
              v.price,
              v.mrp,
              v.stock,
              v.lowStockThreshold,
              v.isActive ? 1 : 0
            );
            keptVariantIds.add(Number(ins.lastInsertRowid));
          }
        }

        // Remove or deactivate variants omitted from payload
        for (const oldVar of existingVars) {
          if (!keptVariantIds.has(oldVar.id)) {
            const refRow = await tx.get<{ c: number }>(
              'SELECT COUNT(*) as c FROM order_items WHERE variant_id = ?',
              oldVar.id
            );
            if ((refRow?.c ?? 0) > 0) {
              await tx.run('UPDATE variants SET is_active = 0 WHERE id = ?', oldVar.id);
            } else {
              await tx.run('DELETE FROM variants WHERE id = ?', oldVar.id);
            }
          }
        }
      }
    });

    return NextResponse.json({ product: await getProductWithDetails(productId) });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireStaff('products:write');
    const { id } = await context.params;
    const productId = parsePositiveIntId(id, 'product ID');

    const db = getDb();
    const existing = await db.get<{ id: number }>(
      'SELECT id FROM products WHERE id = ?',
      productId
    );
    if (!existing) {
      throw new ApiError('Product not found', 404, 'PRODUCT_NOT_FOUND');
    }

    const orderRefRow = await db.get<{ c: number }>(
      'SELECT COUNT(*) as c FROM order_items WHERE product_id = ?',
      productId
    );

    if ((orderRefRow?.c ?? 0) > 0) {
      await db.run(
        "UPDATE products SET status = 'archived', updated_at = ? WHERE id = ?",
        new Date().toISOString(),
        productId
      );
      return NextResponse.json({ ok: true, archived: true });
    }

    await db.run('DELETE FROM products WHERE id = ?', productId);
    return NextResponse.json({ ok: true, archived: false });
  } catch (err) {
    return handleApiError(err);
  }
}
