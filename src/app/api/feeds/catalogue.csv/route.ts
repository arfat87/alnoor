import { NextResponse } from 'next/server';
import { getDb } from '@/db';
import type { ProductImageRow, ProductRow, VariantRow } from '@/types/domain';

export const dynamic = 'force-dynamic';

const ORIGIN_FALLBACK = 'Designed in the Pakistani style · Made in India';

function escapeCsvCell(value: string | number): string {
  if (value === null || value === undefined) return '';
  let str = String(value);
  const trimmed = str.trimStart();
  const isNegativeNumber = typeof value === 'number' && Number.isFinite(value) && value < 0;
  if (!isNegativeNumber && (/^[=+\-@\t\r]/.test(str) || /^[=+\-@\t\r]/.test(trimmed))) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function resolveSiteUrl(request: Request): string {
  const envUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (envUrl) {
    return envUrl.replace(/\/+$/, '');
  }
  return new URL(request.url).origin.replace(/\/+$/, '');
}

function buildAbsoluteUrl(siteUrl: string, assetPath: string): string {
  if (!assetPath) return `${siteUrl}/images/hero-winter.webp`;
  if (/^https?:\/\//i.test(assetPath)) return assetPath;
  const normalized = assetPath.startsWith('/') ? assetPath : `/${assetPath}`;
  return `${siteUrl}${normalized}`;
}

export async function GET(request: Request): Promise<NextResponse> {
  const db = getDb();
  const siteUrl = resolveSiteUrl(request);

  const [products, images, variants] = await Promise.all([
    db.all<ProductRow>(
      `SELECT * FROM products
       WHERE status = 'live'
       ORDER BY id ASC`
    ),
    db.all<ProductImageRow>(
      `SELECT * FROM product_images
       ORDER BY is_primary DESC, sort_order ASC, id ASC`
    ),
    db.all<VariantRow>(
      `SELECT * FROM variants
       WHERE is_active = 1
       ORDER BY id ASC`
    ),
  ]);

  const primaryImageByProduct = new Map<number, string>();
  for (const img of images) {
    if (!primaryImageByProduct.has(img.product_id)) {
      primaryImageByProduct.set(img.product_id, img.url);
    }
  }

  const variantsByProduct = new Map<number, VariantRow[]>();
  for (const variant of variants) {
    const list = variantsByProduct.get(variant.product_id) ?? [];
    list.push(variant);
    variantsByProduct.set(variant.product_id, list);
  }

  const headers = [
    'id',
    'item_group_id',
    'title',
    'description',
    'availability',
    'condition',
    'price',
    'sale_price',
    'link',
    'image_link',
    'brand',
    'google_product_category',
    'product_type',
    'size',
    'color',
    'material',
    'origin_statement',
    'hsn_code',
  ];

  const rows: string[] = [headers.map(escapeCsvCell).join(',')];

  for (const product of products) {
    const productVariants = variantsByProduct.get(product.id) ?? [];
    if (productVariants.length === 0) continue;

    const originStatement = product.origin_statement?.trim() || ORIGIN_FALLBACK;
    const rawDesc = product.description?.includes(originStatement)
      ? product.description
      : `${originStatement}. ${product.description}`;
    const safeDescription = rawDesc.replace(/made in pakistan/gi, ORIGIN_FALLBACK);

    const imageLink = buildAbsoluteUrl(
      siteUrl,
      primaryImageByProduct.get(product.id) || '/images/hero-winter.webp'
    );
    const productLink = `${siteUrl}/products/${encodeURIComponent(product.slug)}`;
    const googleCategory =
      product.category === 'Shawls & Dupattas'
        ? 'Apparel & Accessories > Clothing Accessories > Scarves & Shawls'
        : 'Apparel & Accessories > Clothing > Traditional & Ceremonial Clothing';

    for (const variant of productVariants) {
      const availability = variant.stock > 0 ? 'in stock' : 'out of stock';
      const regularPrice = `${variant.mrp.toFixed(2)} INR`;
      const salePrice =
        variant.price < variant.mrp ? `${variant.price.toFixed(2)} INR` : '';

      rows.push(
        [
          variant.sku,
          product.slug,
          product.title,
          safeDescription,
          availability,
          'new',
          regularPrice,
          salePrice,
          productLink,
          imageLink,
          'ALNOOR',
          googleCategory,
          product.category,
          variant.size,
          product.colour,
          product.fabric,
          originStatement,
          product.hsn_code,
        ]
          .map(escapeCsvCell)
          .join(',')
      );
    }
  }

  const csvBody = rows.join('\r\n');

  return new NextResponse(csvBody, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'inline; filename="alnoor-catalogue.csv"',
      'Cache-Control': 'no-store',
    },
  });
}
