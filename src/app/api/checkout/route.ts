import { NextRequest, NextResponse } from 'next/server';
import { getDb, getStoreSettings } from '@/db';
import { createRazorpayOrder } from '@/lib/adapters/razorpay';
import { checkPincode } from '@/lib/adapters/shiprocket';
import {
  generateReceiptToken,
  getCartToken,
  getCurrentCustomer,
} from '@/lib/auth';
import { round2 } from '@/lib/gst';
import { notifyOrderLifecycle } from '@/lib/notifications';
import {
  calculateCartTotals,
  isCodOrderAllowed,
  isPrepaidMethod,
  validateCouponForSubtotal,
} from '@/lib/pricing';
import { enforceRateLimit, getClientIp } from '@/lib/rate-limit';
import { ApiError, handleApiError } from '@/lib/rbac';
import { checkoutSchema } from '@/lib/validators';
import type {
  CartRow,
  CouponRow,
  GstRate,
  OrderItemRow,
  OrderPaymentStatus,
  OrderRow,
  OrderStatus,
  PaymentRow,
  RazorpayOrderResult,
} from '@/types/domain';

export const dynamic = 'force-dynamic';

const STALE_PENDING_PAYMENT_MS = 30 * 60 * 1000;

interface CheckoutVariantRow {
  id: number;
  product_id: number;
  size: string;
  sku: string;
  price: number;
  mrp: number;
  stock: number;
  low_stock_threshold: number;
  is_active: number;
  title: string;
  hsn_code: string;
  gst_rate: GstRate;
  product_status: string;
}

