import { NextRequest, NextResponse } from 'next/server';
import { getDb, getStoreSettings, type AlnoorDb } from '@/db';
import { handleApiError } from '@/lib/rbac';
import type {
  ProductImageRow,
  ProductRow,
  ProductWithDetails,
  ReviewRow,
  VariantRow,
} from '@/types/domain';

export const dynamic = 'force-dynamic';

async function hydrateProducts(
  db: AlnoorDb,
  rows: ProductRow[]
): Promise<ProductWithDetails[]> {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const placeholders = ids.map(() => '?').join(',');

  const [images, variants] = await Promise.all([
    db.all<ProductImageRow>(
      `SELECT * FROM product_images
       WHERE product_id IN (${placeholders})
       ORDER BY is_primary DESC, sort_order ASC, id ASC`,
      ...ids
    ),
    db.all<VariantRow>(
      `SELECT * FROM variants
       WHERE product_id IN (${placeholders}) AND is_active = 1
       ORDER BY id ASC`,
      ...ids
    ),
  ]);

  const imagesByProduct = new Map<number, ProductImageRow[]>();
  for (const img of images) {
    const list = imagesByProduct.get(img.product_id) ?? [];
    list.push(img);
    imagesByProduct.set(img.product_id, list);
  }

  const variantsByProduct = new Map<number, VariantRow[]>();
  for (const v of variants) {
    const list = variantsByProduct.get(v.product_id) ?? [];
    list.push(v);
    variantsByProduct.set(v.product_id, list);
  }

  return rows.map((p) => {
    const prodImages = imagesByProduct.get(p.id) ?? [];
    const prodVariants = variantsByProduct.get(p.id) ?? [];
    const prices = prodVariants.map((v) => v.price);
    const mrps = prodVariants.map((v) => v.mrp);
    const minPrice = prices.length > 0 ? Math.min(...prices) : 0;
    const maxPrice = prices.length > 0 ? Math.max(...prices) : 0;
    const minMrp = mrps.length > 0 ? Math.min(...mrps) : 0;
    const discountPct =
      minMrp > minPrice && minMrp > 0
        ? Math.round(((minMrp - minPrice) / minMrp) * 100)
        : 0;
    const inStock = prodVariants.some((v) => v.stock > 0);

    return {
      ...p,
      images: prodImages,
      variants: prodVariants,
      minPrice,
      maxPrice,
      minMrp,
      discountPct,
      inStock,
    };
  });
}

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const db = getDb();
    const settings = await getStoreSettings(db);
    const hideOutOfStock = settings.hide_out_of_stock === 'true';

    const row = await db.get<ProductRow>(
      `SELECT * FROM products WHERE slug = ? AND status = 'live' LIMIT 1`,
      slug
    );

    if (!row) {
      return NextResponse.json(
        { error: 'Product not found', code: 'NOT_FOUND' },
        { status: 404 }
      );
    }

    const [product] = await hydrateProducts(db, [row]);

    const reviews = await db.all<ReviewRow>(
      `SELECT * FROM reviews
       WHERE product_id = ? AND is_approved = 1
       ORDER BY created_at DESC, id DESC`,
      product.id
    );

    const reviewCount = reviews.length;
    const ratingAvg =
      reviewCount > 0
        ? Math.round(
            (reviews.reduce((sum, r) => sum + r.rating, 0) / reviewCount) * 10
          ) / 10
        : 0;

    const candidateRelated = await db.all<ProductRow>(
      `SELECT * FROM products
       WHERE status = 'live' AND id != ?
       ORDER BY CASE WHEN category = ? THEN 0 ELSE 1 END, is_best_seller DESC, id ASC`,
      product.id,
      product.category
    );

    let relatedProducts = (await hydrateProducts(db, candidateRelated)).filter(
      (p) => p.variants.length > 0
    );
    if (hideOutOfStock) {
      relatedProducts = relatedProducts.filter((p) => p.inStock);
    }
    relatedProducts = relatedProducts.slice(0, 4);

    return NextResponse.json({
      product,
      reviews,
      ratingAvg,
      reviewCount,
      relatedProducts,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
