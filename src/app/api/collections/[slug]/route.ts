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

function matchesRule(product: ProductWithDetails, rule: CollectionRule): boolean {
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
  if (rule.is_new_arrival && product.is_new_arrival !== 1) return false;
  if (rule.is_best_seller && product.is_best_seller !== 1) return false;
  if (rule.is_featured && product.is_featured !== 1) return false;
  if (rule.on_sale && !product.variants.some((v) => v.mrp > v.price)) return false;
  return true;
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const db = getDb();
    const settings = await getStoreSettings(db);
    const hideOutOfStock = settings.hide_out_of_stock === 'true';

    let collection: CollectionRow | undefined;
    let rawProducts: ProductRow[] = [];

    if (slug === 'all') {
      collection = {
        id: 0,
        slug: 'all',
        name: 'All Collections',
        description:
          'Complete ALNOOR catalogue — Pakistani-style khaddar, chiffon, cotton lawn, kurti sets, shawls, men and kids wear made in India.',
        banner_url: '/images/hero-winter.webp',
        swatch_hex: '#EFE0CE',
        type: 'rule',
        rule_json: '{}',
        sort_order: 0,
        is_active: 1,
        created_at: new Date().toISOString(),
      };
      rawProducts = await db.all<ProductRow>(
        `SELECT * FROM products WHERE status = 'live' ORDER BY is_featured DESC, id ASC`
      );
    } else {
      collection = await db.get<CollectionRow>(
        'SELECT * FROM collections WHERE slug = ? AND is_active = 1 LIMIT 1',
        slug
      );

      if (!collection) {
        return NextResponse.json(
          { error: 'Collection not found', code: 'NOT_FOUND' },
          { status: 404 }
        );
      }

      if (collection.type === 'manual') {
        rawProducts = await db.all<ProductRow>(
          `SELECT p.* FROM products p
           JOIN collection_products cp ON cp.product_id = p.id
           WHERE cp.collection_id = ? AND p.status = 'live'
           ORDER BY cp.sort_order ASC, p.id ASC`,
          collection.id
        );
      } else {
        rawProducts = await db.all<ProductRow>(
          `SELECT * FROM products WHERE status = 'live' ORDER BY is_featured DESC, id ASC`
        );
      }
    }

    let products = (await hydrateProducts(db, rawProducts)).filter(
      (p) => p.variants.length > 0
    );

    if (collection.type === 'rule' && slug !== 'all') {
      let rule: CollectionRule = {};
      try {
        rule = JSON.parse(collection.rule_json || '{}') as CollectionRule;
      } catch {
        rule = {};
      }
      products = products.filter((p) => matchesRule(p, rule));
    }

    if (hideOutOfStock) {
      products = products.filter((p) => p.inStock);
    }

    const { searchParams } = new URL(request.url);
    const category = searchParams.get('category')?.trim() || '';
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
    const q = searchParams.get('q')?.trim().toLowerCase() || '';
    const sort = searchParams.get('sort')?.trim() || 'featured';

    if (category) {
      const target = category.toLowerCase();
      products = products.filter((p) => p.category.toLowerCase() === target);
    }
    if (fabric) {
      const target = fabric.toLowerCase();
      products = products.filter((p) => p.fabric.toLowerCase().includes(target));
    }
    if (stitchType) {
      const target = stitchType.toLowerCase();
      products = products.filter((p) => p.stitch_type.toLowerCase() === target);
    }
    if (colour) {
      const target = colour.toLowerCase();
      products = products.filter((p) => p.colour.toLowerCase().includes(target));
    }
    if (size) {
      const target = size.toLowerCase();
      products = products.filter((p) =>
        p.variants.some((v) => v.size.toLowerCase() === target)
      );
    }
    if (minPriceParam !== null && minPriceParam !== '') {
      const min = Number(minPriceParam);
      if (!Number.isNaN(min)) {
        products = products.filter((p) => p.variants.some((v) => v.price >= min));
      }
    }
    if (maxPriceParam !== null && maxPriceParam !== '') {
      const max = Number(maxPriceParam);
      if (!Number.isNaN(max)) {
        products = products.filter((p) => p.variants.some((v) => v.price <= max));
      }
    }
    if (inStockParam === 'true' || inStockParam === '1') {
      products = products.filter((p) => p.inStock);
    }
    if (q) {
      products = products.filter((p) =>
        [p.title, p.subtitle, p.description, p.category, p.fabric, p.work, p.colour]
          .join(' ')
          .toLowerCase()
          .includes(q)
      );
    }

    switch (sort) {
      case 'newest':
        products.sort(
          (a, b) =>
            b.is_new_arrival - a.is_new_arrival ||
            b.created_at.localeCompare(a.created_at) ||
            b.id - a.id
        );
        break;
      case 'price_asc':
        products.sort((a, b) => a.minPrice - b.minPrice || a.id - b.id);
        break;
      case 'price_desc':
        products.sort((a, b) => b.minPrice - a.minPrice || a.id - b.id);
        break;
      case 'featured':
      default:
        break;
    }

    return NextResponse.json({
      collection,
      products,
      total: products.length,
      hideOutOfStock,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
