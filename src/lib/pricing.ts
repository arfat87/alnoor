import type {
  CouponRow,
  PaymentMethod,
  PricingBreakdown,
  PricingItemInput,
  PricingLineAllocation,
  StoreSettings,
} from '@/types/domain';
import { aggregateOrderGst, isIntraStateSupply, round2, splitLineGst } from './gst';

export function isPrepaidMethod(method: PaymentMethod): boolean {
  return method === 'UPI' || method === 'CARD' || method === 'NETBANKING';
}

export function validateCouponForSubtotal(
  coupon: CouponRow | null | undefined,
  subtotal: number,
  now: Date = new Date()
): { valid: boolean; error?: string; discount: number } {
  if (!coupon) {
    return { valid: false, error: 'Coupon not found', discount: 0 };
  }
  if (coupon.is_active !== 1) {
    return { valid: false, error: 'This coupon is currently inactive', discount: 0 };
  }
  if (coupon.starts_at) {
    const startsAt = new Date(coupon.starts_at);
    if (!Number.isNaN(startsAt.getTime()) && now < startsAt) {
      return { valid: false, error: 'This coupon is not active yet', discount: 0 };
    }
  }
  if (coupon.expires_at) {
    const expiresAt = new Date(coupon.expires_at);
    if (!Number.isNaN(expiresAt.getTime()) && now > expiresAt) {
      return { valid: false, error: 'This coupon has expired', discount: 0 };
    }
  }
  if (coupon.usage_limit != null && coupon.used_count >= coupon.usage_limit) {
    return { valid: false, error: 'Coupon usage limit has been reached', discount: 0 };
  }
  if (subtotal < coupon.min_order) {
    return {
      valid: false,
      error: `Minimum order of ₹${coupon.min_order} required for ${coupon.code}`,
      discount: 0,
    };
  }

  let discount = 0;
  if (coupon.type === 'percentage') {
    const raw = round2(subtotal * (coupon.value / 100));
    discount = coupon.max_discount != null ? Math.min(raw, coupon.max_discount) : raw;
    discount = round2(Math.min(discount, subtotal));
  } else if (coupon.type === 'fixed') {
    discount = round2(Math.min(coupon.value, subtotal));
  } else if (coupon.type === 'free_shipping') {
    discount = 0;
  }

  return { valid: true, discount };
}

export function isCodOrderAllowed(params: {
  total: number;
  codAvailableAtPincode: boolean;
  settings: StoreSettings;
}): { allowed: boolean; reason?: string } {
  const codEnabled = (params.settings.cod_enabled ?? 'true') === 'true';
  if (!codEnabled) {
    return { allowed: false, reason: 'Cash on Delivery is currently disabled' };
  }
  if (!params.codAvailableAtPincode) {
    return { allowed: false, reason: 'Cash on Delivery is not available for this pincode' };
  }
  const codMax = Number(params.settings.cod_max_amount ?? 5000);
  if (params.total > codMax) {
    return {
      allowed: false,
      reason: `Cash on Delivery is available only for orders up to ₹${codMax}`,
    };
  }
  return { allowed: true };
}

