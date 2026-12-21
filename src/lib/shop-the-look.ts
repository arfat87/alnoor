export interface ShopTheLookPiece {
  id: string;
  tag: string;
  productSlug: string;
  customTitle: string;
  customDescription: string;
  customImageUrl: string;
  hotspotX: number;
  hotspotY: number;
  includeInBundle: boolean;
}

export interface ShopTheLookConfig {
  enabled: boolean;
  eyebrow: string;
  heading: string;
  description: string;
  mainImageUrl: string;
  bundleEyebrow: string;
  bundleTitle: string;
  bundleSubtitle: string;
  bundleDiscountAmount: number;
  bundleCouponCode: string;
  bundleCtaLabel: string;
  pieces: ShopTheLookPiece[];
}

export interface HydratedShopTheLookPiece extends ShopTheLookPiece {
  resolvedTitle: string;
  resolvedDescription: string;
  resolvedImageUrl: string;
  productHref: string;
  price: number;
  mrp: number;
  defaultVariantId: number | null;
  defaultVariantSize: string;
  inStock: boolean;
}

export interface HydratedShopTheLook {
  config: ShopTheLookConfig;
  pieces: HydratedShopTheLookPiece[];
}

export const DEFAULT_SHOP_THE_LOOK: ShopTheLookConfig = {
  enabled: true,
  eyebrow: 'Shop The Look · Curated Ensemble',
  heading: 'The Royal Winter Mehfil Edit',
  description:
    'Tap any numbered pin on the lookbook to inspect each piece, or add the complete ensemble to your bag in one click.',
  mainImageUrl: '/images/noor-khaddar.webp',
  bundleEyebrow: 'Complete Ensemble Offer',
  bundleTitle: 'Pair the curated pieces & save ₹200 with WINTER200',
  bundleSubtitle:
    'Extra 5% off prepaid UPI & Cards · Complimentary Zari Potli on orders ₹3,999+',
  bundleDiscountAmount: 200,
  bundleCouponCode: 'WINTER200',
  bundleCtaLabel: 'Add Full Look',
  pieces: [
    {
      id: 'piece-1',
      tag: 'Piece 1 · Centerpiece',
      productSlug: 'noor-khaddar-suit',
      customTitle: '',
      customDescription: '',
      customImageUrl: '',
      hotspotX: 48,
      hotspotY: 34,
      includeInBundle: true,
    },
    {
      id: 'piece-2',
      tag: 'Piece 2 · Layering Shawl',
      productSlug: 'aayat-jamawar-shawl',
      customTitle: '',
      customDescription: '',
      customImageUrl: '',
      hotspotX: 68,
      hotspotY: 56,
      includeInBundle: true,
    },
    {
      id: 'piece-3',
      tag: 'Piece 3 · Festive Accent',
      productSlug: 'zari-organza-dupatta',
      customTitle: '',
      customDescription: '',
      customImageUrl: '',
      hotspotX: 33,
      hotspotY: 74,
      includeInBundle: false,
    },
  ],
};

function clampHotspot(value: unknown, fallback: number): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(95, Math.max(5, Math.round(num)));
}

function asString(value: unknown, fallback: string): string {
  return typeof value === 'string' ? value : fallback;
}

function asNonEmptyString(value: unknown, fallback: string): string {
  if (typeof value === 'string' && value.trim().length > 0) {
    return value.trim();
  }
  return fallback;
}

function normalizePiece(raw: unknown, index: number): ShopTheLookPiece {
  const obj =
    raw && typeof raw === 'object' && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};

  return {
    id: asNonEmptyString(obj.id, `piece-${index + 1}`),
    tag: asString(obj.tag, `Piece ${index + 1}`),
    productSlug: typeof obj.productSlug === 'string' ? obj.productSlug.trim() : '',
    customTitle: asString(obj.customTitle, ''),
    customDescription: asString(obj.customDescription, ''),
    customImageUrl: typeof obj.customImageUrl === 'string' ? obj.customImageUrl.trim() : '',
    hotspotX: clampHotspot(obj.hotspotX, 50),
    hotspotY: clampHotspot(obj.hotspotY, 50),
    includeInBundle:
      typeof obj.includeInBundle === 'boolean' ? obj.includeInBundle : true,
  };
}

export function normalizeShopTheLookConfig(raw: unknown): ShopTheLookConfig {
  const obj =
    raw && typeof raw === 'object' && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};

  const rawDiscount =
    typeof obj.bundleDiscountAmount === 'number'
      ? obj.bundleDiscountAmount
      : typeof obj.bundleDiscountAmount === 'string' && obj.bundleDiscountAmount.trim() !== ''
      ? Number(obj.bundleDiscountAmount)
      : DEFAULT_SHOP_THE_LOOK.bundleDiscountAmount;

  const bundleDiscountAmount = Number.isFinite(rawDiscount)
    ? Math.max(0, rawDiscount)
    : DEFAULT_SHOP_THE_LOOK.bundleDiscountAmount;

  const pieces: ShopTheLookPiece[] = Array.isArray(obj.pieces)
    ? obj.pieces
        .filter((item) => item && typeof item === 'object' && !Array.isArray(item))
        .map((item, idx) => normalizePiece(item, idx))
    : DEFAULT_SHOP_THE_LOOK.pieces.map((p) => ({ ...p }));

  return {
    enabled:
      typeof obj.enabled === 'boolean' ? obj.enabled : DEFAULT_SHOP_THE_LOOK.enabled,
    eyebrow: asString(obj.eyebrow, DEFAULT_SHOP_THE_LOOK.eyebrow),
    heading: asString(obj.heading, DEFAULT_SHOP_THE_LOOK.heading),
    description: asString(obj.description, DEFAULT_SHOP_THE_LOOK.description),
    mainImageUrl: asNonEmptyString(obj.mainImageUrl, DEFAULT_SHOP_THE_LOOK.mainImageUrl),
    bundleEyebrow: asString(obj.bundleEyebrow, DEFAULT_SHOP_THE_LOOK.bundleEyebrow),
    bundleTitle: asString(obj.bundleTitle, DEFAULT_SHOP_THE_LOOK.bundleTitle),
    bundleSubtitle: asString(obj.bundleSubtitle, DEFAULT_SHOP_THE_LOOK.bundleSubtitle),
    bundleDiscountAmount,
    bundleCouponCode:
      typeof obj.bundleCouponCode === 'string'
        ? obj.bundleCouponCode.trim()
        : DEFAULT_SHOP_THE_LOOK.bundleCouponCode,
    bundleCtaLabel: asNonEmptyString(
      obj.bundleCtaLabel,
      DEFAULT_SHOP_THE_LOOK.bundleCtaLabel
    ),
    pieces,
  };
}
