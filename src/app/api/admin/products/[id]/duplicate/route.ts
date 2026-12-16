import { NextResponse } from 'next/server';
import { getDb } from '@/db';
import { ApiError, handleApiError, requireStaff } from '@/lib/rbac';
import type { ProductImageRow, ProductRow, VariantRow } from '@/types/domain';
import { parsePositiveIntId } from '@/app/api/admin/_helpers';

export const dynamic = 'force-dynamic';

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireStaff('products:write');
    const { id } = await context.params;
    const sourceId = parsePositiveIntId(id, 'product ID');

    const db = getDb();
    const src = await db.get<ProductRow>('SELECT * FROM products WHERE id = ?', sourceId);
    if (!src) {
      throw new ApiError('Product not found', 404, 'PRODUCT_NOT_FOUND');
    }

    const srcImages = await db.all<ProductImageRow>(
      'SELECT * FROM product_images WHERE product_id = ? ORDER BY sort_order ASC, id ASC',
      sourceId
    );
    const srcVariants = await db.all<VariantRow>(
      'SELECT * FROM variants WHERE product_id = ? ORDER BY id ASC',
      sourceId
    );

    let newSlug = `${src.slug}-copy`;
    let slugCounter = 2;
    while (await db.get<{ id: number }>('SELECT id FROM products WHERE slug = ?', newSlug)) {
      newSlug = `${src.slug}-copy-${slugCounter}`;
      slugCounter++;
    }

    const nowIso = new Date().toISOString();

    const newProductId = await db.transaction(async (tx) => {
      const res = await tx.run(
        `INSERT INTO products (
           slug, title, subtitle, description, category, fabric, stitch_type,
           pieces, work, colour, swatch_hex, care_instructions,
           country_of_origin, origin_statement, hsn_code, gst_rate, status,
           is_new_arrival, is_best_seller, is_featured, video_url,
           seo_title, seo_description, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, 0, 0, ?, ?, ?, ?, ?)`,
        newSlug,
        `${src.title} (Copy)`,
        src.subtitle,
        src.description,
        src.category,
        src.fabric,
        src.stitch_type,
        src.pieces,
        src.work,
        src.colour,
        src.swatch_hex,
        src.care_instructions,
        src.country_of_origin,
        src.origin_statement,
        src.hsn_code,
        src.gst_rate,
        src.is_new_arrival,
        src.video_url,
        src.seo_title,
        src.seo_description,
        nowIso,
        nowIso
      );

      const newId = Number(res.lastInsertRowid);

      for (const img of srcImages) {
        await tx.run(
          `INSERT INTO product_images (product_id, url, alt_text, sort_order, is_primary)
           VALUES (?, ?, ?, ?, ?)`,
          newId,
          img.url,
          img.alt_text,
          img.sort_order,
          img.is_primary
        );
      }

      for (const v of srcVariants) {
        let candidateSku = `${v.sku}-COPY`;
        let skuIdx = 2;
        while (await tx.get<{ id: number }>('SELECT id FROM variants WHERE sku = ?', candidateSku)) {
          candidateSku = `${v.sku}-COPY-${skuIdx}`;
          skuIdx++;
        }
        await tx.run(
          `INSERT INTO variants (
             product_id, size, sku, price, mrp, stock, low_stock_threshold, is_active
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          newId,
          v.size,
          candidateSku,
          v.price,
          v.mrp,
          v.stock,
          v.low_stock_threshold,
          v.is_active
        );
      }

      return newId;
    });

    const product = (await db.get<ProductRow>(
      'SELECT * FROM products WHERE id = ?',
      newProductId
    ))!;
    const images = await db.all<ProductImageRow>(
      'SELECT * FROM product_images WHERE product_id = ?',
      newProductId
    );
    const variants = await db.all<VariantRow>(
      'SELECT * FROM variants WHERE product_id = ?',
      newProductId
    );

    return NextResponse.json(
      { product: { ...product, images, variants } },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
