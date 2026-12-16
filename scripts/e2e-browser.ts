import assert from 'node:assert/strict';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import type { Browser, Page } from 'playwright';
import { closeDb } from '../src/db';
import { seedDatabase } from '../src/db/seed';
import { launchAlnoorBrowser } from './browser-launch';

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

function attachPageMonitors(
  page: Page,
  pageErrors: string[],
  serverErrors: string[]
): void {
  page.on('pageerror', (err) => {
    pageErrors.push(`${page.url()}: ${err.message}`);
  });
  page.on('response', (res) => {
    if (res.status() >= 500) {
      serverErrors.push(`${res.status()} on ${res.url()}`);
    }
  });
}

async function assertPageHealth(page: Page, routeLabel: string): Promise<void> {
  // Ensure lazy-loaded images enter viewport and finish loading
  await page.evaluate(async () => {
    const imgs = Array.from(document.querySelectorAll('img'));
    for (const img of imgs) {
      if (img.loading === 'lazy') {
        img.loading = 'eager';
      }
      img.scrollIntoView({ behavior: 'instant', block: 'center' });
    }
    await Promise.all(
      imgs.map((img) => {
        if (img.complete) return Promise.resolve();
        return new Promise<void>((resolve) => {
          const timer = setTimeout(resolve, 6000);
          img.addEventListener(
            'load',
            () => {
              clearTimeout(timer);
              resolve();
            },
            { once: true }
          );
          img.addEventListener(
            'error',
            () => {
              clearTimeout(timer);
              resolve();
            },
            { once: true }
          );
        });
      })
    );
    window.scrollTo(0, 0);
  });

  const check = await page.evaluate(() => {
    const imgs = Array.from(document.querySelectorAll('img'));
    const brokenImgs = imgs
      .filter((img) => !img.complete || img.naturalWidth <= 0)
      .map((img) => img.getAttribute('src') || img.alt || 'unknown');

    const bodyText = (document.body.innerText || '').toLowerCase();
    const hasForbiddenOrigin = bodyText.includes('made in pakistan');

    return {
      imgCount: imgs.length,
      brokenImgs,
      hasForbiddenOrigin,
    };
  });

  assert.deepEqual(
    check.brokenImgs,
    [],
    `Broken images on ${routeLabel}: ${check.brokenImgs.join(', ')}`
  );
  assert.equal(
    check.hasForbiddenOrigin,
    false,
    `Compliance violation: "Made in Pakistan" rendered on ${routeLabel}`
  );
}

function logStep(label: string): void {
  console.log(`✓ ${label}`);
}

