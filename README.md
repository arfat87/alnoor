<div align="center">

# A L N O O R

### *Light, grace and a little drama.*

**Custom Luxury Ethnic-Wear E-Commerce Platform & 15-Module Atelier Back-Office**
*Designed in the Pakistani style · Made in India · Built for Pan-India D2C Commerce*

[![Live Storefront](https://img.shields.io/badge/Live_Storefront-alnoorfebric.in-5B1A2B?style=for-the-badge&logo=vercel&logoColor=FAF4EA)](https://alnoorfebric.in)
[![Vercel Mirror](https://img.shields.io/badge/Vercel_Preview-alnoor--flax.vercel.app-000000?style=for-the-badge&logo=vercel&logoColor=white)](https://alnoor-flax.vercel.app)
[![Next.js 15](https://img.shields.io/badge/Next.js-15_App_Router-111111?style=for-the-badge&logo=nextdotjs&logoColor=white)](https://nextjs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Supabase](https://img.shields.io/badge/Supabase-Postgres_+_RLS_+_Vault-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white)](https://supabase.com)
[![PWA Ready](https://img.shields.io/badge/PWA-Installable-C69B4B?style=for-the-badge&logo=pwa&logoColor=white)](#progressive-web-app-pwa)

<br />

<img src="docs/screenshots/storefront-hero.webp" alt="ALNOOR Storefront Hero — Winter & Wedding Collection" width="100%" />

</div>

---

## Overview

**ALNOOR** is a production-grade, bespoke Indian D2C e-commerce platform engineered specifically for ethnic-wear boutiques selling Pakistani-style khaddar, chiffon, organza, Swiss lawn, kurti sets, and woven jamawar shawls across India.

Unlike generic template stores, ALNOOR combines an editorial **Mughal-arch & Jali luxury storefront** with a complete **15-module operational ERP / Admin back-office** supporting Indian GST invoicing (`CGST/SGST` vs `IGST`), Cash on Delivery (COD) verification workflows, Shiprocket AWB dispatch, Razorpay payments, WhatsApp commerce, and DPDP Act privacy compliance — running on a dual-engine **Supabase PostgreSQL (Mumbai `ap-south-1`) / SQLite** database layer.

---

## Visual Tour

### Interactive Shop the Look & Ensemble Bundle

Shoppers inspect numbered gold hotspots over an arched editorial portrait and add curated ensembles to their bag in a single click — fully managed from the Admin CMS visual piece editor.

<p align="center">
  <img src="docs/screenshots/storefront-shop-the-look.webp" alt="ALNOOR Deep Maroon Shop the Look Hotspot Spotlight & Bundle" width="100%" />
</p>

### Storefront Product Detail Page & Mobile-First PWA

<table>
  <tr>
    <td width="72%" valign="top">
      <img src="docs/screenshots/storefront-pdp.webp" alt="ALNOOR Product Detail Page with Live Pincode ETA and GST Breakdown" width="100%" />
      <p align="center"><sub><b>Product Detail Page</b> — Variant sizing, live 6-digit Indian pincode serviceability & COD check, GST/HSN disclosure, and WhatsApp order assist</sub></p>
    </td>
    <td width="28%" valign="top">
      <img src="docs/screenshots/storefront-mobile.webp" alt="ALNOOR Mobile Storefront & Sticky Navigation Bar" width="100%" />
      <p align="center"><sub><b>Mobile Storefront & PWA</b> — 2-column grids, sticky thumb bar, and one-tap app install</sub></p>
    </td>
  </tr>
</table>

### 15-Module Atelier Admin Back-Office

Role-based back-office (`Owner`, `Manager`, `Packing staff`, `Support`, `Marketing`) with zero-waterfall navigation, parallelized analytics queries, direct image uploads to Supabase Storage CDN, and encrypted credential management.

<p align="center">
  <img src="docs/screenshots/admin-dashboard.webp" alt="ALNOOR Atelier Admin Dashboard" width="100%" />
</p>

### Curated Editorial Catalogue

<table>
  <tr>
    <td align="center" width="25%">
      <img src="public/images/noor-khaddar.webp" alt="Noor Maroon Khaddar 3-Piece Suit" width="100%" />
      <br /><sub><b>Winter Khaddar</b><br />Noor Maroon 3-Pc</sub>
    </td>
    <td align="center" width="25%">
      <img src="public/images/zoya-chiffon.webp" alt="Zoya Rosewood Chiffon Formal Suit" width="100%" />
      <br /><sub><b>Chiffon & Formals</b><br />Zoya Rosewood Zari</sub>
    </td>
    <td align="center" width="25%">
      <img src="public/images/meher-cotton.webp" alt="Meher Sage Cream Swiss Lawn Suit" width="100%" />
      <br /><sub><b>Cotton & Lawn</b><br />Meher Swiss Lawn</sub>
    </td>
    <td align="center" width="25%">
      <img src="public/images/aayat-shawl.webp" alt="Aayat Wine Gold Jamawar Winter Shawl" width="100%" />
      <br /><sub><b>Shawls & Dupattas</b><br />Aayat Jamawar Shawl</sub>
    </td>
  </tr>
</table>

---

## Core Capabilities

### Storefront Experience (27+ Routes)
- **Editorial Luxury Design System** — Custom Vanilla CSS token palette (`#5B1A2B` Royal Maroon, `#FAF4EA` Warm Ivory, `#C69B4B` Antique Gold), subtle Mughal Jali lattice bands, Playfair Display ExtraBold hero typography, and Cormorant Garamond editorial headings.
- **Discovery & Merchandising** — Arched photo category tiles, **Occasion Mood Switcher** (*Nikah & Walima*, *Winter Dinners*, *Everyday Grace*), interactive **Shop the Look & Bundle** hotspot section, faceted collection filters, and live search.
- **India-First Checkout** — Automatic `5%` prepaid UPI/Card discount, Cash on Delivery (configurable cap & verification queue), live 6-digit Indian pincode serviceability/ETA checker, coupon validation, and automatic **CGST + SGST vs IGST** calculation by dispatch state (`West Bengal`).
- **WhatsApp Commerce & Self-Service** — One-tap WhatsApp order concierge on Hero, PDP, Footer, and Mobile bar; OTP-verified customer account, order tracking, printable GST invoices, and 7-day return/size-exchange requests.
- **Progressive Web App (PWA)** — Web App Manifest (`/manifest.webmanifest`), Service Worker (`/sw.js`), app icons (`192×192`, `512×512`), and native `beforeinstallprompt` install button (`#install-btn`).

### 15-Module Admin Back-Office (`/admin`)
| # | Module | Highlights |
| :-: | :--- | :--- |
| 1 | **Atelier Dashboard** | Parallelized KPI queries: Today's sales, Prepaid vs COD split, Pending COD queue, RTO %, low-stock alerts |
| 2 | **Orders & COD Queue** | Full Indian order lifecycle (`Placed (COD Unconfirmed)` → `Confirmed` → `Packed` → `Shipped` → `Delivered` / `RTO`), printable GST tax invoices & packing slips |
| 3 | **Abandoned Carts** | Captured checkouts with one-click WhatsApp recovery links |
| 4 | **Returns & QC** | Return/size-exchange approvals, QC verification, and refund tracking |
| 5 | **Products & Variants** | Multi-size SKU/stock/MRP/HSN/GST editor, CSV import, and **direct computer image upload** |
| 6 | **Collections** | Rule-based & curated collection builder with banner image uploads |
| 7 | **Inventory Control** | Low-stock threshold monitoring and inline SKU stock adjustments |
| 8 | **Customers CRM** | Order history, saved addresses, VIP / COD-risk tagging, and CSV export |
| 9 | **Discounts & Coupons** | Percentage, flat INR, and free-shipping coupons with min-order and usage caps |
| 10 | **Reviews & Inquiries** | Verified-buyer review moderation, admin replies, and customer contact inbox |
| 11 | **Content, Shop the Look & Blog** | Visual **Shop the Look** hotspot/piece editor, Hero & Announcement editors, and Lookbook Journal CMS |
| 12 | **Marketing & Feeds** | Dynamic **Meta Catalogue CSV** (`/api/feeds/catalogue.csv`) and **Google Merchant XML** (`/api/feeds/catalogue.xml`) feeds |
| 13 | **GST & Sales Reports** | HSN-wise GST summary (`CGST`, `SGST`, `IGST`) and revenue exports |
| 14 | **Shipping & Pincodes** | Zone-based pincode rules, COD eligibility, ETA windows, and **Shiprocket API Token / Pickup Location** integration |
| 15 | **Settings & Staff RBAC** | Editable Footer branding & tagline, Grievance Officer compliance, **Supabase Vault** encrypted API keys, 5-role RBAC, and **Forgot Password** OTP reset |

---

## Architecture, Security & Performance

- **Dual-Engine Database Layer (`src/db/index.ts`)**: Runs natively on **Supabase PostgreSQL (Mumbai `ap-south-1`)** via `postgres.js` when `DATABASE_URL` is configured, and falls back to local **SQLite (`better-sqlite3`)** for zero-config offline development and automated test suites.
- **30-Table Normalized Schema + Row-Level Security (RLS)**: Strict default-deny RLS policies across all 21 private PII/auth/order/payment/config tables and read-only public access on 9 catalog/CMS tables.
- **Encrypted Secrets & Auth**: Sensitive keys (Razorpay secret/webhook, Shiprocket API token/password, MSG91, Resend, WhatsApp Cloud token) are stored in **Supabase Vault** (AES-256-GCM locally) and masked on every read. Passwords use `bcryptjs`; sessions & OTPs use HMAC-SHA256 with `httpOnly`, `SameSite=Lax`, `Secure` cookies and rate limiting.
- **Indian Legal & Privacy Compliance**: Statutory Grievance Officer disclosures (Consumer Protection E-Commerce Rules 2020), clear origin transparency (*Designed in the Pakistani style · Made in India*), and DPDP Act consent logging, data export, and account deletion endpoints.
- **Production Speed Optimizations**:
  - **96% Lighter Media**: All 15 editorial storefront images optimized from `26.2 MB` PNG → **`1.02 MB` WebP** with 1-year `immutable` CDN cache headers (`Cache-Control: public, max-age=31536000, immutable`).
  - **Zero-Waterfall Admin Navigation**: Session state cached cleanly across `/admin/*` transitions; all dashboard, order, content, product, and settings DB queries parallelized via `Promise.all`.
  - **Co-Located India Infrastructure**: Vercel Serverless Functions (`bom1` Mumbai) paired with Supabase PostgreSQL (`ap-south-1` Mumbai) and React `cache()` request deduplication.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Framework** | Next.js 15 (App Router, React 19, TypeScript 5.7) |
| **Styling** | Vanilla CSS with custom design tokens & self-hosted variable `.woff2` fonts |
| **Database** | Supabase PostgreSQL 17 (Transaction Pooler) + SQLite (`better-sqlite3`) local fallback |
| **Media Storage** | Supabase Storage CDN (`alnoor-media` bucket) + local fallback (`/api/uploads/*`) |
| **Payments & Logistics** | Razorpay (UPI / Cards / NetBanking + HMAC Webhooks), Shiprocket (API Token or API User), MSG91 OTP, Resend Email, WhatsApp Cloud API |
| **Hosting** | Vercel (`bom1` Mumbai) |
| **Verification** | Custom 16-section API/Security Verification Suite + Playwright Desktop & Mobile E2E |

---

## Project Structure

```text
alnoor/
├── docs/
│   └── screenshots/              # Live storefront & admin README screenshots
├── public/
│   ├── fonts/                    # Self-hosted Cormorant Garamond, Playfair Display & Inter woff2
│   ├── icons/                    # PWA icons (192x192, 512x512)
│   ├── images/                   # Optimized WebP editorial campaign imagery
│   └── sw.js                     # Progressive Web App Service Worker
├── scripts/
│   ├── verify.ts                 # 16-section backend, GST, RBAC & security test suite
│   └── e2e-browser.ts            # Playwright Desktop (1280x800) + Mobile (390x844) E2E tests
└── src/
    ├── app/
    │   ├── (storefront)/         # 27+ customer-facing pages (Home, Collections, PDP, Cart, Checkout, Account...)
    │   ├── admin/                # 15-module Atelier back-office + Login & Forgot Password
    │   ├── api/                  # Storefront, Admin, Webhook, Upload, Health & Feed API routes
    │   └── manifest.ts           # Dynamic PWA Web App Manifest
    ├── components/
    │   ├── admin/                # AdminShell, AdminContext, ImageUploader, ShopTheLookEditor, GST Invoice
    │   └── storefront/           # Header, Footer, CartDrawer, MoodSwitcher, ShopTheLookSpotlight, PWA Install
    ├── db/
    │   ├── index.ts              # Dual-engine Postgres / SQLite adapter + Vault/AES encryption
    │   ├── schema.sql            # 30-table SQLite schema
    │   ├── schema.postgres.sql   # 30-table Supabase PostgreSQL schema
    │   └── seed.ts               # Idempotent catalog, collections, CMS, coupons & pincodes seed
    ├── lib/
    │   ├── adapters/             # Razorpay, Shiprocket, MSG91 OTP, WhatsApp adapters
    │   ├── auth.ts               # HMAC sessions, bcryptjs, OTP hashing, strict production guard
    │   ├── gst.ts                # Indian CGST/SGST vs IGST & HSN tax calculator
    │   ├── rbac.ts               # 5-role permission matrix & middleware guards
    │   └── validators.ts         # Zod schemas & store setting allowlists
    └── styles/                   # tokens.css, fonts.css, storefront.css, admin.css
```

---

## Local Development

### 1. Clone & Install

```bash
git clone https://github.com/arfat87/alnoor.git
cd alnoor
npm install
```

### 2. Configure Environment (`.env.local`)

Create a `.env.local` file in the project root. Leaving `DATABASE_URL` commented out runs immediately against a local SQLite database at `data/alnoor.db`:

```env
NEXT_PUBLIC_SITE_URL=http://localhost:3000
SESSION_SECRET=replace-with-64-char-random-hex
SETTINGS_ENCRYPTION_KEY=replace-with-64-char-random-hex

# Optional — Uncomment to connect to Supabase PostgreSQL + Storage CDN + Vault
# NEXT_PUBLIC_SUPABASE_URL=https://<your-project-ref>.supabase.co
# NEXT_PUBLIC_SUPABASE_ANON_KEY=<your-publishable-key>
# SUPABASE_SERVICE_ROLE_KEY=<your-service-role-key>
# DATABASE_URL=postgresql://postgres.<ref>:<password>@aws-1-ap-south-1.pooler.supabase.com:6543/postgres

# Optional — Enable sandbox OTP & Razorpay checkout during staging/demo
ALLOW_SANDBOX_MODE=true
```

### 3. Seed Database & Run

```bash
npm run db:seed
npm run dev
```

Open **http://localhost:3000** for the storefront and **http://localhost:3000/admin/login** for the Admin Panel.

---

## Available Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Next.js development server on port `3000` |
| `npm run build` | Create optimized production build |
| `npm run start` | Start production server |
| `npm run typecheck` | Run strict TypeScript check (`tsc --noEmit`) |
| `npm run db:seed` | Seed catalog, collections, CMS blocks, coupons, and pincodes (idempotent) |
| `npm run test:verify` | Run full 16-section API, pricing, GST, RBAC & security verification suite |
| `npm run test:e2e` | Run Playwright Desktop + Mobile end-to-end verification |

---

## Production Deployment (Vercel + Supabase)

1. Provision a **Supabase PostgreSQL** project in **Mumbai (`ap-south-1`)** and apply `src/db/schema.postgres.sql` + RLS + Storage bucket (`alnoor-media`) + Vault functions.
2. Import this repository into **Vercel** with Serverless Function Region set to **`bom1` (Mumbai)** and Node.js **`22.x`**.
3. Configure `DATABASE_URL` (Transaction Pooler port `6543`), `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SESSION_SECRET`, `SETTINGS_ENCRYPTION_KEY`, and `NEXT_PUBLIC_SITE_URL` in Vercel Environment Variables.
4. Add live **Razorpay**, **Shiprocket API Token**, **Resend**, and **OTP** credentials directly inside **Admin → Settings → Live API Credentials**, then disable `ALLOW_SANDBOX_MODE` before accepting live customer payments.

---

<div align="center">
  <sub>Built for <b>ALNOOR India</b> · Designed in the Pakistani style · Made in India · Dispatched from Kolkata, West Bengal</sub>
</div>
