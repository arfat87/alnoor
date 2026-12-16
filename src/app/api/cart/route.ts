import { NextRequest, NextResponse } from 'next/server';
import { getDb, getStoreSettings, type AlnoorDb } from '@/db';
import {
  getCartToken,
  getCurrentCustomer,
  getOrCreateCartToken,
} from '@/lib/auth';
import { checkPincode } from '@/lib/adapters/shiprocket';
import { calculateCartTotals, validateCouponForSubtotal } from '@/lib/pricing';
import { ApiError, handleApiError } from '@/lib/rbac';
import {
  cartMutationSchema,
  indianPincodeSchema,
  paymentMethodSchema,
} from '@/lib/validators';
import type {
  CartItemWithProduct,
  CartRow,
  CartSummary,
  CouponRow,
  PaymentMethod,
} from '@/types/domain';

export const dynamic = 'force-dynamic';

async function loadCartItems(db: AlnoorDb, cartId: number): Promise<CartItemWithProduct[]> {
  return db.all<CartItemWithProduct>(
    `SELECT
       ci.id,
       ci.cart_id,
       ci.variant_id,
       ci.quantity,
       p.id AS product_id,
       p.slug,
       p.title,
       p.category,
       p.fabric,
       p.stitch_type,
       p.colour,
       p.swatch_hex,
       p.hsn_code,
       p.gst_rate,
       v.size,
       v.sku,
       v.price,
       v.mrp,
       v.stock,
       COALESCE(
         (SELECT url FROM product_images pi
          WHERE pi.product_id = p.id
          ORDER BY pi.is_primary DESC, pi.sort_order ASC, pi.id ASC
          LIMIT 1),
         ''
       ) AS image_url
     FROM cart_items ci
     JOIN variants v ON v.id = ci.variant_id
     JOIN products p ON p.id = v.product_id
     WHERE ci.cart_id = ? AND v.is_active = 1 AND p.status = 'live'
     ORDER BY ci.id ASC`,
    cartId
  );
}

async function buildCartSummary(
  db: AlnoorDb,
  token: string,
  cart: CartRow | undefined,
  opts: {
    paymentMethod?: PaymentMethod;
    shippingState?: string;
    pincode?: string;
  }
): Promise<CartSummary> {
  const settings = await getStoreSettings(db);
  const items = cart ? await loadCartItems(db, cart.id) : [];

  let shippingState = opts.shippingState?.trim() || '';
  let pincodeExtraFee = 0;

  if (opts.pincode && indianPincodeSchema.safeParse(opts.pincode).success) {
    const pin = await checkPincode(opts.pincode);
    if (!shippingState) {
      shippingState = pin.state;
    }
    pincodeExtraFee = pin.extraShippingFee;
  }

  let coupon: CouponRow | null = null;
  if (cart?.coupon_code) {
    coupon =
      (await db.get<CouponRow>(
        'SELECT * FROM coupons WHERE UPPER(code) = UPPER(?) LIMIT 1',
        cart.coupon_code
      )) ?? null;
  }

  const pricing = calculateCartTotals({
    items: items.map((i) => ({
      price: i.price,
      mrp: i.mrp,
      quantity: i.quantity,
      gstRate: i.gst_rate,
    })),
    paymentMethod: opts.paymentMethod ?? 'UPI',
    coupon,
    shippingState,
    settings,
    pincodeExtraFee,
  });

  const itemCount = items.reduce((sum, i) => sum + i.quantity, 0);

  return {
    token,
    items,
    itemCount,
    pricing,
  };
}

function parsePreviewOpts(params: {
  paymentMethod?: unknown;
  shippingState?: unknown;
  pincode?: unknown;
}): {
  paymentMethod: PaymentMethod;
  shippingState: string;
  pincode: string;
} {
  const pmParsed = paymentMethodSchema.safeParse(params.paymentMethod);
  return {
    paymentMethod: pmParsed.success ? pmParsed.data : 'UPI',
    shippingState:
      typeof params.shippingState === 'string' ? params.shippingState.trim() : '',
    pincode: typeof params.pincode === 'string' ? params.pincode.trim() : '',
  };
}