async function run(): Promise<void> {
  const tmpDbPath = path.join(os.tmpdir(), `alnoor-e2e-${Date.now()}-${process.pid}.db`);
  process.env.ALNOOR_DB_PATH = tmpDbPath;
  process.env.SESSION_SECRET = process.env.SESSION_SECRET || 'alnoor-e2e-secret-key';

  let serverProc: ChildProcess | null = null;
  let browser: Browser | null = null;

  try {
    console.log(`Using isolated E2E DB: ${tmpDbPath}`);
    await seedDatabase();
    await closeDb();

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

    await waitForHealth(baseUrl);
    logStep(`Production server started on ${baseUrl}`);

    browser = await launchAlnoorBrowser();
    const pageErrors: string[] = [];
    const serverErrors: string[] = [];

    // =========================================================================
    // 1. DESKTOP (1280x800) ROUTE SWEEP + CSS TOKENS & FONTS CHECK
    // =========================================================================
    const desktopCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await desktopCtx.newPage();
    attachPageMonitors(page, pageErrors, serverErrors);

    await page.goto(`${baseUrl}/`, { waitUntil: 'networkidle' });
    await assertPageHealth(page, '/');

    // Verify computed CSS tokens & loaded fonts on /
    const designCheck = await page.evaluate(async () => {
      await document.fonts.ready;
      const rootStyle = getComputedStyle(document.documentElement);
      const bodyStyle = getComputedStyle(document.body);
      const wordmark = document.querySelector('.wordmark');
      const wordmarkStyle = wordmark ? getComputedStyle(wordmark) : null;
      const loadedFamilies = Array.from(document.fonts)
        .filter((f) => f.status === 'loaded')
        .map((f) => f.family.replace(/['"]/g, ''));

      return {
        tokenMaroon: rootStyle.getPropertyValue('--color-maroon').trim().toUpperCase(),
        tokenCream: rootStyle.getPropertyValue('--color-cream').trim().toUpperCase(),
        bodyBg: bodyStyle.backgroundColor,
        wordmarkColor: wordmarkStyle?.color || '',
        loadedFamilies: Array.from(new Set(loadedFamilies)),
      };
    });

    assert.equal(designCheck.tokenMaroon, '#5B1A2B');
    assert.equal(designCheck.tokenCream, '#FAF4EA');
    assert.equal(designCheck.bodyBg, 'rgb(250, 244, 234)');
    assert.equal(designCheck.wordmarkColor, 'rgb(91, 26, 43)');
    assert.ok(
      designCheck.loadedFamilies.some((f) => f.includes('Cormorant Garamond')),
      `Expected Cormorant Garamond loaded, got: ${designCheck.loadedFamilies.join(', ')}`
    );
    assert.ok(
      designCheck.loadedFamilies.some((f) => f.includes('Inter')),
      `Expected Inter loaded, got: ${designCheck.loadedFamilies.join(', ')}`
    );
    logStep('Homepage CSS tokens (#5B1A2B, #FAF4EA) & local fonts (Cormorant Garamond, Inter) verified');

    // Sweep all storefront routes
    const storefrontRoutes = [
      '/collections/all',
      '/collections/winter',
      '/products/noor-khaddar-suit',
      '/search',
      '/wishlist',
      '/cart',
      '/checkout',
      '/track-order',
      '/account/login',
      '/about',
      '/size-guide',
      '/fabric-care',
      '/shipping-policy',
      '/returns',
      '/faq',
      '/contact',
      '/privacy',
      '/terms',
      '/blog',
    ];

    for (const route of storefrontRoutes) {
      const res = await page.goto(`${baseUrl}${route}`, { waitUntil: 'networkidle' });
      assert.ok(res && res.status() < 400, `Expected <400 on ${route}, got ${res?.status()}`);
      await assertPageHealth(page, route);
    }

    // 404 check
    const res404 = await page.goto(`${baseUrl}/nonexistent-404-check`, { waitUntil: 'networkidle' });
    assert.equal(res404?.status(), 404, 'Expected HTTP 404 on nonexistent route');
    await page.getByText('Back to Homepage').waitFor({ state: 'visible' });
    logStep('All 20 storefront routes + 404 recovery verified with zero broken images');

    // =========================================================================
    // 2. DESKTOP CUSTOMER FLOW (Catalog -> PDP -> CartDrawer -> Cart -> Prepaid UPI -> COD -> Track -> OTP -> Account Invoice -> Return)
    // =========================================================================
    await page.goto(`${baseUrl}/`, { waitUntil: 'networkidle' });
    await page.goto(`${baseUrl}/collections/all`, { waitUntil: 'networkidle' });
    await page.selectOption('select[aria-label="Filter by category"]', 'Winter Khaddar');
    await page.waitForSelector('[data-testid="product-card-ruhani-khaddar-suit"]');
    await page.locator('[data-testid="product-card-ruhani-khaddar-suit"] a').first().click();
    await page.waitForURL('**/products/ruhani-khaddar-suit');
    await assertPageHealth(page, '/products/ruhani-khaddar-suit (filtered)');

    // PDP pincode check (400001)
    await page.fill('input[aria-label="Delivery pincode"]', '400001');
    await page.getByRole('button', { name: 'Check', exact: true }).click();
    await page.locator('[data-testid="pincode-result"]').waitFor({ state: 'visible' });
    const pinText = await page.locator('[data-testid="pincode-result"]').innerText();
    assert.ok(pinText.includes('Mumbai'), `Expected Mumbai in pincode result, got ${pinText}`);

    // Select size M, Add to Cart -> CartDrawer opens
    await page.getByRole('radio', { name: 'M', exact: true }).click();
    await page.locator('[data-testid="add-to-cart-btn"]').click();
    const drawer = page.getByRole('dialog', { name: 'Shopping Bag' });
    await drawer.waitFor({ state: 'visible' });
    await drawer.getByText('Your Selection (1)').waitFor({ state: 'visible' });
    await drawer.getByRole('link', { name: 'View Bag' }).click();
    await page.waitForURL('**/cart');

    // Cart coupon WELCOME10
    await page.fill('input[aria-label="Coupon code"]', 'WELCOME10');
    await page.getByRole('button', { name: 'Apply', exact: true }).click();
    await page.getByText('Coupon WELCOME10 applied!').waitFor({ state: 'visible' });
    await page.getByRole('link', { name: 'Proceed to Checkout' }).click();
    await page.waitForURL('**/checkout');

    // 5-step Checkout: Prepaid UPI Sandbox success
    await page.fill('#checkout-name', 'Zara Siddiqui');
    await page.fill('#checkout-phone', '9876543210');
    await page.fill('#checkout-email', 'zara.s@example.in');
    await page.getByRole('button', { name: /Continue to Delivery Address/i }).click();

    await page.fill('#ship-pincode', '400001');
    await page.waitForFunction(() => {
      const city = document.querySelector<HTMLInputElement>('#ship-city')?.value || '';
      return city.toLowerCase().includes('mumbai');
    });
    await page.fill('#ship-line1', '42 Marine Lines, Churchgate');
    await page.getByRole('button', { name: /Continue to Shipping Method/i }).click();

    await page.getByRole('button', { name: /Continue to Payment/i }).click();
    await page.getByRole('button', { name: /Review & Place Order/i }).click();

    await page.getByRole('button', { name: /Pay .* via Razorpay/i }).click();
    const rzpModal = page.getByRole('dialog', { name: /Razorpay Payment Sheet/i });
    await rzpModal.waitFor({ state: 'visible' });
    await rzpModal.getByRole('button', { name: 'Simulate Payment Success' }).click();
    await page.waitForURL(/\/thank-you\?.*orderNumber=/);
    const prepaidUrl = new URL(page.url());
    const prepaidOrderNumber = prepaidUrl.searchParams.get('orderNumber') || '';
    const prepaidToken = prepaidUrl.searchParams.get('token') || '';
    assert.ok(prepaidOrderNumber.startsWith('ALN-'), `Expected ALN-* order number, got ${prepaidOrderNumber}`);
    assert.ok(prepaidToken.length >= 16, `Expected receipt token on /thank-you URL, got ${page.url()}`);
    await page.getByText('ORDER CONFIRMED').waitFor({ state: 'visible' });
    logStep(`Desktop Prepaid UPI checkout completed (${prepaidOrderNumber})`);

    // Also submit a pending review on ruhani-khaddar-suit so Admin can approve it in /admin/reviews
    await page.goto(`${baseUrl}/products/ruhani-khaddar-suit`, { waitUntil: 'networkidle' });
    await page.fill('#rev-name', 'Zara Siddiqui');
    await page.fill('#rev-city', 'Mumbai');
    await page.fill('#rev-title', 'Warm emerald khaddar');
    await page.fill('#rev-body', 'Lovely winter khaddar drape and neat velvet border finishing.');
    await page.getByRole('button', { name: 'Submit Review' }).click();
    await page.getByText(/Thank you for your review/i).waitFor({ state: 'visible' });

    // Separate COD checkout via Buy Now on Noor Khaddar (₹2,499 <= ₹5,000)
    await page.goto(`${baseUrl}/products/noor-khaddar-suit`, { waitUntil: 'networkidle' });
    await page.locator('[data-testid="buy-now-btn"]').click();
    await page.waitForURL('**/checkout');

    await page.fill('#checkout-name', 'Kavita Ahmedabad');
    await page.fill('#checkout-phone', '9876543214');
    await page.getByRole('button', { name: /Continue to Delivery Address/i }).click();

    await page.fill('#ship-pincode', '380001');
    await page.waitForFunction(() => {
      const city = document.querySelector<HTMLInputElement>('#ship-city')?.value || '';
      return city.toLowerCase().includes('ahmedabad');
    });
    await page.fill('#ship-line1', '12 CG Road Navrangpura');
    await page.getByRole('button', { name: /Continue to Shipping Method/i }).click();
    await page.getByRole('button', { name: /Continue to Payment/i }).click();

    await page.getByLabel(/Cash on Delivery \(COD\)/i).check();
    await page.getByRole('button', { name: /Review & Place Order/i }).click();
    await page.getByRole('button', { name: /Place COD Order/i }).click();
    await page.waitForURL(/\/thank-you\?.*orderNumber=/);
    const codUrl = new URL(page.url());
    const codOrderNumber = codUrl.searchParams.get('orderNumber') || '';
    const codToken = codUrl.searchParams.get('token') || '';
    assert.ok(codOrderNumber.startsWith('ALN-'), `Expected COD ALN-* order number, got ${codOrderNumber}`);
    assert.ok(codToken.length >= 16, `Expected COD receipt token on /thank-you URL, got ${page.url()}`);
    await page.getByText('COD ORDER PLACED').waitFor({ state: 'visible' });
    logStep(`Desktop COD checkout completed (${codOrderNumber})`);

    // Track Order
    await page.goto(`${baseUrl}/track-order`, { waitUntil: 'networkidle' });
    await page.fill('#track-order-number', prepaidOrderNumber);
    await page.fill('#track-phone', '9876543210');
    await page.getByRole('button', { name: 'Track Order' }).click();
    await page.getByText('Fulfillment Timeline').waitFor({ state: 'visible' });
    await page.getByText('Confirmed').first().waitFor({ state: 'visible' });

    // OTP Login -> Account Orders -> Printable GST Invoice -> Return Request
    await page.goto(`${baseUrl}/account/login`, { waitUntil: 'networkidle' });
    await page.fill('#login-phone', '9876543211'); // Ayesha Khan (has delivered order ALN-2026-0002)
    await page.getByRole('button', { name: 'Send 6-Digit OTP' }).click();
    await page.getByText('Sandbox Mode OTP').waitFor({ state: 'visible' });
    await page.getByRole('button', { name: 'Fill OTP' }).click();
    await page.getByRole('button', { name: 'Verify & Sign In' }).click();
    await page.waitForURL('**/account');

    await page.goto(`${baseUrl}/account/orders`, { waitUntil: 'networkidle' });
    await page.getByText('ALN-2026-0002').waitFor({ state: 'visible' });
    // Navigate to ALN-2026-0002 detail page
    const aln2Card = page.locator('.surface-card', { hasText: 'ALN-2026-0002' });
    await aln2Card.getByRole('link', { name: /View Details & GST Invoice/i }).click();
    await page.waitForURL('**/account/orders/*');
    await page.getByText('TAX INVOICE (Original for Recipient)').waitFor({ state: 'visible' });
    await page.getByText(/Inter-State \(IGST\)/i).waitFor({ state: 'visible' });

    // Submit Return Request from Order Detail modal
    await page.getByRole('button', { name: /Request Return \/ Exchange/i }).click();
    const retModal = page.getByRole('dialog');
    await retModal.waitFor({ state: 'visible' });
    await retModal.locator('#ret-reason').fill('Prefer a lighter cotton weave for travel');
    await retModal.locator('input[type="checkbox"]').check();
    await retModal.getByRole('button', { name: 'Submit Request' }).click();
    await page.getByText(/Return\/Exchange request #\d+ submitted successfully/i).waitFor({
      state: 'visible',
    });
    logStep('Track Order, OTP Login, Account Orders, GST Tax Invoice & Return Request verified');

    await desktopCtx.close();

    // =========================================================================
    // 3. ADMIN FLOW (Owner full workflow + remaining admin routes + Packing staff RBAC)
    // =========================================================================
    const adminCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const adminPage = await adminCtx.newPage();
    attachPageMonitors(adminPage, pageErrors, serverErrors);

    await adminPage.goto(`${baseUrl}/admin/login`, { waitUntil: 'networkidle' });
    await adminPage.fill('#admin-email', 'owner@alnoorindia.in');
    await adminPage.fill('#admin-password', 'Alnoor@2026');
    await adminPage.getByRole('button', { name: 'Sign In to Admin Panel' }).click();
    await adminPage.waitForURL('**/admin');
    await adminPage.getByText('Atelier Dashboard').waitFor({ state: 'visible' });
    await assertPageHealth(adminPage, '/admin');

    // Orders: 1-click Confirm COD on codOrderNumber
    await adminPage.goto(`${baseUrl}/admin/orders`, { waitUntil: 'networkidle' });
    const codRow = adminPage.locator('tr', { hasText: codOrderNumber });
    await codRow.waitFor({ state: 'visible' });
    await codRow.getByRole('button', { name: 'Confirm COD' }).click();
    await adminPage.getByText(new RegExp(`Order ${codOrderNumber} moved to Confirmed`)).waitFor({
      state: 'visible',
    });

    // Order Detail: Generate AWB & Ship
    await codRow.getByRole('link', { name: 'Manage' }).click();
    await adminPage.waitForURL('**/admin/orders/*');
    await adminPage.getByRole('button', { name: 'Generate AWB & Ship' }).click();
    await adminPage.getByText(/Shipment created/i).waitFor({ state: 'visible' });
    await adminPage.getByText('Active Shipment').waitFor({ state: 'visible' });

    // Inventory: inline stock update
    await adminPage.goto(`${baseUrl}/admin/inventory`, { waitUntil: 'networkidle' });
    const firstInvRow = adminPage.locator('tbody tr').first();
    await firstInvRow.waitFor({ state: 'visible' });
    const stockInput = firstInvRow.locator('input[type="number"]').first();
    await stockInput.fill('15');
    await firstInvRow.getByRole('button', { name: 'Save' }).click();
    await adminPage.getByText(/Updated SKU .* stock to 15/i).waitFor({ state: 'visible' });

    // Reviews: approve pending review
    await adminPage.goto(`${baseUrl}/admin/reviews`, { waitUntil: 'networkidle' });
    await adminPage.getByRole('button', { name: 'Pending Approval' }).click();
    const pendingReviewBtn = adminPage.getByRole('button', { name: 'Approve', exact: true }).first();
    await pendingReviewBtn.waitFor({ state: 'visible' });
    await pendingReviewBtn.click();
    await adminPage.getByText(/Review #\d+ updated/i).waitFor({ state: 'visible' });

    // Reports: GST tab
    await adminPage.goto(`${baseUrl}/admin/reports`, { waitUntil: 'networkidle' });
    await adminPage.getByRole('button', { name: 'GST Tax Report (HSN)' }).click();
    await adminPage.getByText('HSN-Wise GST Summary (GSTR-1 Ready)').waitFor({ state: 'visible' });

    // Remaining admin routes sweep
    const adminRoutes = [
      '/admin/orders/abandoned',
      '/admin/orders/returns',
      '/admin/products',
      '/admin/products/new',
      '/admin/collections',
      '/admin/customers',
      '/admin/discounts',
      '/admin/shipping',
      '/admin/payments',
      '/admin/content',
      '/admin/marketing',
      '/admin/settings',
      '/admin/staff',
    ];
    for (const route of adminRoutes) {
      const r = await adminPage.goto(`${baseUrl}${route}`, { waitUntil: 'networkidle' });
      assert.ok(r && r.status() < 400, `Expected <400 on ${route}, got ${r?.status()}`);
      await assertPageHealth(adminPage, route);
    }
    logStep('Admin workflow (Confirm COD, AWB Ship, Inventory, Approve Review, GST Report & all 15 modules) verified');
    await adminCtx.close();

    // Packing staff RBAC UI + API verification
    const packingCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const packingPage = await packingCtx.newPage();
    attachPageMonitors(packingPage, pageErrors, serverErrors);

    await packingPage.goto(`${baseUrl}/admin/login`, { waitUntil: 'networkidle' });
    await packingPage.fill('#admin-email', 'packing@alnoorindia.in');
    await packingPage.fill('#admin-password', 'Alnoor@2026');
    await packingPage.getByRole('button', { name: 'Sign In to Admin Panel' }).click();
    await packingPage.waitForURL('**/admin');
    await packingPage.goto(`${baseUrl}/admin/settings`, { waitUntil: 'networkidle' });
    await packingPage.getByText(/Access Restricted \(403\)/i).waitFor({ state: 'visible' });

    const rbacStatuses = await packingPage.evaluate(async () => {
      const [s, p, o] = await Promise.all([
        fetch('/api/admin/settings').then((r) => r.status),
        fetch('/api/admin/payments').then((r) => r.status),
        fetch('/api/admin/orders').then((r) => r.status),
      ]);
      return { settings: s, payments: p, orders: o };
    });
    assert.equal(rbacStatuses.settings, 403);
    assert.equal(rbacStatuses.payments, 403);
    assert.equal(rbacStatuses.orders, 200);
    logStep('Packing staff RBAC UI (Access Restricted 403) & API enforcement verified');
    await packingCtx.close();

    // =========================================================================
    // 4. MOBILE (390x844) E2E
    // =========================================================================
    const mobileCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const mobilePage = await mobileCtx.newPage();
    attachPageMonitors(mobilePage, pageErrors, serverErrors);

    await mobilePage.goto(`${baseUrl}/`, { waitUntil: 'networkidle' });
    await assertPageHealth(mobilePage, 'mobile:/');

    const stickyBar = mobilePage.locator('.mobile-sticky-bar');
    await stickyBar.waitFor({ state: 'visible' });
    const stickyBox = await stickyBar.boundingBox();
    assert.ok(stickyBox && stickyBox.height >= 50, 'Mobile sticky bottom bar must be visible on /');

    // Hamburger menu open & close
    await mobilePage.getByRole('button', { name: 'Open menu' }).click();
    const mobileNavDialog = mobilePage.getByRole('dialog', { name: 'Mobile navigation' });
    await mobileNavDialog.waitFor({ state: 'visible' });
    await mobilePage.getByRole('button', { name: 'Close menu' }).click();
    await mobileNavDialog.waitFor({ state: 'hidden' });

    // Check zero horizontal overflow across key mobile pages
    for (const mRoute of ['/', '/collections/all', '/products/noor-khaddar-suit', '/cart']) {
      await mobilePage.goto(`${baseUrl}${mRoute}`, { waitUntil: 'networkidle' });
      const overflow = await mobilePage.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      assert.ok(
        overflow.scrollWidth <= overflow.innerWidth,
        `Horizontal overflow on mobile ${mRoute}: scrollWidth=${overflow.scrollWidth} > innerWidth=${overflow.innerWidth}`
      );
    }

    // Mobile CartDrawer -> Checkout completion
    await mobilePage.goto(`${baseUrl}/products/noor-khaddar-suit`, { waitUntil: 'networkidle' });
    await mobilePage.locator('[data-testid="add-to-cart-btn"]').click();
    const mobileDrawer = mobilePage.getByRole('dialog', { name: 'Shopping Bag' });
    await mobileDrawer.waitFor({ state: 'visible' });
    await mobileDrawer.getByRole('link', { name: 'Checkout' }).click();
    await mobilePage.waitForURL('**/checkout');

    const checkoutOverflow = await mobilePage.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    assert.ok(
      checkoutOverflow.scrollWidth <= checkoutOverflow.innerWidth,
      `Horizontal overflow on mobile /checkout: ${checkoutOverflow.scrollWidth} > ${checkoutOverflow.innerWidth}`
    );

    await mobilePage.fill('#checkout-name', 'Mobile Shopper');
    await mobilePage.fill('#checkout-phone', '9876543244');
    await mobilePage.getByRole('button', { name: /Continue to Delivery Address/i }).click();
    await mobilePage.fill('#ship-pincode', '400001');
    await mobilePage.waitForFunction(() => {
      const city = document.querySelector<HTMLInputElement>('#ship-city')?.value || '';
      return city.toLowerCase().includes('mumbai');
    });
    await mobilePage.fill('#ship-line1', '15 Bandra West');
    await mobilePage.getByRole('button', { name: /Continue to Shipping Method/i }).click();
    await mobilePage.getByRole('button', { name: /Continue to Payment/i }).click();
    await mobilePage.getByRole('button', { name: /Review & Place Order/i }).click();
    await mobilePage.getByRole('button', { name: /Pay .* via Razorpay/i }).click();
    const mobRzpModal = mobilePage.getByRole('dialog', { name: /Razorpay Payment Sheet/i });
    await mobRzpModal.waitFor({ state: 'visible' });
    await mobRzpModal.getByRole('button', { name: 'Simulate Payment Success' }).click();
    await mobilePage.waitForURL(/\/thank-you\?.*orderNumber=/);
    const mobToken = new URL(mobilePage.url()).searchParams.get('token') || '';
    assert.ok(mobToken.length >= 16, `Expected mobile receipt token on /thank-you URL, got ${mobilePage.url()}`);
    await mobilePage.getByText('ORDER CONFIRMED').waitFor({ state: 'visible' });
    logStep('Mobile (390x844) sticky bar, zero overflow, drawer menu, CartDrawer & checkout verified');
    await mobileCtx.close();

    // Final error invariants
    assert.deepEqual(pageErrors, [], `Uncaught pageerrors detected:\n${pageErrors.join('\n')}`);
    assert.deepEqual(serverErrors, [], `HTTP >=500 responses detected:\n${serverErrors.join('\n')}`);
    logStep('Zero uncaught pageerrors and zero HTTP >=500 responses across entire suite');

    console.log('\nALL PLAYWRIGHT E2E CHECKS PASSED SUCCESSFULLY.');
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
    await stopServerProcess(serverProc);
    await closeDb();
    removeDbFiles(tmpDbPath);
  }
}

run().catch((err) => {
  console.error('\nE2E FAILED:', err);
  process.exit(1);
});