export function calculateCartTotals(params: {
  items: PricingItemInput[];
  paymentMethod: PaymentMethod;
  coupon?: CouponRow | null;
  shippingState: string;
  settings: StoreSettings;
  pincodeExtraFee?: number;
  now?: Date;
}): PricingBreakdown {
  const { items, paymentMethod, coupon, shippingState, settings } = params;
  const dispatchState = settings.dispatch_state || 'West Bengal';
  const now = params.now ?? new Date();

  const subtotal = round2(
    items.reduce((sum, item) => sum + round2(item.price * item.quantity), 0)
  );
  const mrpTotal = round2(
    items.reduce((sum, item) => sum + round2(item.mrp * item.quantity), 0)
  );
  const totalSavings = round2(Math.max(0, mrpTotal - subtotal));

  let couponApplied = false;
  let couponDiscount = 0;
  let couponError: string | undefined;

  if (coupon) {
    const check = validateCouponForSubtotal(coupon, subtotal, now);
    if (check.valid) {
      couponApplied = true;
      couponDiscount = check.discount;
    } else {
      couponError = check.error;
    }
  }

  const afterCoupon = round2(Math.max(0, subtotal - couponDiscount));

  const prepaidEnabled = (settings.prepaid_discount_enabled ?? 'true') === 'true';
  const prepaidPct = Number(settings.prepaid_discount_pct ?? 5);
  const prepaidDiscount =
    isPrepaidMethod(paymentMethod) && prepaidEnabled && prepaidPct > 0 && afterCoupon > 0
      ? round2(Math.min(afterCoupon, round2(afterCoupon * (prepaidPct / 100))))
      : 0;

  const totalDiscount = round2(couponDiscount + prepaidDiscount);

  const freeShippingThreshold = Number(settings.free_shipping_threshold ?? 1499);
  const standardShippingFee = Number(settings.standard_shipping_fee ?? 99);
  const freeByCoupon = couponApplied && coupon?.type === 'free_shipping';

  const baseShippingFee =
    items.length === 0 || afterCoupon >= freeShippingThreshold || freeByCoupon
      ? 0
      : round2(standardShippingFee);

  const pincodeExtraFee =
    items.length === 0 ? 0 : round2(Math.max(0, params.pincodeExtraFee ?? 0));

  const shippingFee = round2(baseShippingFee + pincodeExtraFee);
  const freeShippingGap =
    afterCoupon >= freeShippingThreshold || freeByCoupon
      ? 0
      : round2(freeShippingThreshold - afterCoupon);

  const codFee =
    paymentMethod === 'COD' && items.length > 0
      ? round2(Math.max(0, Number(settings.cod_fee ?? 0)))
      : 0;

  const total = round2(subtotal - couponDiscount - prepaidDiscount + shippingFee + codFee);
  const codMaxAmount = Number(settings.cod_max_amount ?? 5000);
  const codEnabled = (settings.cod_enabled ?? 'true') === 'true';
  const codAllowedByAmount = codEnabled && total <= codMaxAmount;

  // Proportional line discount allocation with rounding remainder on the last line
  const lines: PricingLineAllocation[] = [];
  let allocatedSoFar = 0;

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const grossLineTotal = round2(item.price * item.quantity);
    const isLast = i === items.length - 1;

    let allocatedDiscount = 0;
    if (totalDiscount > 0 && subtotal > 0) {
      if (isLast) {
        allocatedDiscount = round2(totalDiscount - allocatedSoFar);
      } else {
        allocatedDiscount = round2((grossLineTotal / subtotal) * totalDiscount);
        allocatedSoFar = round2(allocatedSoFar + allocatedDiscount);
      }
    }

    const lineTotal = round2(Math.max(0, grossLineTotal - allocatedDiscount));
    const gstSplit = splitLineGst({
      lineTotalInclusive: lineTotal,
      gstRate: item.gstRate,
      dispatchState,
      shippingState,
    });

    lines.push({
      grossLineTotal,
      allocatedDiscount,
      lineTotal,
      ...gstSplit,
    });
  }

  const gstTotals = aggregateOrderGst(lines);

  return {
    subtotal,
    mrpTotal,
    totalSavings,
    couponCode: couponApplied && coupon ? coupon.code : null,
    couponDiscount,
    couponApplied,
    couponError,
    afterCoupon,
    prepaidDiscount,
    totalDiscount,
    baseShippingFee,
    pincodeExtraFee,
    shippingFee,
    freeShippingThreshold,
    freeShippingGap,
    codFee,
    codMaxAmount,
    codAllowedByAmount,
    taxableAmount: gstTotals.taxableAmount,
    taxAmount: gstTotals.taxAmount,
    cgstAmount: gstTotals.cgstAmount,
    sgstAmount: gstTotals.sgstAmount,
    igstAmount: gstTotals.igstAmount,
    isIntraState: isIntraStateSupply(dispatchState, shippingState),
    total,
    lines,
  };
}