export async function GET(request: NextRequest) {
  try {
    const db = getDb();
    const token = await getCartToken();
    const { searchParams } = new URL(request.url);
    const previewOpts = parsePreviewOpts({
      paymentMethod: searchParams.get('paymentMethod'),
      shippingState: searchParams.get('shippingState'),
      pincode: searchParams.get('pincode'),
    });

    if (!token) {
      return NextResponse.json(await buildCartSummary(db, '', undefined, previewOpts));
    }

    const cart = await db.get<CartRow>(
      'SELECT * FROM carts WHERE token = ? LIMIT 1',
      token
    );

    return NextResponse.json(await buildCartSummary(db, token, cart, previewOpts));
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const rawBody = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const mutation = cartMutationSchema.parse(rawBody);
    const previewOpts = parsePreviewOpts({
      paymentMethod: rawBody.paymentMethod,
      shippingState: rawBody.shippingState,
      pincode: rawBody.pincode,
    });

    const db = getDb();
    const token = await getOrCreateCartToken();
    const customer = await getCurrentCustomer();
    const nowIso = new Date().toISOString();

    let cart = await db.get<CartRow>(
      'SELECT * FROM carts WHERE token = ? LIMIT 1',
      token
    );

    if (!cart) {
      const insertRes = await db.run(
        `INSERT INTO carts (token, customer_id, coupon_code, created_at, updated_at)
         VALUES (?, ?, NULL, ?, ?)`,
        token,
        customer?.id ?? null,
        nowIso,
        nowIso
      );
      cart = await db.get<CartRow>(
        'SELECT * FROM carts WHERE id = ?',
        Number(insertRes.lastInsertRowid)
      );
    } else if (customer && cart.customer_id == null) {
      await db.run(
        'UPDATE carts SET customer_id = ?, updated_at = ? WHERE id = ?',
        customer.id,
        nowIso,
        cart.id
      );
      cart.customer_id = customer.id;
    }

    if (!cart) {
      throw new ApiError('Failed to initialize cart', 500, 'CART_INIT_FAILED');
    }

    if (mutation.action === 'add') {
      const variant = await db.get<{
        id: number;
        size: string;
        stock: number;
        title: string;
      }>(
        `SELECT v.id, v.size, v.stock, p.title
         FROM variants v
         JOIN products p ON p.id = v.product_id
         WHERE v.id = ? AND v.is_active = 1 AND p.status = 'live'
         LIMIT 1`,
        mutation.variantId
      );

      if (!variant) {
        throw new ApiError('Selected product variant is unavailable', 404, 'VARIANT_NOT_FOUND');
      }

      const existing = await db.get<{ id: number; quantity: number }>(
        'SELECT id, quantity FROM cart_items WHERE cart_id = ? AND variant_id = ?',
        cart.id,
        variant.id
      );

      const targetQty = (existing?.quantity ?? 0) + mutation.quantity;
      if (variant.stock <= 0 || targetQty > variant.stock) {
        throw new ApiError(
          variant.stock <= 0
            ? `${variant.title} (${variant.size}) is currently out of stock`
            : `Only ${variant.stock} left in stock for ${variant.title} (${variant.size})`,
          409,
          'INSUFFICIENT_STOCK'
        );
      }

      if (existing) {
        await db.run(
          'UPDATE cart_items SET quantity = ? WHERE id = ?',
          targetQty,
          existing.id
        );
      } else {
        await db.run(
          `INSERT INTO cart_items (cart_id, variant_id, quantity, created_at)
           VALUES (?, ?, ?, ?)`,
          cart.id,
          variant.id,
          targetQty,
          nowIso
        );
      }
      await db.run('UPDATE carts SET updated_at = ? WHERE id = ?', nowIso, cart.id);
    } else if (mutation.action === 'update') {
      if (mutation.quantity === 0) {
        await db.run(
          'DELETE FROM cart_items WHERE cart_id = ? AND variant_id = ?',
          cart.id,
          mutation.variantId
        );
      } else {
        const variant = await db.get<{
          id: number;
          size: string;
          stock: number;
          title: string;
        }>(
          `SELECT v.id, v.size, v.stock, p.title
           FROM variants v
           JOIN products p ON p.id = v.product_id
           WHERE v.id = ? AND v.is_active = 1 AND p.status = 'live'
           LIMIT 1`,
          mutation.variantId
        );

        if (!variant) {
          throw new ApiError('Product variant not found', 404, 'VARIANT_NOT_FOUND');
        }
        if (mutation.quantity > variant.stock) {
          throw new ApiError(
            `Only ${variant.stock} left in stock for ${variant.title} (${variant.size})`,
            409,
            'INSUFFICIENT_STOCK'
          );
        }

        const existing = await db.get<{ id: number }>(
          'SELECT id FROM cart_items WHERE cart_id = ? AND variant_id = ?',
          cart.id,
          variant.id
        );

        if (existing) {
          await db.run(
            'UPDATE cart_items SET quantity = ? WHERE id = ?',
            mutation.quantity,
            existing.id
          );
        } else {
          await db.run(
            `INSERT INTO cart_items (cart_id, variant_id, quantity, created_at)
             VALUES (?, ?, ?, ?)`,
            cart.id,
            variant.id,
            mutation.quantity,
            nowIso
          );
        }
      }
      await db.run('UPDATE carts SET updated_at = ? WHERE id = ?', nowIso, cart.id);
    } else if (mutation.action === 'remove') {
      await db.run(
        'DELETE FROM cart_items WHERE cart_id = ? AND variant_id = ?',
        cart.id,
        mutation.variantId
      );
      await db.run('UPDATE carts SET updated_at = ? WHERE id = ?', nowIso, cart.id);
    } else if (mutation.action === 'apply_coupon') {
      const code = mutation.couponCode.trim().toUpperCase();
      const coupon = await db.get<CouponRow>(
        'SELECT * FROM coupons WHERE UPPER(code) = ? LIMIT 1',
        code
      );

      const items = await loadCartItems(db, cart.id);
      const subtotal = items.reduce((s, i) => s + i.price * i.quantity, 0);
      const check = validateCouponForSubtotal(coupon, subtotal);
      if (!check.valid || !coupon) {
        throw new ApiError(check.error || 'Invalid coupon code', 400, 'INVALID_COUPON');
      }

      await db.run(
        'UPDATE carts SET coupon_code = ?, updated_at = ? WHERE id = ?',
        coupon.code,
        nowIso,
        cart.id
      );
    } else if (mutation.action === 'remove_coupon') {
      await db.run(
        'UPDATE carts SET coupon_code = NULL, updated_at = ? WHERE id = ?',
        nowIso,
        cart.id
      );
    } else if (mutation.action === 'clear') {
      await db.run('DELETE FROM cart_items WHERE cart_id = ?', cart.id);
      await db.run(
        'UPDATE carts SET coupon_code = NULL, updated_at = ? WHERE id = ?',
        nowIso,
        cart.id
      );
    }

    const updatedCart = await db.get<CartRow>(
      'SELECT * FROM carts WHERE id = ? LIMIT 1',
      cart.id
    );

    return NextResponse.json(await buildCartSummary(db, token, updatedCart, previewOpts));
  } catch (err) {
    return handleApiError(err);
  }
}
