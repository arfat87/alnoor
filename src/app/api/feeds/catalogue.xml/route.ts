import { NextResponse } from 'next/server';
import { getDb } from '@/db';
import type { ProductImageRow, ProductRow, VariantRow } from '@/types/domain';

export const dynamic = 'force-dynamic';

const ORIGIN_FALLBACK = 'Designed in the Pakistani style · Made in India';

function escapeXml(value: string | number): string {
  return String(value ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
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

  const itemXmlParts: string[] = [];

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
      const availability = variant.stock > 0 ? 'in_stock' : 'out_of_stock';
      const salePriceTag =
        variant.price < variant.mrp
          ? `\n      <g:sale_price>${variant.price.toFixed(2)} INR</g:sale_price>`
          : '';

      itemXmlParts.push(`    <item>
      <g:id>${escapeXml(variant.sku)}</g:id>
      <g:item_group_id>${escapeXml(product.slug)}</g:item_group_id>
      <g:title>${escapeXml(product.title)}</g:title>
      <g:description>${escapeXml(safeDescription)}</g:description>
      <g:link>${escapeXml(productLink)}</g:link>
      <g:image_link>${escapeXml(imageLink)}</g:image_link>
      <g:availability>${availability}</g:availability>
      <g:condition>new</g:condition>
      <g:price>${variant.mrp.toFixed(2)} INR</g:price>${salePriceTag}
      <g:brand>ALNOOR</g:brand>
      <g:google_product_category>${escapeXml(googleCategory)}</g:google_product_category>
      <g:product_type>${escapeXml(product.category)}</g:product_type>
      <g:size>${escapeXml(variant.size)}</g:size>
      <g:color>${escapeXml(product.colour)}</g:color>
      <g:material>${escapeXml(product.fabric)}</g:material>
      <g:custom_label_0>${escapeXml(originStatement)}</g:custom_label_0>
    </item>`);
    }
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
  <channel>
    <title>ALNOOR Product Catalogue</title>
    <link>${escapeXml(siteUrl)}</link>
    <description>${escapeXml(`${ORIGIN_FALLBACK} — ALNOOR Pakistani-style Ethnic Wear`)}</description>
${itemXmlParts.join('\n')}
  </channel>
</rss>
`;

  return new NextResponse(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}