export async function POST(request: NextRequest) {
  try {
    const rawBody = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const parsed = checkoutSchema.parse(rawBody);

    const db = getDb();
    const ip = getClientIp(request);
    await enforceRateLimit(db, `checkout:${ip}`, 25, 300);

    const settings = await getStoreSettings(db);
    const cartToken = await getCartToken();
    const loggedInCustomer = await getCurrentCustomer();

    const pincodeInfo = await checkPincode(parsed.shippingPincode);
    if (!pincodeInfo.serviceable) {
      throw new ApiError(
        `Sorry, delivery is currently unavailable for pincode ${parsed.shippingPincode}`,
        400,
        'PINCODE_UNSERVICEABLE'
      );
    }

    const cart = cartToken
      ? await db.get<CartRow>('SELECT * FROM carts WHERE token = ? LIMIT 1', cartToken)
      : undefined;

    let requestedItems: Array<{ variantId: number; quantity: number }> = [];
    if (parsed.items && parsed.items.length > 0) {
      const qtyMap = new Map<number, number>();
      for (const item of parsed.items) {
        qtyMap.set(item.variantId, (qtyMap.get(item.variantId) ?? 0) + item.quantity);
      }
      requestedItems = Array.from(qtyMap.entries()).map(([variantId, quantity]) => ({
        variantId,
        quantity,
      }));
    } else if (cart) {
      const cartRows = await db.all<{ variant_id: number; quantity: number }>(
        'SELECT variant_id, quantity FROM cart_items WHERE cart_id = ? ORDER BY id ASC',
        cart.id
      );
      requestedItems = cartRows.map((r) => ({
        variantId: r.variant_id,
        quantity: r.quantity,
      }));
    }

    if (requestedItems.length === 0) {
      throw new ApiError('Your cart is empty', 400, 'EMPTY_CART');
    }

    const rawCouponInput =
      parsed.couponCode !== undefined ? parsed.couponCode : cart?.coupon_code;
    const effectiveCouponCode = rawCouponInput?.trim()
      ? rawCouponInput.trim().toUpperCase()
      : null;

    const shippingState = parsed.shippingState.trim() || pincodeInfo.state;
    const shippingName = parsed.shippingName?.trim() || parsed.customerName;
    const shippingPhone = parsed.shippingPhone || parsed.customerPhone;
    const dispatchState = settings.dispatch_state || 'West Bengal';
    const isPrepaid = isPrepaidMethod(parsed.paymentMethod);

    const privacyConsent =
      typeof rawBody.privacyConsent === 'boolean' ? rawBody.privacyConsent : undefined;
    const marketingConsent =
      typeof rawBody.marketingConsent === 'boolean' ? rawBody.marketingConsent : undefined;

    const receiptToken = generateReceiptToken();

    const result = await db.transaction(async (tx) => {
      const nowIso = new Date().toISOString();

      // 0. Auto-restock stale Pending Payment orders (>30 min old) before checking stock
      const staleCutoffIso = new Date(Date.now() - STALE_PENDING_PAYMENT_MS).toISOString();
      const staleOrders = await tx.all<{ id: number }>(
        `SELECT id FROM orders
         WHERE status = 'Pending Payment'
           AND stock_restocked = 0
           AND created_at < ?`,
        staleCutoffIso
      );

      for (const stale of staleOrders) {
        const updateRes = await tx.run(
          `UPDATE orders
           SET status = 'Cancelled',
               payment_status = 'failed',
               stock_restocked = 1,
               updated_at = ?
           WHERE id = ? AND status = 'Pending Payment' AND stock_restocked = 0`,
          nowIso,
          stale.id
        );
        if (updateRes.changes > 0) {
          const staleItems = await tx.all<{ variant_id: number; quantity: number }>(
            'SELECT variant_id, quantity FROM order_items WHERE order_id = ?',
            stale.id
          );
          for (const si of staleItems) {
            await tx.run(
              'UPDATE variants SET stock = stock + ? WHERE id = ?',
              si.quantity,
              si.variant_id
            );
          }
          await tx.run(
            `UPDATE payments
             SET status = 'failed', updated_at = ?
             WHERE order_id = ? AND status IN ('created', 'authorized')`,
            nowIso,
            stale.id
          );
        }
      }

      // 1. Resolve variants & verify active/live status
      const resolvedItems: Array<{ variant: CheckoutVariantRow; quantity: number }> = [];
      for (const reqItem of requestedItems) {
        const v = await tx.get<CheckoutVariantRow>(
          `SELECT v.*, p.title, p.hsn_code, p.gst_rate, p.status AS product_status
           FROM variants v
           JOIN products p ON p.id = v.product_id
           WHERE v.id = ?
           LIMIT 1`,
          reqItem.variantId
        );
        if (!v || v.is_active !== 1 || v.product_status !== 'live') {
          throw new ApiError(
            'One or more items in your bag are no longer available',
            400,
            'VARIANT_UNAVAILABLE'
          );
        }
        resolvedItems.push({ variant: v, quantity: reqItem.quantity });
      }

      // 2. Validate & atomically increment coupon usage
      let coupon: CouponRow | null = null;
      if (effectiveCouponCode) {
        const foundCoupon = await tx.get<CouponRow>(
          'SELECT * FROM coupons WHERE UPPER(code) = ? LIMIT 1',
          effectiveCouponCode
        );

        const rawSubtotal = round2(
          resolvedItems.reduce((s, i) => s + round2(i.variant.price * i.quantity), 0)
        );
        const couponCheck = validateCouponForSubtotal(foundCoupon, rawSubtotal);
        if (!couponCheck.valid || !foundCoupon) {
          throw new ApiError(
            couponCheck.error || 'Invalid coupon code',
            400,
            'INVALID_COUPON'
          );
        }

        const couponUpdate = await tx.run(
          `UPDATE coupons
           SET used_count = used_count + 1
           WHERE id = ?
             AND is_active = 1
             AND (usage_limit IS NULL OR used_count < usage_limit)`,
          foundCoupon.id
        );

        if (couponUpdate.changes === 0) {
          throw new ApiError(
            'Coupon usage limit has been reached',
            409,
            'COUPON_EXHAUSTED'
          );
        }
        coupon = foundCoupon;
      }

      // 3. Calculate pricing breakdown & enforce COD cap
      const pricing = calculateCartTotals({
        items: resolvedItems.map((i) => ({
          price: i.variant.price,
          mrp: i.variant.mrp,
          quantity: i.quantity,
          gstRate: i.variant.gst_rate,
        })),
        paymentMethod: parsed.paymentMethod,
        coupon,
        shippingState,
        settings,
        pincodeExtraFee: pincodeInfo.extraShippingFee,
      });

      if (parsed.paymentMethod === 'COD') {
        const codCheck = isCodOrderAllowed({
          total: pricing.total,
          codAvailableAtPincode: pincodeInfo.codAvailable,
          settings,
        });
        if (!codCheck.allowed) {
          throw new ApiError(
            codCheck.reason || 'Cash on Delivery is not available for this order',
            400,
            'COD_NOT_ALLOWED'
          );
        }
      }

      // 4. Atomically decrement variants.stock
      const lowStockAlerts: Array<{
        sku: string;
        title: string;
        size: string;
        stock: number;
        threshold: number;
      }> = [];

      for (const item of resolvedItems) {
        const stockRes = await tx.run(
          `UPDATE variants
           SET stock = stock - ?
           WHERE id = ? AND stock >= ?`,
          item.quantity,
          item.variant.id,
          item.quantity
        );
        if (stockRes.changes === 0) {
          throw new ApiError(
            `Insufficient stock for ${item.variant.title} (${item.variant.size})`,
            409,
            'INSUFFICIENT_STOCK'
          );
        }
        const remainingStock = item.variant.stock - item.quantity;
        if (remainingStock <= item.variant.low_stock_threshold) {
          lowStockAlerts.push({
            sku: item.variant.sku,
            title: item.variant.title,
            size: item.variant.size,
            stock: remainingStock,
            threshold: item.variant.low_stock_threshold,
          });
        }
      }

      // 5. Upsert customer safely (C5: guests cannot overwrite existing customer name/email or inject addresses)
      let customerId: number;
      let isNewGuestCustomer = false;
      const existingCustomer = await tx.get<{
        id: number;
        name: string;
        email: string | null;
      }>(
        'SELECT id, name, email FROM customers WHERE phone = ? LIMIT 1',
        parsed.customerPhone
      );

      if (existingCustomer) {
        customerId = existingCustomer.id;
        const isAuthenticatedOwner =
          loggedInCustomer !== null && loggedInCustomer.id === existingCustomer.id;

        if (isAuthenticatedOwner) {
          await tx.run(
            `UPDATE customers
             SET name = CASE WHEN ? != '' THEN ? ELSE name END,
                 email = CASE WHEN ? != '' THEN ? ELSE email END,
                 updated_at = ?
             WHERE id = ?`,
            parsed.customerName,
            parsed.customerName,
            parsed.customerEmail,
            parsed.customerEmail,
            nowIso,
            customerId
          );
        } else {
          // Guest or different logged-in customer: ONLY fill empty name/email, never overwrite!
          const shouldFillName = !existingCustomer.name.trim() && parsed.customerName.trim() !== '';
          const shouldFillEmail =
            (!existingCustomer.email || !existingCustomer.email.trim()) &&
            parsed.customerEmail.trim() !== '';

          if (shouldFillName || shouldFillEmail) {
            await tx.run(
              `UPDATE customers
               SET name = ?,
                   email = ?,
                   updated_at = ?
               WHERE id = ?`,
              shouldFillName ? parsed.customerName : existingCustomer.name,
              shouldFillEmail ? parsed.customerEmail : existingCustomer.email,
              nowIso,
              customerId
            );
          }
        }
      } else {
        isNewGuestCustomer = true;
        const custRes = await tx.run(
          `INSERT INTO customers (name, phone, email, tags, notes, created_at, updated_at)
           VALUES (?, ?, ?, '[]', '', ?, ?)`,
          parsed.customerName,
          parsed.customerPhone,
          parsed.customerEmail || null,
          nowIso,
          nowIso
        );
        customerId = Number(custRes.lastInsertRowid);
      }

      // Only allow saving address for an authenticated loggedInCustomer or a brand-new guest customer
      const canSaveAddress =
        parsed.saveAddress && (loggedInCustomer !== null || isNewGuestCustomer);
      if (canSaveAddress) {
        const addrTargetCustomerId = loggedInCustomer?.id ?? customerId;
        const dupAddr = await tx.get<{ id: number }>(
          `SELECT id FROM addresses
           WHERE customer_id = ? AND line1 = ? AND pincode = ?
           LIMIT 1`,
          addrTargetCustomerId,
          parsed.shippingLine1,
          parsed.shippingPincode
        );

        if (!dupAddr) {
          await tx.run(
            `INSERT INTO addresses (
               customer_id, name, phone, line1, line2, city, state, pincode, is_default, created_at
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
            addrTargetCustomerId,
            shippingName,
            shippingPhone,
            parsed.shippingLine1,
            parsed.shippingLine2,
            parsed.shippingCity,
            shippingState,
            parsed.shippingPincode,
            nowIso
          );
        }
      }

      // 6. Generate unique order_number
      const year = new Date().getUTCFullYear();
      const maxRow = await tx.get<{ max_id: number }>(
        'SELECT COALESCE(MAX(id), 0) AS max_id FROM orders'
      );
      let seq = Number(maxRow?.max_id ?? 0) + 1;
      let orderNumber = `ALN-${year}-${String(seq).padStart(4, '0')}`;
      while (
        await tx.get<{ ok: number }>(
          'SELECT 1 AS ok FROM orders WHERE order_number = ?',
          orderNumber
        )
      ) {
        seq += 1;
        orderNumber = `ALN-${year}-${String(seq).padStart(4, '0')}`;
      }

      const initialStatus: OrderStatus = isPrepaid
        ? 'Pending Payment'
        : 'Placed (COD Unconfirmed)';
      const initialPaymentStatus: OrderPaymentStatus = isPrepaid
        ? 'pending'
        : 'cod_pending';

      // 7. Insert order with receipt_token (C1)
      const orderRes = await tx.run(
        `INSERT INTO orders (
           order_number, receipt_token, customer_id, customer_name, customer_phone, customer_email,
           shipping_name, shipping_phone, shipping_line1, shipping_line2, shipping_city, shipping_state, shipping_pincode,
           dispatch_state, status, payment_method, payment_status, coupon_code,
           subtotal, coupon_discount, prepaid_discount, shipping_fee, cod_fee,
           taxable_amount, tax_amount, cgst_amount, sgst_amount, igst_amount, total,
           stock_restocked, cod_confirmed_at, notes, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?, ?)`,
        orderNumber,
        receiptToken,
        loggedInCustomer?.id ?? customerId,
        parsed.customerName,
        parsed.customerPhone,
        parsed.customerEmail,
        shippingName,
        shippingPhone,
        parsed.shippingLine1,
        parsed.shippingLine2,
        parsed.shippingCity,
        shippingState,
        parsed.shippingPincode,
        dispatchState,
        initialStatus,
        parsed.paymentMethod,
        initialPaymentStatus,
        pricing.couponCode,
        pricing.subtotal,
        pricing.couponDiscount,
        pricing.prepaidDiscount,
        pricing.shippingFee,
        pricing.codFee,
        pricing.taxableAmount,
        pricing.taxAmount,
        pricing.cgstAmount,
        pricing.sgstAmount,
        pricing.igstAmount,
        pricing.total,
        parsed.notes,
        nowIso,
        nowIso
      );

      const orderId = Number(orderRes.lastInsertRowid);

      // 8. Insert order_items
      for (let idx = 0; idx < resolvedItems.length; idx++) {
        const item = resolvedItems[idx];
        const line = pricing.lines[idx];
        await tx.run(
          `INSERT INTO order_items (
             order_id, product_id, variant_id, title, sku, size, hsn_code, gst_rate,
             quantity, unit_price, unit_mrp, line_total, taxable_value, cgst_amount, sgst_amount, igst_amount
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          orderId,
          item.variant.product_id,
          item.variant.id,
          item.variant.title,
          item.variant.sku,
          item.variant.size,
          item.variant.hsn_code,
          item.variant.gst_rate,
          item.quantity,
          item.variant.price,
          item.variant.mrp,
          line.lineTotal,
          line.taxableValue,
          line.cgst,
          line.sgst,
          line.igst
        );
      }

      // 9. Insert initial payments record
      await tx.run(
        `INSERT INTO payments (
           order_id, gateway, gateway_order_id, gateway_payment_id, gateway_signature,
           method, amount, status, settled_at, raw_json, created_at, updated_at
         ) VALUES (?, ?, NULL, NULL, NULL, ?, ?, ?, NULL, '{}', ?, ?)`,
        orderId,
        isPrepaid ? 'razorpay_sandbox' : 'cod',
        parsed.paymentMethod,
        pricing.total,
        isPrepaid ? 'created' : 'cod_pending',
        nowIso,
        nowIso
      );

      // 10. Clear cart_items + carts.coupon_code and recover abandoned_checkouts
      if (cart) {
        await tx.run('DELETE FROM cart_items WHERE cart_id = ?', cart.id);
        await tx.run(
          'UPDATE carts SET coupon_code = NULL, updated_at = ? WHERE id = ?',
          nowIso,
          cart.id
        );
      }
      if (cartToken) {
        await tx.run(
          `UPDATE abandoned_checkouts
           SET status = 'recovered', updated_at = ?
           WHERE cart_token = ? AND status IN ('open', 'reminded_1h', 'reminded_24h')`,
          nowIso,
          cartToken
        );
      }

      // 11. Log DPDP Act 2023 consents if provided
      const consentCustomerId = loggedInCustomer?.id ?? customerId;
      if (privacyConsent !== undefined) {
        await tx.run(
          `INSERT INTO consents (
             customer_id, contact, purpose, policy_version, granted, ip_address, consented_at
           ) VALUES (?, ?, 'checkout_privacy', '2026-12', ?, ?, ?)`,
          consentCustomerId,
          parsed.customerPhone,
          privacyConsent ? 1 : 0,
          ip,
          nowIso
        );
      }
      if (marketingConsent !== undefined) {
        await tx.run(
          `INSERT INTO consents (
             customer_id, contact, purpose, policy_version, granted, ip_address, consented_at
           ) VALUES (?, ?, 'marketing_whatsapp', '2026-12', ?, ?, ?)`,
          consentCustomerId,
          parsed.customerPhone,
          marketingConsent ? 1 : 0,
          ip,
          nowIso
        );
        if (parsed.customerEmail) {
          await tx.run(
            `INSERT INTO consents (
               customer_id, contact, purpose, policy_version, granted, ip_address, consented_at
             ) VALUES (?, ?, 'marketing_email', '2026-12', ?, ?, ?)`,
            consentCustomerId,
            parsed.customerEmail.toLowerCase(),
            marketingConsent ? 1 : 0,
            ip,
            nowIso
          );
        }
      }

      return {
        orderId,
        orderNumber,
        total: pricing.total,
        lowStockAlerts,
      };
    });

    // Log lifecycle notifications outside the DB transaction
    await notifyOrderLifecycle({
      eventType: 'order_placed',
      recipientPhone: parsed.customerPhone,
      recipientEmail: parsed.customerEmail || undefined,
      orderId: result.orderId,
      payload: {
        orderNumber: result.orderNumber,
        customerName: parsed.customerName,
        total: result.total,
        paymentMethod: parsed.paymentMethod,
      },
      db,
    });

    if (parsed.paymentMethod === 'COD') {
      await notifyOrderLifecycle({
        eventType: 'cod_confirm_prompt',
        recipientPhone: parsed.customerPhone,
        orderId: result.orderId,
        payload: {
          orderNumber: result.orderNumber,
          customerName: parsed.customerName,
          total: result.total,
        },
        db,
      });
    }

    for (const alert of result.lowStockAlerts) {
      await notifyOrderLifecycle({
        eventType: 'low_stock_alert',
        recipientPhone: settings.whatsapp_number || '',
        recipientEmail: settings.support_email || '',
        orderId: result.orderId,
        payload: alert,
        db,
      });
    }

    let razorpayOrder: RazorpayOrderResult | undefined;
    if (isPrepaid) {
      try {
        razorpayOrder = await createRazorpayOrder({
          amountInr: result.total,
          receipt: result.orderNumber,
          notes: {
            orderId: String(result.orderId),
            orderNumber: result.orderNumber,
          },
        });

        await db.run(
          `UPDATE payments
           SET gateway = ?, gateway_order_id = ?, updated_at = ?
           WHERE order_id = ?`,
          razorpayOrder.gateway,
          razorpayOrder.gatewayOrderId,
          new Date().toISOString(),
          result.orderId
        );
      } catch (rzpErr) {
        // Idempotent rollback of stock if gateway order creation fails
        await db.transaction(async (tx) => {
          const nowIso = new Date().toISOString();
          const ord = await tx.get<{ id: number; stock_restocked: number }>(
            'SELECT id, stock_restocked FROM orders WHERE id = ?',
            result.orderId
          );
          if (ord && ord.stock_restocked === 0) {
            const ordItems = await tx.all<{ variant_id: number; quantity: number }>(
              'SELECT variant_id, quantity FROM order_items WHERE order_id = ?',
              ord.id
            );
            for (const oi of ordItems) {
              await tx.run(
                'UPDATE variants SET stock = stock + ? WHERE id = ?',
                oi.quantity,
                oi.variant_id
              );
            }
            await tx.run(
              `UPDATE orders
               SET status = 'Cancelled', payment_status = 'failed', stock_restocked = 1, updated_at = ?
               WHERE id = ?`,
              nowIso,
              ord.id
            );
            await tx.run(
              `UPDATE payments SET status = 'failed', updated_at = ? WHERE order_id = ?`,
              nowIso,
              ord.id
            );
          }
        });
        throw rzpErr;
      }
    }

    const order = await db.get<OrderRow>(
      'SELECT * FROM orders WHERE id = ?',
      result.orderId
    );
    const orderItems = await db.all<OrderItemRow>(
      'SELECT * FROM order_items WHERE order_id = ? ORDER BY id ASC',
      result.orderId
    );
    const payment = await db.get<PaymentRow>(
      'SELECT * FROM payments WHERE order_id = ?',
      result.orderId
    );

    return NextResponse.json(
      {
        orderId: result.orderId,
        orderNumber: result.orderNumber,
        receiptToken,
        order,
        items: orderItems,
        payment,
        ...(razorpayOrder ? { razorpayOrder, razorpay: razorpayOrder } : {}),
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
