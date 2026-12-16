import { NextRequest, NextResponse } from 'next/server';
import { getDb, type AlnoorDb } from '@/db';
import {
  getCurrentCustomer,
  getOrCreateWishlistToken,
  getWishlistToken,
} from '@/lib/auth';
import { ApiError, handleApiError } from '@/lib/rbac';
import { wishlistToggleSchema } from '@/lib/validators';
import type {
  ProductImageRow,
  ProductRow,
  ProductWithDetails,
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

async function getWishlistProducts(
  db: AlnoorDb,
  visitorToken: string | null,
  customerId: number | null
): Promise<ProductWithDetails[]> {
  if (!visitorToken && !customerId) return [];

  let rows: Array<ProductRow & { wishlist_row_id: number }> = [];
  if (visitorToken && customerId) {
    rows = await db.all<ProductRow & { wishlist_row_id: number }>(
      `SELECT p.*, w.id AS wishlist_row_id
       FROM wishlist_items w
       JOIN products p ON p.id = w.product_id
       WHERE (w.visitor_token = ? OR w.customer_id = ?) AND p.status = 'live'
       ORDER BY w.id DESC`,
      visitorToken,
      customerId
    );
  } else if (visitorToken) {
    rows = await db.all<ProductRow & { wishlist_row_id: number }>(
      `SELECT p.*, w.id AS wishlist_row_id
       FROM wishlist_items w
       JOIN products p ON p.id = w.product_id
       WHERE w.visitor_token = ? AND p.status = 'live'
       ORDER BY w.id DESC`,
      visitorToken
    );
  } else if (customerId) {
    rows = await db.all<ProductRow & { wishlist_row_id: number }>(
      `SELECT p.*, w.id AS wishlist_row_id
       FROM wishlist_items w
       JOIN products p ON p.id = w.product_id
       WHERE w.customer_id = ? AND p.status = 'live'
       ORDER BY w.id DESC`,
      customerId
    );
  }

  // Deduplicate by product ID preserving most-recently-wishlisted order (Postgres-safe)
  const seen = new Set<number>();
  const uniqueRows: ProductRow[] = [];
  for (const row of rows) {
    if (!seen.has(row.id)) {
      seen.add(row.id);
      const { wishlist_row_id: _wid, ...prod } = row;
      void _wid;
      uniqueRows.push(prod);
    }
  }

  return hydrateProducts(db, uniqueRows);
}

export async function GET() {
  try {
    const db = getDb();
    const visitorToken = await getWishlistToken();
    const customer = await getCurrentCustomer();

    const items = await getWishlistProducts(db, visitorToken, customer?.id ?? null);
    return NextResponse.json({
      productIds: items.map((p) => p.id),
      items,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const { productId } = wishlistToggleSchema.parse(body);

    const db = getDb();
    const product = await db.get<{ id: number }>(
      `SELECT id FROM products WHERE id = ? AND status = 'live' LIMIT 1`,
      productId
    );

    if (!product) {
      throw new ApiError('Product not found', 404, 'PRODUCT_NOT_FOUND');
    }

    const visitorToken = await getOrCreateWishlistToken();
    const customer = await getCurrentCustomer();
    const nowIso = new Date().toISOString();

    const existing = await db.get<{ id: number }>(
      'SELECT id FROM wishlist_items WHERE visitor_token = ? AND product_id = ? LIMIT 1',
      visitorToken,
      productId
    );

    let wishlisted = false;
    if (existing) {
      await db.run('DELETE FROM wishlist_items WHERE id = ?', existing.id);
      if (customer) {
        await db.run(
          'DELETE FROM wishlist_items WHERE customer_id = ? AND product_id = ?',
          customer.id,
          productId
        );
      }
      wishlisted = false;
    } else {
      await db.run(
        `INSERT INTO wishlist_items (visitor_token, customer_id, product_id, created_at)
         VALUES (?, ?, ?, ?)`,
        visitorToken,
        customer?.id ?? null,
        productId,
        nowIso
      );
      wishlisted = true;
    }

    const items = await getWishlistProducts(db, visitorToken, customer?.id ?? null);
    return NextResponse.json({
      wishlisted,
      productIds: items.map((p) => p.id),
      items,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
