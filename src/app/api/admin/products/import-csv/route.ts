import { NextResponse } from 'next/server';
import { getDb } from '@/db';
import { ApiError, handleApiError, requireStaff } from '@/lib/rbac';
import {
  gstRateSchema,
  productCategorySchema,
  productStatusSchema,
  stitchTypeSchema,
} from '@/lib/validators';
import { buildCsv, parseCsv, slugify } from '@/app/api/admin/_helpers';

export const dynamic = 'force-dynamic';

const MAX_CSV_BYTES = 2 * 1024 * 1024; // 2 MB cap (M5)
const MAX_CSV_ROWS = 1000; // Max 1,000 rows per import (M5)

const TEMPLATE_HEADERS = [
  'slug',
  'title',
  'subtitle',
  'description',
  'category',
  'fabric',
  'stitch_type',
  'pieces',
  'work',
  'colour',
  'swatch_hex',
  'care_instructions',
  'hsn_code',
  'gst_rate',
  'status',
  'size',
  'sku',
  'price',
  'mrp',
  'stock',
  'image_url',
];

const TEMPLATE_ROWS = [
  [
    'zari-emerald-khaddar-suit',
    'Zari Embroidered Khaddar Pakistani Style Suit – Mehfil',
    'Winter khaddar 3-piece suit with antique zari neckline',
    'Designed in the Pakistani style · Made in India. Warm winter khaddar suit with embroidered daman and coordinating dupatta.',
    'Winter Khaddar',
    'Khaddar',
    'Stitched',
    '3 pc (kurta, trouser, dupatta)',
    'Zari & Resham',
    'Emerald',
    '#EFE0CE',
    'Dry clean recommended for first wash.',
    '6204',
    12,
    'live',
    'M',
    'ALN-CSV-001-M',
    2699,
    3499,
    12,
    '/images/ruhani-khaddar.webp',
  ],
  [
    'zari-emerald-khaddar-suit',
    'Zari Embroidered Khaddar Pakistani Style Suit – Mehfil',
    'Winter khaddar 3-piece suit with antique zari neckline',
    'Designed in the Pakistani style · Made in India. Warm winter khaddar suit with embroidered daman and coordinating dupatta.',
    'Winter Khaddar',
    'Khaddar',
    'Stitched',
    '3 pc (kurta, trouser, dupatta)',
    'Zari & Resham',
    'Emerald',
    '#EFE0CE',
    'Dry clean recommended for first wash.',
    '6204',
    12,
    'live',
    'L',
    'ALN-CSV-001-L',
    2699,
    3499,
    10,
    '/images/ruhani-khaddar.webp',
  ],
];

