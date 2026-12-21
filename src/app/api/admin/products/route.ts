import { NextResponse } from 'next/server';
import { getDb } from '@/db';
import { ApiError, handleApiError, requireStaff } from '@/lib/rbac';
import { productCreateSchema } from '@/lib/validators';
import type { ProductImageRow, ProductRow, VariantRow } from '@/types/domain';
import { slugify } from '@/app/api/admin/_helpers';

export const dynamic = 'force-dynamic';

async function attachProductDetails(products: ProductRow[]) {
  const db = getDb();
  const [images, variants] = await Promise.all([
    db.all<ProductImageRow>(
      'SELECT * FROM product_images ORDER BY is_primary DESC, sort_order ASC, id ASC'
    ),
    db.all<VariantRow>('SELECT * FROM variants ORDER BY id ASC'),
  ]);

  const imgMap = new Map<number, ProductImageRow[]>();
  for (const img of images) {
    const arr = imgMap.get(img.product_id) ?? [];
    arr.push(img);
    imgMap.set(img.product_id, arr);
  }

  const varMap = new Map<number, VariantRow[]>();
  for (const v of variants) {
    const arr = varMap.get(v.product_id) ?? [];
    arr.push(v);
    varMap.set(v.product_id, arr);
  }

  return products.map((p) => {
    const pImages = imgMap.get(p.id) ?? [];
    const pVariants = varMap.get(p.id) ?? [];
    const activeVariants = pVariants.filter((v) => v.is_active === 1);
    const prices = (activeVariants.length ? activeVariants : pVariants).map((v) => v.price);
    const totalStock = pVariants.reduce((sum, v) => sum + (v.is_active === 1 ? v.stock : 0), 0);
    return {
      ...p,
      images: pImages,
      variants: pVariants,
      minPrice: prices.length ? Math.min(...prices) : 0,
      maxPrice: prices.length ? Math.max(...prices) : 0,
      totalStock,
    };
  });
}

async function generateUniqueSlug(baseSlug: string): Promise<string> {
  const db = getDb();
  const base = slugify(baseSlug);
  let candidate = base;
  let suffix = 2;
  while (await db.get<{ id: number }>('SELECT id FROM products WHERE slug = ?', candidate)) {
    candidate = `${base}-${suffix}`;
    suffix++;
  }
  return candidate;
}

export async function GET(request: Request) {
  try {
    await requireStaff('products:read');
    const db = getDb();
    const { searchParams } = new URL(request.url);

    const q = searchParams.get('q')?.trim() || '';
    const category = searchParams.get('category')?.trim() || '';
    const status = searchParams.get('status')?.trim() || '';
    const stitchType = searchParams.get('stitchType')?.trim() || '';

    const conditions: string[] = [];
    const params: unknown[] = [];

    if (category && category !== 'all') {
      conditions.push('category = ?');
      params.push(category);
    }
    if (status && status !== 'all') {
      conditions.push('status = ?');
      params.push(status);
    }
    if (stitchType && stitchType !== 'all') {
      conditions.push('stitch_type = ?');
      params.push(stitchType);
    }
    if (q) {
      const like = `%${q}%`;
      conditions.push(
        '(title LIKE ? OR slug LIKE ? OR fabric LIKE ? OR colour LIKE ? OR EXISTS (SELECT 1 FROM variants v WHERE v.product_id = products.id AND v.sku LIKE ?))'
      );
      params.push(like, like, like, like, like);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = await db.all<ProductRow>(
      `SELECT * FROM products ${whereClause} ORDER BY created_at DESC, id DESC`,
      ...params
    );

    return NextResponse.json({
      products: await attachProductDetails(rows),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    await requireStaff('products:write');
    const body = await request.json();
    const data = productCreateSchema.parse(body);

    const db = getDb();
    const slug = data.slug ? slugify(data.slug) : await generateUniqueSlug(data.title);

    if (data.slug) {
      const existingSlug = await db.get<{ id: number }>(
        'SELECT id FROM products WHERE slug = ?',
        slug
      );
      if (existingSlug) {
        throw new ApiError(`Product with slug "${slug}" already exists`, 409, 'DUPLICATE_SLUG');
      }
    }

    // Check SKU conflicts before transaction
    const skus = data.variants.map((v) => v.sku.trim());
    const uniqueSkus = new Set(skus);
    if (uniqueSkus.size !== skus.length) {
      throw new ApiError('Duplicate SKUs within product variants', 400, 'DUPLICATE_SKU');
    }
    for (const sku of skus) {
      const exists = await db.get<{ id: number }>('SELECT id FROM variants WHERE sku = ?', sku);
      if (exists) {
        throw new ApiError(`Variant SKU "${sku}" already exists`, 409, 'DUPLICATE_SKU');
      }
    }

    const nowIso = new Date().toISOString();

    const productId = await db.transaction(async (tx) => {
      const res = await tx.run(
        `INSERT INTO products (
           slug, title, subtitle, description, category, fabric, stitch_type,
           pieces, work, colour, swatch_hex, care_instructions,
           country_of_origin, origin_statement, hsn_code, gst_rate, status,
           is_new_arrival, is_best_seller, is_featured, video_url,
           seo_title, seo_description, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        slug,
        data.title,
        data.subtitle,
        data.description,
        data.category,
        data.fabric,
        data.stitchType,
        data.pieces,
        data.work,
        data.colour,
        data.swatchHex,
        data.careInstructions,
        data.countryOfOrigin,
        data.originStatement,
        data.hsnCode,
        Number(data.gstRate),
        data.status,
        data.isNewArrival ? 1 : 0,
        data.isBestSeller ? 1 : 0,
        data.isFeatured ? 1 : 0,
        data.videoUrl,
        data.seoTitle,
        data.seoDescription,
        nowIso,
        nowIso
      );

      const newId = Number(res.lastInsertRowid);

      const primaryIdx = data.images.findIndex((i) => i.isPrimary);
      const effectivePrimaryIdx = primaryIdx >= 0 ? primaryIdx : 0;
      for (let idx = 0; idx < data.images.length; idx++) {
        const img = data.images[idx];
        await tx.run(
          `INSERT INTO product_images (product_id, url, alt_text, sort_order, is_primary)
           VALUES (?, ?, ?, ?, ?)`,
          newId,
          img.url,
          img.altText,
          img.sortOrder ?? idx,
          idx === effectivePrimaryIdx ? 1 : 0
        );
      }

      for (const v of data.variants) {
        await tx.run(
          `INSERT INTO variants (
             product_id, size, sku, price, mrp, stock, low_stock_threshold, is_active
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          newId,
          v.size,
          v.sku.trim(),
          v.price,
          v.mrp,
          v.stock,
          v.lowStockThreshold,
          v.isActive ? 1 : 0
        );
      }

      return newId;
    });

    const created = (await db.get<ProductRow>(
      'SELECT * FROM products WHERE id = ?',
      productId
    ))!;

    return NextResponse.json(
      { product: (await attachProductDetails([created]))[0] },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
