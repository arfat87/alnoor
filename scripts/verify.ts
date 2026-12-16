import assert from 'node:assert/strict';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { csvEscape } from '../src/app/api/admin/_helpers';
import { closeDb, getDb } from '../src/db';
import { seedDatabase } from '../src/db/seed';
import { verifyRazorpaySignature } from '../src/lib/adapters/razorpay';
import { formatGstInvoiceNumber, round2 } from '../src/lib/gst';
import type { PricingBreakdown } from '../src/types/domain';

const EXPECTED_TABLES = [
  'customers',
  'addresses',
  'otp_codes',
  'products',
  'product_images',
  'variants',
  'collections',
  'collection_products',
  'carts',
  'cart_items',
  'wishlist_items',
  'abandoned_checkouts',
  'orders',
  'order_items',
  'payments',
  'shipments',
  'returns',
  'coupons',
  'reviews',
  'staff_users',
  'sessions',
  'store_settings',
  'pincode_rules',
  'content_blocks',
  'blog_posts',
  'subscribers',
  'contact_messages',
  'notification_logs',
  'consents',
  'rate_limits',
] as const;

class CookieClient {
  private cookies = new Map<string, string>();

  constructor(private readonly baseUrl: string) {}

  private applySetCookies(res: Response): void {
    const setCookies =
      typeof res.headers.getSetCookie === 'function'
        ? res.headers.getSetCookie()
        : res.headers.get('set-cookie')
        ? [res.headers.get('set-cookie') as string]
        : [];

    for (const raw of setCookies) {
      const firstPart = raw.split(';')[0] ?? '';
      const eqIdx = firstPart.indexOf('=');
      if (eqIdx <= 0) continue;
      const name = firstPart.slice(0, eqIdx).trim();
      const val = firstPart.slice(eqIdx + 1).trim();
      if (val === '' || raw.toLowerCase().includes('max-age=0')) {
        this.cookies.delete(name);
      } else {
        this.cookies.set(name, val);
      }
    }
  }

  getCookieHeader(): string {
    return Array.from(this.cookies.entries())
      .map(([k, v]) => `${k}=${v}`)
      .join('; ');
  }

  async request(
    pathname: string,
    init: RequestInit = {}
  ): Promise<{ status: number; headers: Headers; text: string; json: unknown }> {
    const headers = new Headers(init.headers);
    const cookieHeader = this.getCookieHeader();
    if (cookieHeader) {
      headers.set('cookie', cookieHeader);
    }
    if (init.body && !headers.has('content-type')) {
      headers.set('content-type', 'application/json');
    }

    const res = await fetch(`${this.baseUrl}${pathname}`, {
      ...init,
      headers,
      redirect: 'manual',
    });
    this.applySetCookies(res);
    const text = await res.text();
    let json: unknown = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
    return { status: res.status, headers: res.headers, text, json };
  }
}

async function getEphemeralPort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      if (!addr || typeof addr === 'string') {
        srv.close();
        reject(new Error('Failed to bind ephemeral port'));
        return;
      }
      const { port } = addr;
      srv.close(() => resolve(port));
    });
  });
}

