import { NextRequest, NextResponse } from 'next/server';
import { getDb, getStoreSettings, type AlnoorDb } from '@/db';
import { handleApiError } from '@/lib/rbac';
import type {
  CollectionRow,
  ProductImageRow,
  ProductRow,
  ProductWithDetails,
  VariantRow,
} from '@/types/domain';

export const dynamic = 'force-dynamic';

interface CollectionRule {
  category?: string;
  categories?: string[];
  fabric?: string;
  stitch_type?: string;
  stitchType?: string;
  colour?: string;
  is_new_arrival?: boolean;
  is_best_seller?: boolean;
  is_featured?: boolean;
  on_sale?: boolean;
}

async function hydrateProducts(
  db: AlnoorDb,
  rows: ProductRow[]
): Promise<ProductWithDetails[]> {
  if (rows.length === 0) return [];

  const productIds = rows.map((r) => r.id);
  const placeholders = productIds.map(() => '?').join(',');

  const [images, variants] = await Promise.all([
    db.all<ProductImageRow>(
      `SELECT * FROM product_images
       WHERE product_id IN (${placeholders})
       ORDER BY is_primary DESC, sort_order ASC, id ASC`,
      ...productIds
    ),
    db.all<VariantRow>(
      `SELECT * FROM variants
       WHERE product_id IN (${placeholders}) AND is_active = 1
       ORDER BY id ASC`,
      ...productIds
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

function matchesCollectionRule(product: ProductWithDetails, rule: CollectionRule): boolean {
  if (rule.category && product.category.toLowerCase() !== rule.category.toLowerCase()) {
    return false;
  }
  if (
    Array.isArray(rule.categories) &&
    rule.categories.length > 0 &&
    !rule.categories.some((c) => c.toLowerCase() === product.category.toLowerCase())
  ) {
    return false;
  }
  if (rule.fabric && !product.fabric.toLowerCase().includes(rule.fabric.toLowerCase())) {
    return false;
  }
  const stitch = rule.stitch_type ?? rule.stitchType;
  if (stitch && product.stitch_type.toLowerCase() !== stitch.toLowerCase()) {
    return false;
  }
  if (rule.colour && !product.colour.toLowerCase().includes(rule.colour.toLowerCase())) {
    return false;
  }
  if (rule.is_new_arrival && product.is_new_arrival !== 1) {
    return false;
  }
  if (rule.is_best_seller && product.is_best_seller !== 1) {
    return false;
  }
  if (rule.is_featured && product.is_featured !== 1) {
    return false;
  }
  if (rule.on_sale && !product.variants.some((v) => v.mrp > v.price)) {
    return false;
  }
  return true;
}

export async function GET(request: NextRequest) {
  try {
    const db = getDb();
    const settings = await getStoreSettings(db);
    const hideOutOfStock = settings.hide_out_of_stock === 'true';

    const { searchParams } = new URL(request.url);
    const category = searchParams.get('category')?.trim() || '';
    const collectionSlug = searchParams.get('collection')?.trim() || '';
    const fabric = searchParams.get('fabric')?.trim() || '';
    const stitchType = (
      searchParams.get('stitchType') ??
      searchParams.get('stitch_type') ??
      ''
    ).trim();
    const colour = (
      searchParams.get('colour') ??
      searchParams.get('color') ??
      ''
    ).trim();
    const size = searchParams.get('size')?.trim() || '';
    const minPriceParam = searchParams.get('minPrice');
    const maxPriceParam = searchParams.get('maxPrice');
    const inStockParam = searchParams.get('inStock')?.trim() || '';
    const featuredParam = searchParams.get('featured')?.trim() || '';
    const bestSellerParam = (
      searchParams.get('bestSeller') ??
      searchParams.get('isBestSeller') ??
      ''
    ).trim();
    const newArrivalParam = (
      searchParams.get('newArrival') ??
      searchParams.get('isNewArrival') ??
      ''
    ).trim();
    const q = searchParams.get('q')?.trim().toLowerCase() || '';
    const sort = searchParams.get('sort')?.trim() || 'featured';

    const minPrice = minPriceParam !== null && minPriceParam !== '' ? Number(minPriceParam) : null;
    const maxPrice = maxPriceParam !== null && maxPriceParam !== '' ? Number(maxPriceParam) : null;

    let baseRows: ProductRow[] = [];

    if (collectionSlug && collectionSlug !== 'all') {
      const col = await db.get<CollectionRow>(
        'SELECT * FROM collections WHERE slug = ? AND is_active = 1 LIMIT 1',
        collectionSlug
      );

      if (!col) {
        return NextResponse.json({
          products: [],
          total: 0,
          hideOutOfStock,
        });
      }

      if (col.type === 'manual') {
        baseRows = await db.all<ProductRow>(
          `SELECT p.* FROM products p
           JOIN collection_products cp ON cp.product_id = p.id
           WHERE cp.collection_id = ? AND p.status = 'live'
           ORDER BY cp.sort_order ASC, p.id DESC`,
          col.id
        );
      } else {
        baseRows = await db.all<ProductRow>(
          `SELECT * FROM products WHERE status = 'live' ORDER BY is_featured DESC, id ASC`
        );
      }

      let hydrated = await hydrateProducts(db, baseRows);
      if (col.type === 'rule') {
        let rule: CollectionRule = {};
        try {
          rule = JSON.parse(col.rule_json || '{}') as CollectionRule;
        } catch {
          rule = {};
        }
        hydrated = hydrated.filter((p) => matchesCollectionRule(p, rule));
      }

      return NextResponse.json(
        applyFiltersAndSort(hydrated, {
          category,
          fabric,
          stitchType,
          colour,
          size,
          minPrice,
          maxPrice,
          inStockParam,
          featuredParam,
          bestSellerParam,
          newArrivalParam,
          q,
          sort,
          hideOutOfStock,
        })
      );
    }

    baseRows = await db.all<ProductRow>(
      `SELECT * FROM products WHERE status = 'live' ORDER BY is_featured DESC, id ASC`
    );
    const hydrated = await hydrateProducts(db, baseRows);

    return NextResponse.json(
      applyFiltersAndSort(hydrated, {
        category,
        fabric,
        stitchType,
        colour,
        size,
        minPrice,
        maxPrice,
        inStockParam,
        featuredParam,
        bestSellerParam,
        newArrivalParam,
        q,
        sort,
        hideOutOfStock,
      })
    );
  } catch (err) {
    return handleApiError(err);
  }
}

function applyFiltersAndSort(
  items: ProductWithDetails[],
  opts: {
    category: string;
    fabric: string;
    stitchType: string;
    colour: string;
    size: string;
    minPrice: number | null;
    maxPrice: number | null;
    inStockParam: string;
    featuredParam: string;
    bestSellerParam: string;
    newArrivalParam: string;
    q: string;
    sort: string;
    hideOutOfStock: boolean;
  }
) {
  let filtered = items.filter((p) => p.variants.length > 0);

  if (opts.hideOutOfStock || opts.inStockParam === 'true' || opts.inStockParam === '1') {
    filtered = filtered.filter((p) => p.inStock);
  }
  if (opts.category) {
    const target = opts.category.toLowerCase();
    filtered = filtered.filter((p) => p.category.toLowerCase() === target);
  }
  if (opts.fabric) {
    const target = opts.fabric.toLowerCase();
    filtered = filtered.filter((p) => p.fabric.toLowerCase() === target || p.fabric.toLowerCase().includes(target));
  }
  if (opts.stitchType) {
    const target = opts.stitchType.toLowerCase();
    filtered = filtered.filter((p) => p.stitch_type.toLowerCase() === target);
  }
  if (opts.colour) {
    const target = opts.colour.toLowerCase();
    filtered = filtered.filter((p) => p.colour.toLowerCase().includes(target));
  }
  if (opts.size) {
    const target = opts.size.toLowerCase();
    filtered = filtered.filter((p) =>
      p.variants.some((v) => v.size.toLowerCase() === target && (!opts.hideOutOfStock || v.stock > 0))
    );
  }
  if (opts.minPrice !== null && !Number.isNaN(opts.minPrice)) {
    const min = opts.minPrice;
    filtered = filtered.filter((p) => p.variants.some((v) => v.price >= min));
  }
  if (opts.maxPrice !== null && !Number.isNaN(opts.maxPrice)) {
    const max = opts.maxPrice;
    filtered = filtered.filter((p) => p.variants.some((v) => v.price <= max));
  }
  if (opts.featuredParam === 'true' || opts.featuredParam === '1') {
    filtered = filtered.filter((p) => p.is_featured === 1);
  }
  if (opts.bestSellerParam === 'true' || opts.bestSellerParam === '1') {
    filtered = filtered.filter((p) => p.is_best_seller === 1);
  }
  if (opts.newArrivalParam === 'true' || opts.newArrivalParam === '1') {
    filtered = filtered.filter((p) => p.is_new_arrival === 1);
  }
  if (opts.q) {
    const q = opts.q;
    filtered = filtered.filter((p) => {
      const haystack = [
        p.title,
        p.subtitle,
        p.description,
        p.category,
        p.fabric,
        p.stitch_type,
        p.work,
        p.colour,
        p.slug,
        ...p.variants.map((v) => v.sku),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }

  switch (opts.sort) {
    case 'newest':
      filtered.sort((a, b) => {
        if (b.is_new_arrival !== a.is_new_arrival) return b.is_new_arrival - a.is_new_arrival;
        return b.created_at.localeCompare(a.created_at) || b.id - a.id;
      });
      break;
    case 'price_asc':
      filtered.sort((a, b) => a.minPrice - b.minPrice || a.id - b.id);
      break;
    case 'price_desc':
      filtered.sort((a, b) => b.minPrice - a.minPrice || a.id - b.id);
      break;
    case 'featured':
    default:
      filtered.sort(
        (a, b) =>
          b.is_featured - a.is_featured ||
          b.is_best_seller - a.is_best_seller ||
          a.id - b.id
      );
      break;
  }

  return {
    products: filtered,
    total: filtered.length,
    hideOutOfStock: opts.hideOutOfStock,
  };
}