export async function GET() {
  try {
    await requireStaff('products:read');
    const csv = buildCsv(TEMPLATE_HEADERS, TEMPLATE_ROWS);
    return new NextResponse(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="alnoor-products-template.csv"',
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    await requireStaff('products:write');

    const contentLengthHeader = Number(request.headers.get('content-length') || 0);
    if (contentLengthHeader > MAX_CSV_BYTES + 1024 * 64) {
      throw new ApiError('CSV payload exceeds the 2 MB maximum size limit', 413, 'CSV_TOO_LARGE');
    }

    const contentType = (request.headers.get('content-type') || '').toLowerCase();
    let csvText = '';

    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData();
      const file = formData.get('file');
      const rawField = formData.get('csv');
      if (file instanceof File) {
        if (file.size > MAX_CSV_BYTES) {
          throw new ApiError(
            'CSV file exceeds the 2 MB maximum size limit',
            413,
            'CSV_TOO_LARGE'
          );
        }
        csvText = await file.text();
      } else if (typeof rawField === 'string') {
        csvText = rawField;
      }
    } else if (contentType.includes('application/json')) {
      const body = (await request.json()) as { csv?: string };
      csvText = body.csv || '';
    } else {
      csvText = await request.text();
    }

    if (Buffer.byteLength(csvText, 'utf8') > MAX_CSV_BYTES) {
      throw new ApiError('CSV payload exceeds the 2 MB maximum size limit', 413, 'CSV_TOO_LARGE');
    }

    if (!csvText.trim()) {
      throw new ApiError('CSV content is empty', 400, 'EMPTY_CSV');
    }

    const { headers, rows } = parseCsv(csvText);
    if (headers.length === 0 || rows.length === 0) {
      throw new ApiError('CSV contains no data rows', 400, 'NO_CSV_ROWS');
    }

    if (rows.length > MAX_CSV_ROWS) {
      throw new ApiError(
        `CSV exceeds the maximum limit of ${MAX_CSV_ROWS} rows per import`,
        400,
        'CSV_TOO_MANY_ROWS'
      );
    }

    interface ParsedVariantRow {
      rowNum: number;
      size: string;
      sku: string;
      price: number;
      mrp: number;
      stock: number;
    }

    interface GroupedProduct {
      slug: string;
      title: string;
      subtitle: string;
      description: string;
      category: string;
      fabric: string;
      stitchType: string;
      pieces: string;
      work: string;
      colour: string;
      swatchHex: string;
      careInstructions: string;
      hsnCode: string;
      gstRate: number;
      status: string;
      imageUrl: string;
      variants: ParsedVariantRow[];
    }

    const grouped = new Map<string, GroupedProduct>();
    const errors: Array<{ row: number; error: string }> = [];

    rows.forEach((row, index) => {
      const rowNum = index + 2;
      try {
        const title = row.title;
        if (!title || title.length < 3) {
          throw new Error('title is required (min 3 characters)');
        }
        const slug = slugify(row.slug || title);
        const category = productCategorySchema.parse(row.category);
        const stitchType = stitchTypeSchema.parse(row.stitch_type || 'Stitched');
        const gstRate = Number(gstRateSchema.parse(row.gst_rate || 5));
        const status = productStatusSchema.parse(row.status || 'live');
        const sku = (row.sku || '').trim();
        const size = (row.size || '').trim();
        if (!sku || !size) {
          throw new Error('sku and size are required');
        }
        const rawPrice = (row.price ?? '').trim();
        if (!rawPrice) {
          throw new Error('price is required');
        }
        const price = Math.round(Number(rawPrice));
        const rawMrp = (row.mrp ?? '').trim();
        const mrp = rawMrp ? Math.round(Number(rawMrp)) : price;
        const rawStock = (row.stock ?? '').trim();
        const stock = rawStock ? Math.round(Number(rawStock)) : 0;
        if (!Number.isFinite(price) || price < 0) {
          throw new Error('price must be a non-negative number');
        }
        if (!Number.isFinite(mrp) || mrp < price) {
          throw new Error('mrp must be >= price');
        }
        if (!Number.isFinite(stock) || stock < 0) {
          throw new Error('stock must be >= 0');
        }

        const swatchHex = /^#[0-9A-Fa-f]{6}$/.test(row.swatch_hex || '')
          ? row.swatch_hex
          : '#EFE0CE';
        const imageUrl = row.image_url || '/images/noor-khaddar.webp';

        const existingGroup = grouped.get(slug);
        if (existingGroup) {
          existingGroup.variants.push({ rowNum, size, sku, price, mrp, stock });
        } else {
          grouped.set(slug, {
            slug,
            title,
            subtitle: row.subtitle || '',
            description:
              row.description ||
              'Designed in the Pakistani style · Made in India. Crafted with quality natural fabrics.',
            category,
            fabric: row.fabric || 'Cotton',
            stitchType,
            pieces: row.pieces || '3 pc',
            work: row.work || 'Embroidered',
            colour: row.colour || 'Cream',
            swatchHex,
            careInstructions: row.care_instructions || 'Dry clean recommended.',
            hsnCode: row.hsn_code || '6204',
            gstRate,
            status,
            imageUrl,
            variants: [{ rowNum, size, sku, price, mrp, stock }],
          });
        }
      } catch (e) {
        errors.push({
          row: rowNum,
          error: e instanceof Error ? e.message : 'Invalid row',
        });
      }
    });

    if (grouped.size === 0) {
      throw new ApiError(
        `No valid rows to import: ${errors[0]?.error || 'invalid CSV format'}`,
        400,
        'CSV_VALIDATION_FAILED'
      );
    }

    const db = getDb();
    const nowIso = new Date().toISOString();
    let createdProducts = 0;
    let updatedProducts = 0;
    let upsertedVariants = 0;

    let importedProducts = 0;

    await db.transaction(async (tx) => {
      for (const item of grouped.values()) {
        const existingProduct = await tx.get<{ id: number }>(
          'SELECT id FROM products WHERE slug = ?',
          item.slug
        );

        const targetProductId = existingProduct?.id ?? null;
        const validVariants: Array<
          ParsedVariantRow & { existingVariantId?: number }
        > = [];

        for (const v of item.variants) {
          const existingVar = await tx.get<{ id: number; product_id: number }>(
            'SELECT id, product_id FROM variants WHERE sku = ?',
            v.sku
          );

          if (existingVar && existingVar.product_id !== targetProductId) {
            errors.push({
              row: v.rowNum,
              error: `SKU "${v.sku}" already belongs to another product`,
            });
            continue;
          }
          validVariants.push({
            ...v,
            existingVariantId: existingVar?.id,
          });
        }

        if (validVariants.length === 0) {
          continue;
        }

        let productId: number;
        if (existingProduct) {
          productId = existingProduct.id;
          await tx.run(
            `UPDATE products
             SET title = ?, subtitle = ?, description = ?, category = ?, fabric = ?,
                 stitch_type = ?, pieces = ?, work = ?, colour = ?, swatch_hex = ?,
                 care_instructions = ?, hsn_code = ?, gst_rate = ?, status = ?, updated_at = ?
             WHERE id = ?`,
            item.title,
            item.subtitle,
            item.description,
            item.category,
            item.fabric,
            item.stitchType,
            item.pieces,
            item.work,
            item.colour,
            item.swatchHex,
            item.careInstructions,
            item.hsnCode,
            item.gstRate,
            item.status,
            nowIso,
            productId
          );
          updatedProducts++;
        } else {
          const res = await tx.run(
            `INSERT INTO products (
               slug, title, subtitle, description, category, fabric, stitch_type,
               pieces, work, colour, swatch_hex, care_instructions,
               country_of_origin, origin_statement, hsn_code, gst_rate, status,
               created_at, updated_at
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'India', 'Designed in the Pakistani style · Made in India', ?, ?, ?, ?, ?)`,
            item.slug,
            item.title,
            item.subtitle,
            item.description,
            item.category,
            item.fabric,
            item.stitchType,
            item.pieces,
            item.work,
            item.colour,
            item.swatchHex,
            item.careInstructions,
            item.hsnCode,
            item.gstRate,
            item.status,
            nowIso,
            nowIso
          );
          productId = Number(res.lastInsertRowid);
          await tx.run(
            `INSERT INTO product_images (product_id, url, alt_text, sort_order, is_primary)
             VALUES (?, ?, ?, 0, 1)`,
            productId,
            item.imageUrl,
            item.title
          );
          createdProducts++;
        }
        importedProducts++;

        for (const v of validVariants) {
          if (v.existingVariantId !== undefined) {
            await tx.run(
              `UPDATE variants
               SET size = ?, price = ?, mrp = ?, stock = ?, is_active = 1
               WHERE id = ? AND product_id = ?`,
              v.size,
              v.price,
              v.mrp,
              v.stock,
              v.existingVariantId,
              productId
            );
          } else {
            await tx.run(
              `INSERT INTO variants (
                 product_id, size, sku, price, mrp, stock, low_stock_threshold, is_active
               ) VALUES (?, ?, ?, ?, ?, ?, 3, 1)`,
              productId,
              v.size,
              v.sku,
              v.price,
              v.mrp,
              v.stock
            );
          }
          upsertedVariants++;
        }
      }
    });

    if (upsertedVariants === 0 && errors.length > 0) {
      throw new ApiError(
        `CSV import failed: ${errors[0].error}`,
        400,
        'CSV_IMPORT_FAILED'
      );
    }

    return NextResponse.json({
      importedProducts,
      createdProducts,
      updatedProducts,
      upsertedVariants,
      errors,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
