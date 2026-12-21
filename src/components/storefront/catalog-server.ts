import { cache } from 'react';
import { getDb, getPublicStoreSettings, type AlnoorDb } from '@/db';
import { getCurrentCustomer, getWishlistToken } from '@/lib/auth';
import {
  normalizeShopTheLookConfig,
  type HydratedShopTheLook,
  type HydratedShopTheLookPiece,
} from '@/lib/shop-the-look';
import type {
  BlogPostRow,
  CollectionRow,
  ProductImageRow,
  ProductRow,
  ProductWithDetails,
  ReviewRow,
  VariantRow,
} from '@/types/domain';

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

export async function hydrateProductsFromDb(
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

export function matchesCollectionRule(
  product: ProductWithDetails,
  rule: CollectionRule
): boolean {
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

export const getCachedPublicStoreSettings = cache(async () => {
  return getPublicStoreSettings(getDb());
});

export const getCachedCurrentCustomer = cache(async () => {
  return getCurrentCustomer();
});

export const getCurrentWishlistProductIds = cache(async (): Promise<number[]> => {
  const db = getDb();
  const [visitorToken, customer] = await Promise.all([
    getWishlistToken(),
    getCachedCurrentCustomer(),
  ]);

  if (!visitorToken && !customer) return [];

  if (visitorToken && customer) {
    const rows = await db.all<{ product_id: number }>(
      `SELECT DISTINCT w.product_id
       FROM wishlist_items w
       JOIN products p ON p.id = w.product_id
       WHERE (w.visitor_token = ? OR w.customer_id = ?) AND p.status = 'live'`,
      visitorToken,
      customer.id
    );
    return rows.map((r) => r.product_id);
  }

  if (visitorToken) {
    const rows = await db.all<{ product_id: number }>(
      `SELECT DISTINCT w.product_id
       FROM wishlist_items w
       JOIN products p ON p.id = w.product_id
       WHERE w.visitor_token = ? AND p.status = 'live'`,
      visitorToken
    );
    return rows.map((r) => r.product_id);
  }

  const rows = await db.all<{ product_id: number }>(
    `SELECT DISTINCT w.product_id
     FROM wishlist_items w
     JOIN products p ON p.id = w.product_id
     WHERE w.customer_id = ? AND p.status = 'live'`,
    customer!.id
  );
  return rows.map((r) => r.product_id);
});

export async function getHomepageData() {
  const db = getDb();
  const [settings, blockRows, allLiveRows, featuredReviews, blogPosts] = await Promise.all([
    getCachedPublicStoreSettings(),
    db.all<{ key: string; title: string; body_json: string }>(
      'SELECT key, title, body_json FROM content_blocks'
    ),
    db.all<ProductRow>(
      `SELECT * FROM products WHERE status = 'live' ORDER BY is_featured DESC, id ASC`
    ),
    db.all<ReviewRow & { product_title: string; product_slug: string }>(
      `SELECT r.*, p.title AS product_title, p.slug AS product_slug
       FROM reviews r
       JOIN products p ON p.id = r.product_id
       WHERE r.is_approved = 1 AND r.is_featured_home = 1 AND p.status = 'live'
       ORDER BY r.created_at DESC, r.id DESC
       LIMIT 3`
    ),
    db.all<
      Pick<BlogPostRow, 'id' | 'slug' | 'title' | 'excerpt' | 'cover_url' | 'tag' | 'published_at'>
    >(
      `SELECT id, slug, title, excerpt, cover_url, tag, published_at
       FROM blog_posts
       WHERE is_published = 1
       ORDER BY published_at DESC, id DESC
       LIMIT 3`
    ),
  ]);
  const hideOutOfStock = settings.hide_out_of_stock === 'true';

  const blocks: Record<string, Record<string, unknown>> = {};
  for (const b of blockRows) {
    try {
      blocks[b.key] = JSON.parse(b.body_json || '{}') as Record<string, unknown>;
    } catch {
      blocks[b.key] = {};
    }
  }

  let allProducts = (await hydrateProductsFromDb(db, allLiveRows)).filter(
    (p) => p.variants.length > 0
  );
  if (hideOutOfStock) {
    allProducts = allProducts.filter((p) => p.inStock);
  }

  const newArrivals = allProducts.filter((p) => p.is_new_arrival === 1).slice(0, 4);
  const newArrivalIds = new Set(newArrivals.map((p) => p.id));
  const bestSellerPool = allProducts.filter((p) => p.is_best_seller === 1);
  const distinctBestSellers = bestSellerPool.filter((p) => !newArrivalIds.has(p.id));
  const fallbackDistinct = allProducts.filter(
    (p) => !newArrivalIds.has(p.id) && !distinctBestSellers.some((b) => b.id === p.id)
  );
  const bestSellers = [...distinctBestSellers, ...fallbackDistinct, ...bestSellerPool].slice(0, 4);

  const categoryCounts: Record<string, number> = {
    'Winter Khaddar': 0,
    'Chiffon & Formals': 0,
    'Cotton & Lawn': 0,
    'Kurti Sets': 0,
    'Shawls & Dupattas': 0,
    'Men & Kids': 0,
  };
  const productsBySlug = new Map<string, ProductWithDetails>();
  for (const product of allProducts) {
    productsBySlug.set(product.slug, product);
    if (product.category === 'Men' || product.category === 'Kids') {
      categoryCounts['Men & Kids'] += 1;
    } else if (Object.prototype.hasOwnProperty.call(categoryCounts, product.category)) {
      categoryCounts[product.category] += 1;
    }
  }

  const shopTheLookConfig = normalizeShopTheLookConfig(blocks.shop_the_look);
  const hydratedPieces: HydratedShopTheLookPiece[] = shopTheLookConfig.pieces.map((piece) => {
    const matched = piece.productSlug ? productsBySlug.get(piece.productSlug) : undefined;
    const primaryImage =
      matched?.images.find((img) => img.is_primary === 1)?.url ??
      matched?.images[0]?.url ??
      '';
    const defaultVariant =
      matched?.variants.find((v) => v.stock > 0) ?? matched?.variants[0] ?? null;

    const customTitle = piece.customTitle.trim();
    const customDescription = piece.customDescription.trim();
    const customImageUrl = piece.customImageUrl.trim();

    return {
      ...piece,
      resolvedTitle: customTitle || matched?.title || piece.tag || 'Curated Piece',
      resolvedDescription: customDescription || matched?.subtitle || '',
      resolvedImageUrl: customImageUrl || primaryImage || shopTheLookConfig.mainImageUrl,
      productHref: matched ? `/products/${matched.slug}` : '/collections/all',
      price: matched?.minPrice ?? 0,
      mrp: matched?.minMrp ?? 0,
      defaultVariantId: defaultVariant?.id ?? null,
      defaultVariantSize: defaultVariant?.size ?? '',
      inStock: matched ? matched.inStock : false,
    };
  });

  const shopTheLook: HydratedShopTheLook = {
    config: shopTheLookConfig,
    pieces: hydratedPieces,
  };

  return {
    settings,
    blocks,
    allProducts,
    categoryCounts,
    shopTheLook,
    newArrivals: newArrivals.length > 0 ? newArrivals : allProducts.slice(0, 4),
    bestSellers: bestSellers.length > 0 ? bestSellers : allProducts.slice(0, 4),
    featuredReviews,
    blogPosts,
  };
}

export async function getCollectionWithProducts(slug: string): Promise<{
  collection: CollectionRow;
  products: ProductWithDetails[];
} | null> {
  const db = getDb();
  const settings = await getCachedPublicStoreSettings();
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

    if (!collection) return null;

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

  let products = (await hydrateProductsFromDb(db, rawProducts)).filter(
    (p) => p.variants.length > 0
  );

  if (collection.type === 'rule' && slug !== 'all') {
    let rule: CollectionRule = {};
    try {
      rule = JSON.parse(collection.rule_json || '{}') as CollectionRule;
    } catch {
      rule = {};
    }
    products = products.filter((p) => matchesCollectionRule(p, rule));
  }

  if (hideOutOfStock) {
    products = products.filter((p) => p.inStock);
  }

  return { collection, products };
}