async function waitForHealth(baseUrl: string, timeoutMs = 45000): Promise<void> {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${baseUrl}/api/health`, { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as { ok?: boolean };
        if (data.ok) return;
      }
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 350));
  }
  throw new Error(`Timed out waiting for ${baseUrl}/api/health`);
}

async function stopServerProcess(proc: ChildProcess | null): Promise<void> {
  if (!proc || proc.pid == null) return;
  if (proc.exitCode !== null) return;

  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/pid', String(proc.pid), '/T', '/F'], {
      stdio: 'ignore',
    });
  } else {
    proc.kill('SIGTERM');
    await new Promise<void>((resolve) => {
      const timer = setTimeout(() => {
        try {
          proc.kill('SIGKILL');
        } catch {
          // ignore
        }
        resolve();
      }, 4000);
      proc.once('exit', () => {
        clearTimeout(timer);
        resolve();
      });
    });
  }
}

function removeDbFiles(dbPath: string): void {
  for (const suffix of ['', '-wal', '-shm', '-journal']) {
    const target = `${dbPath}${suffix}`;
    try {
      if (fs.existsSync(target)) {
        fs.unlinkSync(target);
      }
    } catch {
      // ignore transient lock
    }
  }
}

function logStep(label: string): void {
  console.log(`✓ ${label}`);
}

async function run(): Promise<void> {
  const tmpDbPath = path.join(os.tmpdir(), `alnoor-verify-${Date.now()}-${process.pid}.db`);
  process.env.ALNOOR_DB_PATH = tmpDbPath;
  process.env.SESSION_SECRET = process.env.SESSION_SECRET || 'alnoor-verify-secret-key';

  let serverProc: ChildProcess | null = null;

  try {
    console.log(`Using isolated verification DB: ${tmpDbPath}`);

    // 1. Seed twice consecutively to prove idempotency
    await seedDatabase();
    await seedDatabase();

    const db = getDb();
    const tableRows = await db.all<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'"
    );
    const tableNames = new Set(tableRows.map((r) => r.name));
    for (const t of EXPECTED_TABLES) {
      assert.ok(tableNames.has(t), `Missing table ${t}`);
    }
    assert.equal(tableNames.size, 30, `Expected 30 tables, got ${tableNames.size}`);

    const counts = {
      products: (await db.get<{ c: number }>('SELECT COUNT(*) as c FROM products'))?.c ?? 0,
      collections: (await db.get<{ c: number }>('SELECT COUNT(*) as c FROM collections'))?.c ?? 0,
      coupons: (await db.get<{ c: number }>('SELECT COUNT(*) as c FROM coupons'))?.c ?? 0,
      staff: (await db.get<{ c: number }>('SELECT COUNT(*) as c FROM staff_users'))?.c ?? 0,
      reviews: (await db.get<{ c: number }>('SELECT COUNT(*) as c FROM reviews'))?.c ?? 0,
      orders: (await db.get<{ c: number }>('SELECT COUNT(*) as c FROM orders'))?.c ?? 0,
      pincodes: (await db.get<{ c: number }>('SELECT COUNT(*) as c FROM pincode_rules'))?.c ?? 0,
      blogs: (await db.get<{ c: number }>('SELECT COUNT(*) as c FROM blog_posts'))?.c ?? 0,
    };
    assert.equal(counts.products, 14, 'Expected 14 seeded products');
    assert.equal(counts.collections, 11, 'Expected 11 seeded collections');
    assert.equal(counts.coupons, 3, 'Expected 3 seeded coupons');
    assert.equal(counts.staff, 5, 'Expected 5 seeded staff');
    assert.equal(counts.reviews, 6, 'Expected 6 seeded reviews');
    assert.equal(counts.orders, 9, 'Expected 9 seeded orders');
    assert.ok(counts.pincodes >= 25, 'Expected >= 25 seeded pincodes');
    assert.equal(counts.blogs, 3, 'Expected 3 seeded blog posts');

    // Compliance check in DB: zero "Made in Pakistan"
    for (const table of ['products', 'collections', 'content_blocks', 'blog_posts', 'reviews']) {
      const rows = await db.all(`SELECT * FROM ${table}`);
      const serialized = JSON.stringify(rows).toLowerCase();
      assert.ok(
        !serialized.includes('made in pakistan'),
        `Compliance violation: "Made in Pakistan" found in DB table ${table}`
      );
    }
    await closeDb();
    logStep('30 SQLite tables verified, double-seed idempotency & DB compliance passed');

    // 2. Spawn production server on ephemeral port
    const port = await getEphemeralPort();
    const baseUrl = `http://127.0.0.1:${port}`;
    const nextBin = path.resolve(process.cwd(), 'node_modules', 'next', 'dist', 'bin', 'next');
    assert.ok(fs.existsSync(nextBin), `Missing Next.js bin at ${nextBin}`);

    serverProc = spawn(process.execPath, [nextBin, 'start', '-p', String(port), '-H', '127.0.0.1'], {
      cwd: process.cwd(),
      env: {
        ...process.env,
        ALNOOR_DB_PATH: tmpDbPath,
        ALNOOR_DISABLE_RATE_LIMIT: 'true',
        NODE_ENV: 'production',
        PORT: String(port),
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let serverLogs = '';
    serverProc.stdout?.on('data', (chunk) => {
      serverLogs += String(chunk);
    });
    serverProc.stderr?.on('data', (chunk) => {
      serverLogs += String(chunk);
    });

    try {
      await waitForHealth(baseUrl);
    } catch (err) {
      throw new Error(`${err instanceof Error ? err.message : String(err)}\nServer logs:\n${serverLogs}`);
    }
    logStep(`Production server started on ${baseUrl}`);

    const anon = new CookieClient(baseUrl);

    // 3. Health check
    const health = await anon.request('/api/health');
    assert.equal(health.status, 200);
    assert.equal((health.json as { ok: boolean; mode: string }).ok, true);
    assert.equal((health.json as { mode: string }).mode, 'sandbox');
    logStep('/api/health passed in sandbox mode');

    // 4. Products & Collections filtering
    const allProdsRes = await anon.request('/api/products');
    assert.equal(allProdsRes.status, 200);
    const allProds = (allProdsRes.json as { products: Array<{ id: number; slug: string; category: string; fabric: string; stitch_type: string; variants: Array<{ id: number; sku: string; size: string; price: number; stock: number }> }> }).products;
    assert.equal(allProds.length, 14);

    const catRes = await anon.request('/api/products?category=Winter%20Khaddar');
    assert.equal(catRes.status, 200);
    assert.equal((catRes.json as { total: number }).total, 3);

    const fabRes = await anon.request('/api/products?fabric=Chiffon');
    assert.equal(fabRes.status, 200);
    assert.equal((fabRes.json as { total: number }).total, 2);

    const stitchRes = await anon.request('/api/products?stitchType=Unstitched');
    assert.equal(stitchRes.status, 200);
    assert.ok((stitchRes.json as { total: number }).total >= 5);

    const priceRes = await anon.request('/api/products?minPrice=3000&maxPrice=4000');
    assert.equal(priceRes.status, 200);
    const priceProds = (priceRes.json as { products: Array<{ minPrice: number }> }).products;
    assert.ok(priceProds.length >= 2);

    const qRes = await anon.request('/api/products?q=Noor');
    assert.equal(qRes.status, 200);
    assert.ok((qRes.json as { products: Array<{ slug: string }> }).products.some((p) => p.slug === 'noor-khaddar-suit'));

    const saleRes = await anon.request('/api/collections/sale');
    assert.equal(saleRes.status, 200);
    assert.equal((saleRes.json as { total: number }).total, 14);

    const winterRes = await anon.request('/api/collections/winter');
    assert.equal(winterRes.status, 200);
    assert.equal((winterRes.json as { total: number }).total, 5);
    logStep('/api/products & /api/collections filtering passed');

    // 5. Pincode checks
    const pinMumbai = await anon.request('/api/pincode?pincode=400001');
    assert.equal(pinMumbai.status, 200);
    assert.equal((pinMumbai.json as { serviceable: boolean; codAvailable: boolean }).serviceable, true);
    assert.equal((pinMumbai.json as { codAvailable: boolean }).codAvailable, true);

    const pinImphal = await anon.request('/api/pincode?pincode=795001');
    assert.equal(pinImphal.status, 200);
    assert.equal((pinImphal.json as { serviceable: boolean; codAvailable: boolean }).serviceable, true);
    assert.equal((pinImphal.json as { codAvailable: boolean }).codAvailable, false);

    const pinUnserv = await anon.request('/api/pincode?pincode=999999');
    assert.equal(pinUnserv.status, 200);
    assert.equal((pinUnserv.json as { serviceable: boolean }).serviceable, false);

    const pinBad = await anon.request('/api/pincode?pincode=123');
    assert.equal(pinBad.status, 400);
    logStep('/api/pincode checks (400001, 795001 non-COD, 999999 unserviceable, invalid) passed');

    // 6. Cart, coupons, 5% prepaid discount, free shipping >= 1499 vs ₹99 below 1499
    const cartClient = new CookieClient(baseUrl);
    const zaynKids = allProds.find((p) => p.slug === 'zayn-kids-kurta');
    const noorKhaddar = allProds.find((p) => p.slug === 'noor-khaddar-suit');
    const nargisChiffon = allProds.find((p) => p.slug === 'nargis-chiffon-formal');
    const ruhaniKhaddar = allProds.find((p) => p.slug === 'ruhani-khaddar-suit');
    assert.ok(zaynKids && noorKhaddar && nargisChiffon && ruhaniKhaddar);

    const zaynVar = zaynKids.variants[0]; // ₹999 (< ₹1,499)
    const noorVar = noorKhaddar.variants[0]; // ₹2,499 (>= ₹1,499)
    const nargisVar = nargisChiffon.variants[0]; // ₹3,999
    const ruhaniXlVar = ruhaniKhaddar.variants.find((v) => v.size === 'XL')!; // stock 2, ₹2,899

    // Below ₹1,499 -> ₹99 shipping + 5% prepaid discount
    let cartRes = await cartClient.request('/api/cart', {
      method: 'POST',
      body: JSON.stringify({ action: 'add', variantId: zaynVar.id, quantity: 1, paymentMethod: 'UPI' }),
    });
    assert.equal(cartRes.status, 200);
    let pricing = (cartRes.json as { pricing: PricingBreakdown }).pricing;
    assert.equal(pricing.subtotal, 999);
    assert.equal(pricing.shippingFee, 99);
    assert.equal(pricing.prepaidDiscount, round2(999 * 0.05)); // 49.95
    assert.equal(pricing.total, round2(999 - 49.95 + 99));

    // Apply FREESHIP (min 799) -> shipping becomes 0
    cartRes = await cartClient.request('/api/cart', {
      method: 'POST',
      body: JSON.stringify({ action: 'apply_coupon', couponCode: 'FREESHIP', paymentMethod: 'UPI' }),
    });
    assert.equal(cartRes.status, 200);
    pricing = (cartRes.json as { pricing: PricingBreakdown }).pricing;
    assert.equal(pricing.couponCode, 'FREESHIP');
    assert.equal(pricing.shippingFee, 0);

    // Replace cart with Noor (₹2499) and test WELCOME10 & WINTER200
    await cartClient.request('/api/cart', { method: 'POST', body: JSON.stringify({ action: 'clear' }) });
    await cartClient.request('/api/cart', {
      method: 'POST',
      body: JSON.stringify({ action: 'add', variantId: noorVar.id, quantity: 1 }),
    });
    cartRes = await cartClient.request('/api/cart', {
      method: 'POST',
      body: JSON.stringify({ action: 'apply_coupon', couponCode: 'WELCOME10', paymentMethod: 'UPI' }),
    });
    assert.equal(cartRes.status, 200);
    pricing = (cartRes.json as { pricing: PricingBreakdown }).pricing;
    assert.equal(pricing.couponDiscount, 249.9);
    assert.equal(pricing.prepaidDiscount, round2((2499 - 249.9) * 0.05));
    assert.equal(pricing.shippingFee, 0);

    cartRes = await cartClient.request('/api/cart', {
      method: 'POST',
      body: JSON.stringify({ action: 'apply_coupon', couponCode: 'WINTER200', paymentMethod: 'COD' }),
    });
    assert.equal(cartRes.status, 200);
    pricing = (cartRes.json as { pricing: PricingBreakdown }).pricing;
    assert.equal(pricing.couponDiscount, 200);
    assert.equal(pricing.prepaidDiscount, 0);
    assert.equal(pricing.shippingFee, 0);
    assert.equal(pricing.total, 2299);
    logStep('Cart pricing, WELCOME10 / WINTER200 / FREESHIP, 5% prepaid & shipping threshold passed');

    // 7. COD cap rejection (> 5000) and non-COD pincode rejection (795001)
    const overCapRes = await cartClient.request('/api/checkout', {
      method: 'POST',
      body: JSON.stringify({
        customerName: 'Test Buyer',
        customerPhone: '9876543299',
        shippingLine1: '101 Marine Drive',
        shippingCity: 'Mumbai',
        shippingState: 'Maharashtra',
        shippingPincode: '400001',
        paymentMethod: 'COD',
        items: [{ variantId: nargisVar.id, quantity: 2 }], // 7998 > 5000
      }),
    });
    assert.equal(overCapRes.status, 400);
    assert.equal((overCapRes.json as { code: string }).code, 'COD_NOT_ALLOWED');

    const nonCodPinRes = await cartClient.request('/api/checkout', {
      method: 'POST',
      body: JSON.stringify({
        customerName: 'Test Buyer',
        customerPhone: '9876543299',
        shippingLine1: '12 Thangal Bazar',
        shippingCity: 'Imphal',
        shippingState: 'Manipur',
        shippingPincode: '795001',
        paymentMethod: 'COD',
        items: [{ variantId: noorVar.id, quantity: 1 }],
      }),
    });
    assert.equal(nonCodPinRes.status, 400);
    assert.equal((nonCodPinRes.json as { code: string }).code, 'COD_NOT_ALLOWED');
    logStep('COD cap (> ₹5,000) & non-COD pincode (795001) rejections passed');

    // 8. CGST+SGST (Gujarat) vs IGST (Maharashtra) exact invoice math + abandoned recovery + coupon increment
    // First create an abandoned checkout for cartClient
    const abandonRes = await cartClient.request('/api/checkout/abandon', {
      method: 'POST',
      body: JSON.stringify({
        customerName: 'Kavita Verify',
        phone: '9876543288',
        email: 'kavita.v@example.in',
        shipping: { city: 'Ahmedabad', state: 'Gujarat', pincode: '380001' },
      }),
    });
    assert.equal(abandonRes.status, 200);
    const abandonedId = (abandonRes.json as { id: number }).id;
    assert.ok(abandonedId > 0);

    // Intra-state Gujarat checkout using cart (Noor 2499 + WINTER200 -> 2299) + Prepaid UPI (5% off)
    const gjCheckoutRes = await cartClient.request('/api/checkout', {
      method: 'POST',
      body: JSON.stringify({
        customerName: 'Kavita Verify',
        customerPhone: '9876543288',
        customerEmail: 'kavita.v@example.in',
        shippingLine1: '24 CG Road, Navrangpura',
        shippingCity: 'Ahmedabad',
        shippingState: 'Gujarat',
        shippingPincode: '380001',
        paymentMethod: 'UPI',
      }),
    });
    assert.equal(gjCheckoutRes.status, 201);
    const gjOrder = (gjCheckoutRes.json as {
      order: {
        id: number;
        order_number: string;
        taxable_amount: number;
        tax_amount: number;
        cgst_amount: number;
        sgst_amount: number;
        igst_amount: number;
        total: number;
      };
      items: Array<{ line_total: number; taxable_value: number; cgst_amount: number; sgst_amount: number; igst_amount: number }>;
      razorpayOrder: { gatewayOrderId: string };
    });
    const gjItemSum = round2(gjOrder.items.reduce((s, i) => s + i.line_total, 0));
    assert.equal(
      round2(gjOrder.order.taxable_amount + gjOrder.order.tax_amount),
      gjItemSum,
      'Gujarat taxable + tax must equal sum(order_items.line_total)'
    );
    assert.equal(
      round2(gjOrder.order.cgst_amount + gjOrder.order.sgst_amount + gjOrder.order.igst_amount),
      gjOrder.order.tax_amount
    );
    assert.ok(gjOrder.order.cgst_amount > 0 && gjOrder.order.sgst_amount > 0);
    assert.equal(gjOrder.order.igst_amount, 0);

    // Verify Razorpay Sandbox success
    const rzpSuccess = await cartClient.request('/api/payments/razorpay/verify', {
      method: 'POST',
      body: JSON.stringify({
        orderId: gjOrder.order.id,
        gatewayOrderId: gjOrder.razorpayOrder.gatewayOrderId,
        gatewayPaymentId: 'pay_sbx_verify_001',
        gatewaySignature: 'sandbox_verified',
        sandboxOutcome: 'success',
      }),
    });
    assert.equal(rzpSuccess.status, 200);
    assert.equal((rzpSuccess.json as { order: { status: string; payment_status: string } }).order.status, 'Confirmed');
    assert.equal((rzpSuccess.json as { order: { payment_status: string } }).order.payment_status, 'paid');

    // Inter-state Maharashtra multi-item checkout
    const mhCheckoutRes = await cartClient.request('/api/checkout', {
      method: 'POST',
      body: JSON.stringify({
        customerName: 'Zara Mumbai',
        customerPhone: '9876543277',
        shippingLine1: '10 Colaba Causeway',
        shippingCity: 'Mumbai',
        shippingState: 'Maharashtra',
        shippingPincode: '400001',
        paymentMethod: 'CARD',
        couponCode: 'WELCOME10',
        items: [
          { variantId: zaynVar.id, quantity: 1 },
          { variantId: noorVar.id, quantity: 1 },
        ],
      }),
    });
    assert.equal(mhCheckoutRes.status, 201);
    const mhOrder = (mhCheckoutRes.json as {
      order: {
        id: number;
        taxable_amount: number;
        tax_amount: number;
        cgst_amount: number;
        sgst_amount: number;
        igst_amount: number;
      };
      items: Array<{ line_total: number }>;
      razorpayOrder: { gatewayOrderId: string };
    });
    const mhItemSum = round2(mhOrder.items.reduce((s, i) => s + i.line_total, 0));
    assert.equal(round2(mhOrder.order.taxable_amount + mhOrder.order.tax_amount), mhItemSum);
    assert.equal(mhOrder.order.cgst_amount, 0);
    assert.equal(mhOrder.order.sgst_amount, 0);
    assert.equal(mhOrder.order.igst_amount, mhOrder.order.tax_amount);
    assert.ok(mhOrder.order.igst_amount > 0);
    logStep('CGST+SGST (Gujarat) & IGST (Maharashtra) GST math + Razorpay success passed');

    // Verify coupon used_count incremented & abandoned_checkouts recovered in DB
    const checkDb = getDb();
    const winterRow = await checkDb.get<{ used_count: number }>(
      "SELECT used_count FROM coupons WHERE code = 'WINTER200'"
    );
    assert.equal(winterRow?.used_count, 1);
    const abRow = await checkDb.get<{ status: string }>(
      'SELECT status FROM abandoned_checkouts WHERE id = ?',
      abandonedId
    );
    assert.equal(abRow?.status, 'recovered');
    await closeDb();

    // 9. Atomic stock decrement + concurrent/insufficient stock 409 + Razorpay fail idempotent restock
    // ruhaniXlVar started with stock = 2
    const [resA, resB] = await Promise.all([
      anon.request('/api/checkout', {
        method: 'POST',
        body: JSON.stringify({
          customerName: 'Concurrent A',
          customerPhone: '9876543261',
          shippingLine1: '11 MG Road',
          shippingCity: 'Mumbai',
          shippingState: 'Maharashtra',
          shippingPincode: '400001',
          paymentMethod: 'UPI',
          items: [{ variantId: ruhaniXlVar.id, quantity: 2 }],
        }),
      }),
      anon.request('/api/checkout', {
        method: 'POST',
        body: JSON.stringify({
          customerName: 'Concurrent B',
          customerPhone: '9876543262',
          shippingLine1: '12 MG Road',
          shippingCity: 'Mumbai',
          shippingState: 'Maharashtra',
          shippingPincode: '400001',
          paymentMethod: 'UPI',
          items: [{ variantId: ruhaniXlVar.id, quantity: 2 }],
        }),
      }),
    ]);
    const statuses = [resA.status, resB.status].sort();
    assert.deepEqual(statuses, [201, 409], 'One concurrent checkout must succeed (201) and the other fail (409)');

    const winnerPayload = (resA.status === 201 ? resA.json : resB.json) as {
      order: { id: number };
      razorpayOrder: { gatewayOrderId: string };
    };

    // Fail payment twice -> idempotent restock back to 2 (not 4!)
    const fail1 = await anon.request('/api/payments/razorpay/verify', {
      method: 'POST',
      body: JSON.stringify({
        orderId: winnerPayload.order.id,
        gatewayOrderId: winnerPayload.razorpayOrder.gatewayOrderId,
        sandboxOutcome: 'fail',
      }),
    });
    assert.equal(fail1.status, 400);

    const fail2 = await anon.request('/api/payments/razorpay/verify', {
      method: 'POST',
      body: JSON.stringify({
        orderId: winnerPayload.order.id,
        gatewayOrderId: winnerPayload.razorpayOrder.gatewayOrderId,
        sandboxOutcome: 'fail',
      }),
    });
    assert.equal(fail2.status, 409);
    assert.equal((fail2.json as { code?: string }).code, 'INVALID_PAYMENT_STATE');

    const stockDb = getDb();
    const restockedVal = (
      await stockDb.get<{ stock: number }>('SELECT stock FROM variants WHERE id = ?', ruhaniXlVar.id)
    )?.stock;
    assert.equal(restockedVal, 2, 'Stock must restock idempotently to 2 after repeated payment failures');
    await closeDb();
    logStep('Atomic stock decrement, concurrent 409 rejection & Razorpay fail idempotent restock passed');

    // 10. RBAC enforcement across all 5 roles
    const loginRole = async (email: string) => {
      const client = new CookieClient(baseUrl);
      const loginRes = await client.request('/api/admin/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password: 'Alnoor@2026' }),
      });
      assert.equal(loginRes.status, 200, `Login failed for ${email}`);
      return client;
    };

    const ownerClient = await loginRole('owner@alnoorindia.in');
    const managerClient = await loginRole('manager@alnoorindia.in');
    const packingClient = await loginRole('packing@alnoorindia.in');
    const supportClient = await loginRole('support@alnoorindia.in');
    const marketingClient = await loginRole('marketing@alnoorindia.in');

    // Unauthenticated check
    assert.equal((await anon.request('/api/admin/settings')).status, 401);

    // Packing staff checks
    assert.equal((await packingClient.request('/api/admin/settings')).status, 403);
    assert.equal((await packingClient.request('/api/admin/payments')).status, 403);
    assert.equal((await packingClient.request('/api/admin/orders')).status, 200);

    // Marketing checks
    assert.equal((await marketingClient.request('/api/admin/reports?type=gst')).status, 403);
    assert.equal((await marketingClient.request('/api/admin/staff')).status, 403);
    assert.equal((await marketingClient.request('/api/admin/discounts')).status, 200);
    assert.equal((await marketingClient.request('/api/admin/reports?type=sales')).status, 200);

    // Support checks
    assert.equal((await supportClient.request('/api/admin/returns')).status, 200);
    assert.equal((await supportClient.request('/api/admin/settings')).status, 403);

    // Manager checks
    assert.equal((await managerClient.request('/api/admin/reports?type=gst')).status, 200);
    assert.equal((await managerClient.request('/api/admin/staff')).status, 403);

    // Owner checks + secret masking
    assert.equal((await ownerClient.request('/api/admin/staff')).status, 200);
    assert.equal((await ownerClient.request('/api/admin/payments')).status, 200);
    const patchSecret = await ownerClient.request('/api/admin/settings', {
      method: 'PATCH',
      body: JSON.stringify({ razorpay_key_secret: 'rzp_test_supersecret_9876' }),
    });
    assert.equal(patchSecret.status, 200);
    const maskedVal = (patchSecret.json as { settings: Record<string, string> }).settings.razorpay_key_secret;
    assert.equal(maskedVal, '****9876', 'Secret must be masked on response');

    // PATCH with masked value preserves original secret, and /api/content never leaks secrets
    const preserveSecret = await ownerClient.request('/api/admin/settings', {
      method: 'PATCH',
      body: JSON.stringify({ razorpay_key_secret: '****9876', store_name: 'ALNOOR' }),
    });
    assert.equal(preserveSecret.status, 200);
    assert.equal(
      (preserveSecret.json as { settings: Record<string, string> }).settings.razorpay_key_secret,
      '****9876'
    );
    const contentRes = await anon.request('/api/content');
    assert.equal(contentRes.status, 200);
    assert.ok(!contentRes.text.includes('rzp_test_supersecret_9876'), 'Public /api/content must never leak secrets');
    assert.ok(!contentRes.text.includes('razorpay_key_secret'));
    // Clear test secret back to empty so sandbox mode remains clean
    const clearDb = getDb();
    await clearDb.run("UPDATE store_settings SET value = '' WHERE key = 'razorpay_key_secret'");
    await closeDb();
    logStep('5-role RBAC matrix & secret masking / preservation passed');

    // 11. Idempotent stock restoration on Cancel & RTO (cancelling twice does NOT double-restock)
    const cancelTestCod = await anon.request('/api/checkout', {
      method: 'POST',
      body: JSON.stringify({
        customerName: 'Cancel Tester',
        customerPhone: '9876543255',
        shippingLine1: '88 Linking Road',
        shippingCity: 'Mumbai',
        shippingState: 'Maharashtra',
        shippingPincode: '400001',
        paymentMethod: 'COD',
        items: [{ variantId: ruhaniXlVar.id, quantity: 1 }],
      }),
    });
    assert.equal(cancelTestCod.status, 201);
    const cancelOrderId = (cancelTestCod.json as { order: { id: number } }).order.id;

    // Stock should now be 1
    const cRes1 = await ownerClient.request(`/api/admin/orders/${cancelOrderId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'Cancelled' }),
    });
    assert.equal(cRes1.status, 200);
    assert.equal((cRes1.json as { restocked: boolean }).restocked, true);

    // Try cancelling again -> invalid transition 400 and stock stays 2
    const cRes2 = await ownerClient.request(`/api/admin/orders/${cancelOrderId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'Cancelled' }),
    });
    assert.equal(cRes2.status, 400);

    // RTO path: checkout -> confirm -> ship -> RTO -> check restocked once
    const rtoCheckout = await anon.request('/api/checkout', {
      method: 'POST',
      body: JSON.stringify({
        customerName: 'RTO Tester',
        customerPhone: '9876543256',
        shippingLine1: '99 Linking Road',
        shippingCity: 'Mumbai',
        shippingState: 'Maharashtra',
        shippingPincode: '400001',
        paymentMethod: 'COD',
        items: [{ variantId: ruhaniXlVar.id, quantity: 1 }],
      }),
    });
    assert.equal(rtoCheckout.status, 201);
    const rtoOrderId = (rtoCheckout.json as { order: { id: number } }).order.id;

    assert.equal(
      (await ownerClient.request(`/api/admin/orders/${rtoOrderId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'Confirmed' }),
      })).status,
      200
    );
    assert.equal(
      (await ownerClient.request(`/api/admin/orders/${rtoOrderId}/shipment`, {
        method: 'POST',
        body: JSON.stringify({ courier: 'Delhivery' }),
      })).status,
      201
    );
    const rtoPatch = await ownerClient.request(`/api/admin/orders/${rtoOrderId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'RTO' }),
    });
    assert.equal(rtoPatch.status, 200);
    assert.equal((rtoPatch.json as { restocked: boolean }).restocked, true);

    const checkRestockDb = getDb();
    const finalStock = (
      await checkRestockDb.get<{ stock: number }>('SELECT stock FROM variants WHERE id = ?', ruhaniXlVar.id)
    )?.stock;
    assert.equal(finalStock, 2, 'Stock must return cleanly to 2 after Cancel & RTO');
    await closeDb();
    logStep('Idempotent stock restoration on Cancel & RTO passed');

    // 12. Phone OTP send/verify + /api/orders/track + /api/returns + Admin return QC refund
    const custClient = new CookieClient(baseUrl);
    const otpSend = await custClient.request('/api/auth/otp/send', {
      method: 'POST',
      body: JSON.stringify({ phone: '9876543211', purpose: 'login' }),
    });
    assert.equal(otpSend.status, 200);
    const demoOtp = (otpSend.json as { demoOtp: string }).demoOtp;
    assert.match(demoOtp, /^\d{6}$/);

    const otpVerify = await custClient.request('/api/auth/otp/verify', {
      method: 'POST',
      body: JSON.stringify({ phone: '9876543211', code: demoOtp, purpose: 'login' }),
    });
    assert.equal(otpVerify.status, 200);
    assert.equal((otpVerify.json as { verified: boolean }).verified, true);

    const trackRes = await custClient.request('/api/orders/track?orderNumber=ALN-2026-0002&phone=9876543211');
    assert.equal(trackRes.status, 200);
    assert.equal((trackRes.json as { order: { status: string } }).order.status, 'Delivered');

    // Unstitched return without uncutUnusedConfirmed MUST fail with 400
    const badReturnRes = await custClient.request('/api/returns', {
      method: 'POST',
      body: JSON.stringify({
        orderNumber: 'ALN-2026-0002',
        phone: '9876543211',
        type: 'return_refund',
        reason: 'Ordered wrong fabric weight',
        uncutUnusedConfirmed: false,
      }),
    });
    assert.equal(badReturnRes.status, 400);
    assert.equal((badReturnRes.json as { code: string }).code, 'UNSTITCHED_CONFIRMATION_REQUIRED');

    // Valid unstitched return with uncutUnusedConfirmed: true
    const goodReturnRes = await custClient.request('/api/returns', {
      method: 'POST',
      body: JSON.stringify({
        orderNumber: 'ALN-2026-0002',
        phone: '9876543211',
        type: 'return_refund',
        reason: 'Prefer a different winter shade',
        uncutUnusedConfirmed: true,
      }),
    });
    assert.equal(goodReturnRes.status, 201);
    const createdReturnId = (goodReturnRes.json as { returnRequest: { id: number } }).returnRequest.id;

    // Admin Return QC -> approved -> received -> refunded (qcStatus: passed)
    assert.equal(
      (await supportClient.request(`/api/admin/returns/${createdReturnId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'approved' }),
      })).status,
      200
    );
    assert.equal(
      (await supportClient.request(`/api/admin/returns/${createdReturnId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'received' }),
      })).status,
      200
    );
    const refundRes = await supportClient.request(`/api/admin/returns/${createdReturnId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'refunded', qcStatus: 'passed' }),
    });
    assert.equal(refundRes.status, 200);
    assert.equal((refundRes.json as { restocked: boolean }).restocked, true);
    logStep('OTP login, Order Tracking, Return Unstitched guard & Admin QC refund passed');

    // 13. Hide out-of-stock toggle via Admin Inventory API
    await ownerClient.request('/api/admin/inventory', {
      method: 'PATCH',
      body: JSON.stringify({ variantId: noorVar.id, stock: 0 }),
    });
    await ownerClient.request('/api/admin/inventory', {
      method: 'PATCH',
      body: JSON.stringify({ hideOutOfStock: true }),
    });
    const hiddenProds = await anon.request('/api/products');
    assert.equal(
      (hiddenProds.json as { products: Array<{ slug: string }> }).products.some(
        (p) => p.slug === 'noor-khaddar-suit'
      ),
      false,
      'Out-of-stock product must be hidden when hide_out_of_stock=true'
    );
    await ownerClient.request('/api/admin/inventory', {
      method: 'PATCH',
      body: JSON.stringify({ hideOutOfStock: false }),
    });
    await ownerClient.request('/api/admin/inventory', {
      method: 'PATCH',
      body: JSON.stringify({ variantId: noorVar.id, stock: 24 }),
    });
    logStep('hide_out_of_stock toggle & inline inventory update passed');

    // 14. Reports CSV, Import CSV template, Catalogue CSV & XML feeds, HTML compliance scan
    const gstCsv = await ownerClient.request('/api/admin/reports?type=gst&format=csv');
    assert.equal(gstCsv.status, 200);
    assert.ok(gstCsv.text.includes('hsn_code,gst_rate,taxable_amount,cgst_amount,sgst_amount,igst_amount'));

    const importTemplate = await ownerClient.request('/api/admin/products/import-csv');
    assert.equal(importTemplate.status, 200);
    assert.ok(importTemplate.text.includes('slug,title,subtitle'));

    const feedCsv = await anon.request('/api/feeds/catalogue.csv');
    assert.equal(feedCsv.status, 200);
    assert.ok(feedCsv.text.includes('ALN-KHD-001'));
    assert.ok(!feedCsv.text.toLowerCase().includes('made in pakistan'));

    const feedXml = await anon.request('/api/feeds/catalogue.xml');
    assert.equal(feedXml.status, 200);
    assert.ok(feedXml.text.includes('<rss version="2.0"'));
    assert.ok(feedXml.text.includes('<g:id>ALN-KHD-001</g:id>'));
    assert.ok(!feedXml.text.toLowerCase().includes('made in pakistan'));

    // HTML check across key storefront routes for zero "Made in Pakistan"
    for (const route of ['/', '/collections/all', '/products/noor-khaddar-suit', '/about']) {
      const htmlRes = await anon.request(route);
      assert.equal(htmlRes.status, 200, `Expected 200 on ${route}`);
      assert.ok(
        !htmlRes.text.toLowerCase().includes('made in pakistan'),
        `Compliance violation: "Made in Pakistan" found in HTML on ${route}`
      );
    }
    logStep('GST CSV, CSV import template, Meta/Google CSV/XML feeds & HTML compliance passed');

    // 15. Gate 2 remediation regression checks
    // 15a. Razorpay verify rejects COD orders with 400 COD_NOT_RAZORPAY
    const codRejectCheckout = await anon.request('/api/checkout', {
      method: 'POST',
      body: JSON.stringify({
        customerName: 'COD Verify Guard',
        customerPhone: '9876543251',
        shippingLine1: '14 Linking Road, Bandra',
        shippingCity: 'Mumbai',
        shippingState: 'Maharashtra',
        shippingPincode: '400001',
        paymentMethod: 'COD',
        items: [{ variantId: noorVar.id, quantity: 1 }],
      }),
    });
    assert.equal(codRejectCheckout.status, 201);
    const codGuardOrderId = (codRejectCheckout.json as { order: { id: number } }).order.id;
    const rzpCodReject = await anon.request('/api/payments/razorpay/verify', {
      method: 'POST',
      body: JSON.stringify({
        orderId: codGuardOrderId,
        gatewayOrderId: 'order_fake_cod_guard',
        gatewayPaymentId: 'pay_fake_cod_guard',
        sandboxOutcome: 'success',
      }),
    });
    assert.equal(rzpCodReject.status, 400);
    assert.equal((rzpCodReject.json as { code: string }).code, 'COD_NOT_RAZORPAY');

    // 15b. PATCH /api/admin/orders/[id] rejects confirming Pending Payment once payment_status==='failed' or stock_restocked===1 (409)
    const confirmFailedOrderRes = await ownerClient.request(`/api/admin/orders/${winnerPayload.order.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'Confirmed' }),
    });
    assert.equal(confirmFailedOrderRes.status, 409);
    assert.equal(
      (confirmFailedOrderRes.json as { code: string }).code,
      'PAYMENT_FAILED_OR_RESTOCKED'
    );

    // 15c. Live-mode Razorpay signature verification rejects missing/invalid HMAC (unit + HTTP)
    const prevRzpId = process.env.RAZORPAY_KEY_ID;
    const prevRzpSecret = process.env.RAZORPAY_KEY_SECRET;
    try {
      const liveSecretUnit = 'rzp_live_unit_secret_999';
      process.env.RAZORPAY_KEY_ID = 'rzp_live_unit_id_999';
      process.env.RAZORPAY_KEY_SECRET = liveSecretUnit;

      const missSig = await verifyRazorpaySignature({
        gatewayOrderId: 'order_live_unit_1',
        gatewayPaymentId: 'pay_live_unit_1',
      });
      assert.deepEqual(missSig, { valid: false, mode: 'live' });

      const bypassAttempt = await verifyRazorpaySignature({
        gatewayOrderId: 'order_live_unit_1',
        gatewayPaymentId: 'pay_live_unit_1',
        sandboxOutcome: 'success',
      });
      assert.deepEqual(bypassAttempt, { valid: false, mode: 'live' });

      const badHmac = await verifyRazorpaySignature({
        gatewayOrderId: 'order_live_unit_1',
        gatewayPaymentId: 'pay_live_unit_1',
        gatewaySignature: 'deadbeef0000',
      });
      assert.deepEqual(badHmac, { valid: false, mode: 'live' });

      const goodSig = crypto
        .createHmac('sha256', liveSecretUnit)
        .update('order_live_unit_1|pay_live_unit_1')
        .digest('hex');
      const goodHmac = await verifyRazorpaySignature({
        gatewayOrderId: 'order_live_unit_1',
        gatewayPaymentId: 'pay_live_unit_1',
        gatewaySignature: goodSig,
      });
      assert.deepEqual(goodHmac, { valid: true, mode: 'live' });
    } finally {
      if (prevRzpId === undefined) delete process.env.RAZORPAY_KEY_ID;
      else process.env.RAZORPAY_KEY_ID = prevRzpId;
      if (prevRzpSecret === undefined) delete process.env.RAZORPAY_KEY_SECRET;
      else process.env.RAZORPAY_KEY_SECRET = prevRzpSecret;
    }

    // HTTP live-mode HMAC enforcement via store_settings
    const liveHttpPre1 = await anon.request('/api/checkout', {
      method: 'POST',
      body: JSON.stringify({
        customerName: 'Live HMAC Fail',
        customerPhone: '9876543252',
        shippingLine1: '18 Colaba Road',
        shippingCity: 'Mumbai',
        shippingState: 'Maharashtra',
        shippingPincode: '400001',
        paymentMethod: 'UPI',
        items: [{ variantId: noorVar.id, quantity: 1 }],
      }),
    });
    assert.equal(liveHttpPre1.status, 201);
    const liveFailOrder = liveHttpPre1.json as {
      order: { id: number };
      razorpayOrder: { gatewayOrderId: string };
    };

    const liveHttpPre2 = await anon.request('/api/checkout', {
      method: 'POST',
      body: JSON.stringify({
        customerName: 'Live HMAC Pass',
        customerPhone: '9876543253',
        shippingLine1: '19 Colaba Road',
        shippingCity: 'Mumbai',
        shippingState: 'Maharashtra',
        shippingPincode: '400001',
        paymentMethod: 'UPI',
        items: [{ variantId: noorVar.id, quantity: 1 }],
      }),
    });
    assert.equal(liveHttpPre2.status, 201);
    const livePassOrder = liveHttpPre2.json as {
      order: { id: number };
      razorpayOrder: { gatewayOrderId: string };
    };

    const liveHttpSecret = 'rzp_live_http_secret_2026';
    const setLiveRes = await ownerClient.request('/api/admin/settings', {
      method: 'PATCH',
      body: JSON.stringify({
        razorpay_key_id: 'rzp_live_http_id_2026',
        razorpay_key_secret: liveHttpSecret,
      }),
    });
    assert.equal(setLiveRes.status, 200);

    try {
      // Missing signature even with sandboxOutcome: 'success' must be rejected in live mode
      const liveMissHttp = await anon.request('/api/payments/razorpay/verify', {
        method: 'POST',
        body: JSON.stringify({
          orderId: liveFailOrder.order.id,
          gatewayOrderId: liveFailOrder.razorpayOrder.gatewayOrderId,
          gatewayPaymentId: 'pay_live_http_fail',
          sandboxOutcome: 'success',
        }),
      });
      assert.equal(liveMissHttp.status, 400);
      assert.equal((liveMissHttp.json as { code: string; mode: string }).code, 'INVALID_SIGNATURE');
      assert.equal((liveMissHttp.json as { mode: string }).mode, 'live');

      // Valid HMAC signature must succeed in live mode
      const livePayId = 'pay_live_http_ok_1';
      const validHttpSig = crypto
        .createHmac('sha256', liveHttpSecret)
        .update(`${livePassOrder.razorpayOrder.gatewayOrderId}|${livePayId}`)
        .digest('hex');
      const liveOkHttp = await anon.request('/api/payments/razorpay/verify', {
        method: 'POST',
        body: JSON.stringify({
          orderId: livePassOrder.order.id,
          gatewayOrderId: livePassOrder.razorpayOrder.gatewayOrderId,
          gatewayPaymentId: livePayId,
          gatewaySignature: validHttpSig,
        }),
      });
      assert.equal(liveOkHttp.status, 200);
      assert.equal((liveOkHttp.json as { mode: string }).mode, 'live');
      assert.equal((liveOkHttp.json as { order: { status: string; payment_status: string } }).order.status, 'Confirmed');
      assert.equal((liveOkHttp.json as { order: { payment_status: string } }).order.payment_status, 'paid');
    } finally {
      const resetLiveDb = getDb();
      await resetLiveDb.run(
        "UPDATE store_settings SET value = '' WHERE key IN ('razorpay_key_id', 'razorpay_key_secret')"
      );
      await closeDb();
    }

    // 15d. CSV import: RFC 4180 quoted commas + blank/invalid price rejection without coercing "" to 0
    const csvHeaders =
      'slug,title,subtitle,description,category,fabric,stitch_type,pieces,work,colour,swatch_hex,care_instructions,hsn_code,gst_rate,status,size,sku,price,mrp,stock,image_url';
    const quotedCsv = [
      csvHeaders,
      'csv-quoted-work-suit,CSV Quoted Work Khaddar Suit,Winter suit,"Designed in the Pakistani style · Made in India. Warm khaddar, hand-finished.",Winter Khaddar,Khaddar,Stitched,3 pc,"Zari, Resham",Emerald,#EFE0CE,Dry clean only.,6204,12,live,M,ALN-CSV-Q-01,2599,3299,5,/images/ruhani-khaddar.png',
    ].join('\r\n');

    const quotedImportRes = await ownerClient.request('/api/admin/products/import-csv', {
      method: 'POST',
      body: JSON.stringify({ csv: quotedCsv }),
    });
    assert.equal(quotedImportRes.status, 200);
    const quotedImportJson = quotedImportRes.json as {
      createdProducts: number;
      upsertedVariants: number;
      errors: Array<{ row: number; error: string }>;
    };
    assert.equal(quotedImportJson.createdProducts, 1);
    assert.equal(quotedImportJson.upsertedVariants, 1);
    assert.equal(quotedImportJson.errors.length, 0);

    const importedProdRes = await anon.request('/api/products/csv-quoted-work-suit');
    assert.equal(importedProdRes.status, 200);
    assert.equal((importedProdRes.json as { product: { work: string } }).product.work, 'Zari, Resham');

    const blankPriceCsv = [
      csvHeaders,
      'csv-blank-price-suit,CSV Blank Price Suit,Subtitle,Designed in the Pakistani style · Made in India.,Winter Khaddar,Khaddar,Stitched,3 pc,Zari,Maroon,#EFE0CE,Dry clean only.,6204,12,live,M,ALN-CSV-BLANK-01,,3299,5,/images/noor-khaddar.png',
    ].join('\r\n');
    const blankPriceRes = await ownerClient.request('/api/admin/products/import-csv', {
      method: 'POST',
      body: JSON.stringify({ csv: blankPriceCsv }),
    });
    assert.equal(blankPriceRes.status, 400);
    assert.equal((blankPriceRes.json as { code: string }).code, 'CSV_VALIDATION_FAILED');

    const badPriceCsv = [
      csvHeaders,
      'csv-bad-price-suit,CSV Bad Price Suit,Subtitle,Designed in the Pakistani style · Made in India.,Winter Khaddar,Khaddar,Stitched,3 pc,Zari,Maroon,#EFE0CE,Dry clean only.,6204,12,live,M,ALN-CSV-BAD-01,abc,3299,5,/images/noor-khaddar.png',
    ].join('\r\n');
    const badPriceRes = await ownerClient.request('/api/admin/products/import-csv', {
      method: 'POST',
      body: JSON.stringify({ csv: badPriceCsv }),
    });
    assert.equal(badPriceRes.status, 400);
    assert.equal((badPriceRes.json as { code: string }).code, 'CSV_VALIDATION_FAILED');

    const mixedPriceCsv = [
      csvHeaders,
      'csv-quoted-work-suit,CSV Quoted Work Khaddar Suit,Winter suit,"Designed in the Pakistani style · Made in India. Warm khaddar, hand-finished.",Winter Khaddar,Khaddar,Stitched,3 pc,"Zari, Resham",Emerald,#EFE0CE,Dry clean only.,6204,12,live,L,ALN-CSV-Q-02,2599,3299,4,/images/ruhani-khaddar.png',
      'csv-blank-price-suit,CSV Blank Price Suit,Subtitle,Designed in the Pakistani style · Made in India.,Winter Khaddar,Khaddar,Stitched,3 pc,Zari,Maroon,#EFE0CE,Dry clean only.,6204,12,live,M,ALN-CSV-BLANK-02,,3299,5,/images/noor-khaddar.png',
    ].join('\r\n');
    const mixedPriceRes = await ownerClient.request('/api/admin/products/import-csv', {
      method: 'POST',
      body: JSON.stringify({ csv: mixedPriceCsv }),
    });
    assert.equal(mixedPriceRes.status, 200);
    const mixedJson = mixedPriceRes.json as { errors: Array<{ row: number; error: string }> };
    assert.equal(mixedJson.errors.length, 1);
    assert.ok(mixedJson.errors[0].error.toLowerCase().includes('price'));

    const csvVerifyDb = getDb();
    const zeroPriceVar = await csvVerifyDb.all(
      "SELECT id FROM variants WHERE sku IN ('ALN-CSV-BLANK-01', 'ALN-CSV-BLANK-02', 'ALN-CSV-BAD-01') OR price = 0"
    );
    assert.equal(zeroPriceVar.length, 0, 'Blank/invalid price CSV rows must never coerce to price=0');
    await closeDb();

    // 15e. Formula injection protection in csvEscape & CSV exports
    assert.equal(csvEscape('=CMD()'), "'=CMD()");
    assert.equal(csvEscape('+1+1'), "'+1+1");
    assert.equal(csvEscape('-1'), "'-1");
    assert.equal(csvEscape('@SUM(1,2)'), "\"'@SUM(1,2)\"");
    assert.equal(csvEscape(' =CMD()'), "' =CMD()");
    assert.equal(csvEscape('=1,2'), "\"'=1,2\"");

    const formulaCustomerCheckout = await anon.request('/api/checkout', {
      method: 'POST',
      body: JSON.stringify({
        customerName: '=CMD()',
        customerPhone: '9876543250',
        shippingLine1: '20 Linking Road',
        shippingCity: 'Mumbai',
        shippingState: 'Maharashtra',
        shippingPincode: '400001',
        paymentMethod: 'COD',
        items: [{ variantId: noorVar.id, quantity: 1 }],
      }),
    });
    assert.equal(formulaCustomerCheckout.status, 201);

    const customersCsvRes = await ownerClient.request('/api/admin/customers/export');
    assert.equal(customersCsvRes.status, 200);
    assert.ok(
      customersCsvRes.text.includes("'=CMD()"),
      'Customer CSV export must neutralize formula injection with leading single quote'
    );
    assert.ok(
      !customersCsvRes.text.includes(',=CMD(),'),
      'Customer CSV export must not contain raw unescaped =CMD() formula cell'
    );

    // 15f. Primary image selection on POST /api/admin/products & PATCH /api/admin/products/[id]
    const imgProdRes = await ownerClient.request('/api/admin/products', {
      method: 'POST',
      body: JSON.stringify({
        slug: 'reg-primary-image-test',
        title: 'Regression Primary Image Suit',
        subtitle: 'Primary image check',
        description: 'Designed in the Pakistani style · Made in India. Regression test product for primary image selection.',
        category: 'Winter Khaddar',
        fabric: 'Khaddar',
        stitchType: 'Stitched',
        pieces: '3 pc',
        work: 'Embroidered',
        colour: 'Maroon',
        swatchHex: '#EFE0CE',
        careInstructions: 'Dry clean recommended.',
        hsnCode: '6204',
        gstRate: 12,
        status: 'live',
        images: [
          { url: '/images/noor-khaddar.png', altText: 'Image index 0', sortOrder: 0, isPrimary: false },
          { url: '/images/ruhani-khaddar.png', altText: 'Image index 1', sortOrder: 1, isPrimary: true },
        ],
        variants: [
          { size: 'M', sku: 'ALN-REG-IMG-01', price: 2499, mrp: 2999, stock: 5 },
        ],
      }),
    });
    assert.equal(imgProdRes.status, 201);
    const regImgProdId = (imgProdRes.json as { product: { id: number } }).product.id;

    const imgDb1 = getDb();
    const postImgs = await imgDb1.all<{ url: string; sort_order: number; is_primary: number }>(
      'SELECT url, sort_order, is_primary FROM product_images WHERE product_id = ? ORDER BY sort_order ASC, id ASC',
      regImgProdId
    );
    await closeDb();
    assert.equal(postImgs.length, 2);
    assert.equal(postImgs[0].url, '/images/noor-khaddar.png');
    assert.equal(postImgs[0].is_primary, 0, 'POST: index 0 with isPrimary=false must have is_primary=0');
    assert.equal(postImgs[1].url, '/images/ruhani-khaddar.png');
    assert.equal(postImgs[1].is_primary, 1, 'POST: index 1 with isPrimary=true must have is_primary=1');

    const patchImgRes = await ownerClient.request(`/api/admin/products/${regImgProdId}`, {
      method: 'PATCH',
      body: JSON.stringify({
        images: [
          { url: '/images/hina-khaddar.png', altText: 'Patched index 0', sortOrder: 0, isPrimary: false },
          { url: '/images/zoya-chiffon.png', altText: 'Patched index 1', sortOrder: 1, isPrimary: true },
        ],
      }),
    });
    assert.equal(patchImgRes.status, 200);

    const imgDb2 = getDb();
    const patchImgs = await imgDb2.all<{ url: string; sort_order: number; is_primary: number }>(
      'SELECT url, sort_order, is_primary FROM product_images WHERE product_id = ? ORDER BY sort_order ASC, id ASC',
      regImgProdId
    );
    await closeDb();
    assert.equal(patchImgs.length, 2);
    assert.equal(patchImgs[0].url, '/images/hina-khaddar.png');
    assert.equal(patchImgs[0].is_primary, 0, 'PATCH: index 0 with isPrimary=false must have is_primary=0');
    assert.equal(patchImgs[1].url, '/images/zoya-chiffon.png');
    assert.equal(patchImgs[1].is_primary, 1, 'PATCH: index 1 with isPrimary=true must have is_primary=1');

    // 15g. /api/feeds/catalogue.csv formula-injection safety
    const patchFormulaTitleRes = await ownerClient.request(`/api/admin/products/${regImgProdId}`, {
      method: 'PATCH',
      body: JSON.stringify({ title: '=CMD() Suit' }),
    });
    assert.equal(patchFormulaTitleRes.status, 200);

    const feedFormulaCsvRes = await anon.request('/api/feeds/catalogue.csv');
    assert.equal(feedFormulaCsvRes.status, 200);
    assert.ok(
      feedFormulaCsvRes.text.includes("'=CMD() Suit"),
      '/api/feeds/catalogue.csv must neutralize leading = formula with single quote'
    );
    assert.ok(
      !feedFormulaCsvRes.text.includes(',=CMD() Suit,'),
      '/api/feeds/catalogue.csv must not contain raw unescaped =CMD() Suit cell'
    );

    const delRegProdRes = await ownerClient.request(`/api/admin/products/${regImgProdId}`, {
      method: 'DELETE',
    });
    assert.equal(delRegProdRes.status, 200);
    assert.equal((delRegProdRes.json as { archived: boolean }).archived, false);

    logStep('Gate 2 remediation regressions (COD verify, failed-order confirm 409, live HMAC, RFC 4180 CSV, formula injection, primary image & catalogue feed CSV) passed');

    // 16. Phase 1 Security, Privacy & DPDP Regressions
    // 16a. /thank-you requires valid receipt_token and does not leak street address or phone without it
    const secDb1 = getDb();
    const order1Row = await secDb1.get<{
      receipt_token: string;
      shipping_line1: string;
      customer_phone: string;
    }>(
      "SELECT receipt_token, shipping_line1, customer_phone FROM orders WHERE order_number = 'ALN-2026-0001'"
    );
    await closeDb();
    assert.ok(
      order1Row && order1Row.receipt_token.length >= 16,
      'ALN-2026-0001 must have a generated receipt_token'
    );

    const thankYouNoToken = await anon.request('/thank-you?orderNumber=ALN-2026-0001');
    assert.equal(thankYouNoToken.status, 200);
    assert.ok(
      !thankYouNoToken.text.includes(order1Row.shipping_line1),
      '/thank-you without token must NOT leak customer street address'
    );
    assert.ok(
      !thankYouNoToken.text.includes(order1Row.customer_phone),
      '/thank-you without token must NOT leak customer phone'
    );

    const thankYouWithToken = await anon.request(
      `/thank-you?orderNumber=ALN-2026-0001&token=${encodeURIComponent(order1Row.receipt_token)}`
    );
    assert.equal(thankYouWithToken.status, 200);
    assert.ok(
      thankYouWithToken.text.includes('ALN-2026-0001'),
      '/thank-you with valid receipt_token must render order number'
    );
    assert.ok(
      thankYouWithToken.text.includes(order1Row.shipping_line1),
      '/thank-you with valid receipt_token must render receipt shipping details'
    );

    // 16b. Guest checkout with existing customer phone & saveAddress: true must NOT overwrite name or inject address
    const secDb2 = getDb();
    const ayeshaBefore = await secDb2.get<{ id: number; name: string }>(
      "SELECT id, name FROM customers WHERE phone = '9876543211'"
    );
    assert.ok(ayeshaBefore, 'Expected seeded customer 9876543211');
    const ayeshaAddrBefore =
      (
        await secDb2.get<{ c: number }>(
          'SELECT COUNT(*) AS c FROM addresses WHERE customer_id = ?',
          ayeshaBefore.id
        )
      )?.c ?? 0;
    await closeDb();

    const guestSpoofRes = await anon.request('/api/checkout', {
      method: 'POST',
      body: JSON.stringify({
        customerName: 'Spoofed Guest Overwrite',
        customerPhone: '9876543211',
        shippingLine1: '999 Spoofed Injected Address',
        shippingCity: 'Mumbai',
        shippingState: 'Maharashtra',
        shippingPincode: '400001',
        paymentMethod: 'COD',
        saveAddress: true,
        items: [{ variantId: noorVar.id, quantity: 1 }],
      }),
    });
    assert.equal(guestSpoofRes.status, 201);

    const secDb3 = getDb();
    const ayeshaAfter = await secDb3.get<{ id: number; name: string }>(
      "SELECT id, name FROM customers WHERE phone = '9876543211'"
    );
    const ayeshaAddrAfter =
      (
        await secDb3.get<{ c: number }>(
          'SELECT COUNT(*) AS c FROM addresses WHERE customer_id = ?',
          ayeshaBefore.id
        )
      )?.c ?? 0;
    const injectedAddr = await secDb3.get<{ id: number }>(
      "SELECT id FROM addresses WHERE customer_id = ? AND line1 = '999 Spoofed Injected Address'",
      ayeshaBefore.id
    );
    await closeDb();

    assert.equal(
      ayeshaAfter?.name,
      ayeshaBefore.name,
      'Guest checkout must NOT overwrite existing customer name'
    );
    assert.equal(
      ayeshaAddrAfter,
      ayeshaAddrBefore,
      'Guest checkout with saveAddress=true must NOT inject address into existing customer address book'
    );
    assert.equal(injectedAddr, undefined);

    // 16c. /api/orders/track & /api/account must never leak admin_notes or staff customers.notes
    const secDb4 = getDb();
    await secDb4.run(
      "UPDATE customers SET notes = 'INTERNAL_VIP_STAFF_NOTE_DO_NOT_LEAK' WHERE phone = '9876543211'"
    );
    await secDb4.run(
      "UPDATE returns SET admin_notes = 'INTERNAL_RETURN_QC_NOTE_DO_NOT_LEAK' WHERE id = ?",
      createdReturnId
    );
    await closeDb();

    const trackPrivacyRes = await anon.request(
      '/api/orders/track?orderNumber=ALN-2026-0002&phone=9876543211'
    );
    assert.equal(trackPrivacyRes.status, 200);
    assert.ok(
      !trackPrivacyRes.text.includes('INTERNAL_RETURN_QC_NOTE_DO_NOT_LEAK'),
      '/api/orders/track must never leak returns.admin_notes'
    );
    const trackReturns =
      (trackPrivacyRes.json as { returns?: Array<Record<string, unknown>> }).returns ?? [];
    for (const r of trackReturns) {
      assert.equal(
        'admin_notes' in r,
        false,
        '/api/orders/track return payload must omit admin_notes'
      );
    }

    const accountPrivacyRes = await custClient.request('/api/account');
    assert.equal(accountPrivacyRes.status, 200);
    assert.ok(
      !accountPrivacyRes.text.includes('INTERNAL_VIP_STAFF_NOTE_DO_NOT_LEAK'),
      '/api/account must never leak staff customers.notes'
    );
    const accountCust = (accountPrivacyRes.json as { customer: Record<string, unknown> }).customer;
    assert.equal(
      'notes' in accountCust,
      false,
      '/api/account customer payload must omit staff notes'
    );

    // 16d. Authenticated GET /api/account/export (200 JSON, Cache-Control: no-store) & POST /api/subscribers/unsubscribe
    const unauthExportRes = await anon.request('/api/account/export');
    assert.equal(unauthExportRes.status, 401, 'Unauthenticated /api/account/export must return 401');

    const exportRes = await custClient.request('/api/account/export');
    assert.equal(exportRes.status, 200);
    assert.ok(
      exportRes.json !== null && typeof exportRes.json === 'object',
      '/api/account/export must return valid JSON'
    );
    assert.ok(
      (exportRes.headers.get('cache-control') || '').toLowerCase().includes('no-store'),
      '/api/account/export must include Cache-Control: no-store'
    );

    const subCreateRes = await anon.request('/api/subscribers', {
      method: 'POST',
      body: JSON.stringify({
        channel: 'email',
        contact: 'dpdp-unsub@example.in',
        source: 'verify',
      }),
    });
    assert.equal(subCreateRes.status, 201);

    const unsubRes = await anon.request('/api/subscribers/unsubscribe', {
      method: 'POST',
      body: JSON.stringify({
        channel: 'email',
        contact: 'dpdp-unsub@example.in',
      }),
    });
    assert.equal(unsubRes.status, 200);

    const secDb5 = getDb();
    const subAfter = await secDb5.get<{ is_active: number }>(
      "SELECT is_active FROM subscribers WHERE contact = 'dpdp-unsub@example.in'"
    );
    await closeDb();
    assert.equal(subAfter?.is_active, 0, 'POST /api/subscribers/unsubscribe must deactivate subscriber');

    // 16e. POST /api/webhooks/razorpay rejects invalid signature with 401 (or 503 if unconfigured)
    const webhookNoSecretRes = await anon.request('/api/webhooks/razorpay', {
      method: 'POST',
      headers: {
        'x-razorpay-signature': 'invalid_signature_deadbeef',
      },
      body: JSON.stringify({ event: 'payment.captured', payload: {} }),
    });
    assert.ok(
      webhookNoSecretRes.status === 401 || webhookNoSecretRes.status === 503,
      `Expected 401 or 503 from /api/webhooks/razorpay when unconfigured, got ${webhookNoSecretRes.status}`
    );

    const setWhSecretRes = await ownerClient.request('/api/admin/settings', {
      method: 'PATCH',
      body: JSON.stringify({ razorpay_webhook_secret: 'whsec_verify_2026_secret' }),
    });
    assert.equal(setWhSecretRes.status, 200);
    try {
      const webhookBadSigRes = await anon.request('/api/webhooks/razorpay', {
        method: 'POST',
        headers: {
          'x-razorpay-signature': 'invalid_signature_deadbeef',
        },
        body: JSON.stringify({ event: 'payment.captured', payload: {} }),
      });
      assert.equal(
        webhookBadSigRes.status,
        401,
        'Configured /api/webhooks/razorpay must reject invalid signature with 401'
      );
    } finally {
      const clearWhDb = getDb();
      await clearWhDb.run(
        "UPDATE store_settings SET value = '' WHERE key = 'razorpay_webhook_secret'"
      );
      await closeDb();
    }

    // 16f. Encrypted secret check: raw store_settings.value in SQLite is NOT plaintext (startsWith('enc:v1:'))
    const encSecretPlain = 'rzp_enc_check_secret_4321';
    const encPatchRes = await ownerClient.request('/api/admin/settings', {
      method: 'PATCH',
      body: JSON.stringify({ razorpay_key_secret: encSecretPlain }),
    });
    assert.equal(encPatchRes.status, 200);
    assert.equal(
      (encPatchRes.json as { settings: Record<string, string> }).settings.razorpay_key_secret,
      '****4321'
    );

    const secDb6 = getDb();
    const rawSecretRow = await secDb6.get<{ value: string }>(
      "SELECT value FROM store_settings WHERE key = 'razorpay_key_secret'"
    );
    await secDb6.run("UPDATE store_settings SET value = '' WHERE key = 'razorpay_key_secret'");
    await closeDb();

    assert.ok(rawSecretRow && rawSecretRow.value.length > 0, 'Expected stored razorpay_key_secret row');
    assert.notEqual(
      rawSecretRow.value,
      encSecretPlain,
      'Raw store_settings.value must NOT store plaintext secret'
    );
    assert.ok(
      rawSecretRow.value.startsWith('enc:v1:'),
      `Expected raw SQLite secret to start with enc:v1:, got ${rawSecretRow.value.slice(0, 12)}`
    );

    // 16g. CGST Rule 46 invoice number length (<= 16 chars)
    const gstInvDefault = formatGstInvoiceNumber('ALN-2026-0001');
    const gstInvDated = formatGstInvoiceNumber('ALN-2026-0001', '2026-12-16T00:00:00.000Z');
    assert.ok(
      gstInvDefault.length > 0 && gstInvDefault.length <= 16,
      `Expected formatGstInvoiceNumber <= 16 chars, got ${gstInvDefault}`
    );
    assert.ok(
      gstInvDated.length > 0 && gstInvDated.length <= 16,
      `Expected formatGstInvoiceNumber(dated) <= 16 chars, got ${gstInvDated}`
    );

    logStep('Section 16 Phase 1 security, privacy, DPDP, encrypted secrets, webhook & CGST invoice regressions passed');

    console.log('\nALL VERIFY CHECKS PASSED SUCCESSFULLY.');
  } finally {
    await stopServerProcess(serverProc);
    await closeDb();
    removeDbFiles(tmpDbPath);
  }
}

run().catch((err) => {
  console.error('\nVERIFY FAILED:', err);
  process.exit(1);
});
