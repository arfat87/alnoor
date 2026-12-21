import Link from 'next/link';
import { buildWhatsAppLink } from '@/lib/adapters/whatsapp';
import {
  getCurrentWishlistProductIds,
  getHomepageData,
} from '@/components/storefront/catalog-server';
import { NewsletterSignup } from '@/components/storefront/NewsletterSignup';
import { OccasionMoodSwitcher } from '@/components/storefront/OccasionMoodSwitcher';
import { ProductCard } from '@/components/storefront/ProductCard';
import { ShopTheLookSpotlight } from '@/components/storefront/ShopTheLookSpotlight';

export const dynamic = 'force-dynamic';

const CATEGORY_TILES = [
  {
    title: 'Winter Khaddar',
    href: '/collections/winter-khaddar',
    bg: 'var(--swatch-khaddar)',
    imageUrl: '/images/noor-khaddar.webp',
    tag: 'Warm 3-Pc',
  },
  {
    title: 'Chiffon & Formals',
    href: '/collections/chiffon-formals',
    bg: 'var(--swatch-chiffon)',
    imageUrl: '/images/zoya-chiffon.webp',
    tag: 'Zari Edit',
  },
  {
    title: 'Cotton & Lawn',
    href: '/collections/cotton-lawn',
    bg: 'var(--swatch-cotton)',
    imageUrl: '/images/meher-cotton.webp',
    tag: 'Breathable',
  },
  {
    title: 'Kurti Sets',
    href: '/collections/kurti-sets',
    bg: 'var(--swatch-kurti)',
    imageUrl: '/images/kiran-kurti.webp',
    tag: 'Ready Wear',
  },
  {
    title: 'Shawls & Dupattas',
    href: '/collections/shawls-dupattas',
    bg: 'var(--swatch-shawl)',
    imageUrl: '/images/aayat-shawl.webp',
    tag: 'Jamawar & Organza',
  },
  {
    title: 'Men & Kids',
    href: '/collections/men',
    bg: 'var(--swatch-men-kids)',
    imageUrl: '/images/aarav-men.webp',
    tag: 'Festive Wear',
  },
];

export default async function HomePage() {
  const [homepageData, wishlistIdList] = await Promise.all([
    getHomepageData(),
    getCurrentWishlistProductIds(),
  ]);
  const {
    settings,
    blocks,
    allProducts,
    categoryCounts,
    shopTheLook,
    newArrivals,
    bestSellers,
    featuredReviews,
    blogPosts,
  } = homepageData;
  const wishlistIds = new Set(wishlistIdList);

  const whatsappNumber = settings.whatsapp_number || '919876543210';

  const hero = (blocks.hero ?? {}) as {
    eyebrow?: string;
    headline?: string;
    subcopy?: string;
    primaryCtaLabel?: string;
    primaryCtaHref?: string;
    secondaryCtaLabel?: string;
    imageUrl?: string;
    craftEyebrow?: string;
    craftCopy?: string;
    offerTitle?: string;
    offerSubtitle?: string;
    offerBadge?: string;
    featuredLabel?: string;
    featuredTitle?: string;
    featuredPrice?: string;
    featuredHref?: string;
  };

  const trustStrip = (blocks.trust_strip ?? {}) as { items?: string[] };
  const trustItems =
    Array.isArray(trustStrip.items) && trustStrip.items.length > 0
      ? trustStrip.items
      : [
          'Cash on Delivery up to ₹5,000',
          '5% off UPI, cards & net banking',
          '7-day easy size exchange',
          'Pan-India delivery from Kolkata',
        ];

  const brandStory = (blocks.brand_story ?? {}) as {
    eyebrow?: string;
    heading?: string;
    intro?: string;
    pillars?: Array<{ title: string; copy: string }>;
  };

  const qualityPromise = (blocks.quality_promise ?? {}) as {
    heading?: string;
    copy?: string;
  };

  const lookbook = (blocks.instagram_lookbook ?? {}) as {
    handle?: string;
    heading?: string;
    items?: Array<{ imageUrl: string; caption: string; href: string }>;
  };

  const lookbookItems =
    Array.isArray(lookbook.items) && lookbook.items.length > 0
      ? lookbook.items
      : [
          {
            imageUrl: '/images/noor-khaddar.webp',
            caption: 'Noor Khaddar in Maroon',
            href: '/products/noor-khaddar-suit',
          },
          {
            imageUrl: '/images/zoya-chiffon.webp',
            caption: 'Zoya Chiffon Zari Formal',
            href: '/products/zoya-chiffon-formal',
          },
          {
            imageUrl: '/images/meher-cotton.webp',
            caption: 'Meher Swiss Lawn',
            href: '/products/meher-cotton-lawn',
          },
          {
            imageUrl: '/images/aayat-shawl.webp',
            caption: 'Aayat Jamawar Winter Shawl',
            href: '/products/aayat-jamawar-shawl',
          },
        ];

  const waOrderHref = buildWhatsAppLink(
    whatsappNumber,
    'Assalamu Alaikum ALNOOR! I would like to order from your Winter & Wedding Collection.'
  );

  return (
    <>
      {/* 1. Editorial Hero with 4:5 Arched Frame, Offer Hook & Kolkata Atelier Craft Card */}
      <div className="hero-band jali-bg">
        <section className="hero-section">
          <div className="hero-copy">
            <p className="eyebrow">{hero.eyebrow || 'Winter & Wedding Collection'}</p>
            <h1 className="hero-title">
              {hero.headline || 'Light, grace and a little drama.'}
            </h1>
            <p className="hero-subtitle">
              {hero.subcopy ||
                'Pakistani-style suits in khaddar, chiffon and cotton. Designed in the Pakistani style, made in India, delivered across India.'}
            </p>
            <div className="hero-actions">
              <Link
                href={hero.primaryCtaHref || '/collections/winter'}
                className="btn btn-primary"
              >
                {hero.primaryCtaLabel || 'Shop Winter Collection'}
              </Link>
              <a
                href={waOrderHref}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-secondary"
              >
                {hero.secondaryCtaLabel || 'Order on WhatsApp'}
              </a>
            </div>

            <div className="hero-offer-strip" data-testid="hero-offer-strip">
              <div className="hero-offer-top">
                <span className="hero-offer-pill">
                  {hero.offerBadge || 'Extra 5% Off UPI'}
                </span>
                <span className="hero-offer-title">
                  {hero.offerTitle || 'Winter & Wedding Edit Live'}
                </span>
              </div>
              <p className="hero-offer-text">
                {hero.offerSubtitle ||
                  'Free Zari Potli on ₹3,999+ · 24-hr Kolkata dispatch · 7-day exchange'}
              </p>
            </div>
          </div>

          <div className="hero-media-col">
            <div className="hero-media-stack">
              <div className="hero-arch-stage">
                <div className="hero-arch-outline" aria-hidden="true" />
                <div className="hero-arch">
                  <img
                    src={hero.imageUrl || '/images/hero-winter.webp'}
                    alt="ALNOOR Winter & Wedding Pakistani-style suit made in India"
                    loading="eager"
                    fetchPriority="high"
                    decoding="async"
                  />
                  <Link
                    href={hero.featuredHref || '/products/noor-khaddar-suit'}
                    className="hero-arch-caption"
                    data-testid="hero-featured-caption"
                  >
                    <div className="hero-arch-caption-copy">
                      <span className="hero-arch-caption-label">
                        {hero.featuredLabel || 'Featured Look · Ready to Ship'}
                      </span>
                      <strong className="hero-arch-caption-title">
                        {hero.featuredTitle || 'Noor Maroon Khaddar 3-Pc'}
                      </strong>
                    </div>
                    <span className="hero-arch-caption-price">
                      {hero.featuredPrice || '₹2,499'} →
                    </span>
                  </Link>
                </div>
              </div>

              <div className="hero-craft-badge" data-testid="hero-craft-badge">
                <div className="hero-craft-badge-eyebrow">
                  <span className="hero-craft-diamond" aria-hidden="true">
                    ✦
                  </span>
                  {hero.craftEyebrow || 'Kolkata Atelier'}
                </div>
                <p className="hero-craft-badge-copy">
                  {hero.craftCopy ||
                    'Fine resham & antique tilla embroidery on breathable Indian fabrics'}
                </p>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* 2. Trust Strip */}
      <div className="trust-strip">
        <div className="trust-strip-inner">
          {trustItems.map((item) => (
            <span key={item} className="trust-strip-item">
              <span className="trust-strip-gem" aria-hidden="true">
                ✦
              </span>
              {item}
            </span>
          ))}
        </div>
      </div>

      {/* 3. Shop by Category (6 Arched Photo Category Cards) */}
      <section className="section-block" data-testid="category-section">
        <div className="section-header">
          <div>
            <p className="eyebrow">Explore Fabrics &amp; Cuts</p>
            <h2 className="section-title" style={{ marginTop: 6 }}>
              Shop by category
            </h2>
          </div>
          <Link href="/collections/all" className="section-link">
            Explore all collections →
          </Link>
        </div>
        <div className="category-grid">
          {CATEGORY_TILES.map((tile) => {
            const count = categoryCounts?.[tile.title] ?? 0;
            const countLabel =
              count > 0 ? `${count} ${count === 1 ? 'style' : 'styles'}` : 'View edit';
            return (
              <Link
                key={tile.title}
                href={tile.href}
                className="category-tile category-arch-card"
              >
                <div
                  className="category-arch-media"
                  style={{ backgroundColor: tile.bg }}
                >
                  <img
                    src={tile.imageUrl}
                    alt={`${tile.title} — Pakistani-style suits made in India`}
                    loading="eager"
                  />
                  <span className="category-arch-tag">{tile.tag}</span>
                </div>
                <div className="category-arch-meta">
                  <span className="category-tile-title">{tile.title}</span>
                  <span className="category-tile-cta">
                    {countLabel} · Shop →
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* 4. Interactive Occasion Mood Switcher ("What are you dressing for?") */}
      <div className="section-spacer">
        <OccasionMoodSwitcher
          products={allProducts}
          wishlistIds={wishlistIdList}
        />
      </div>

      {/* 5. New Arrivals */}
      <section className="section-block">
        <div className="section-header">
          <h2 className="section-title">New arrivals</h2>
          <Link href="/collections/new-arrivals" className="section-link">
            View all →
          </Link>
        </div>
        <div className="product-grid">
          {newArrivals.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              isWishlisted={wishlistIds.has(product.id)}
            />
          ))}
        </div>
      </section>

      {/* 6. Deep Maroon "Shop the Look" Interactive Hotspot Spotlight + Bundle Builder */}
      <ShopTheLookSpotlight shopTheLook={shopTheLook} />

      {/* 7. Best Sellers */}
      <section className="section-block">
        <div className="section-header">
          <h2 className="section-title">Most loved best sellers</h2>
          <Link href="/collections/all?sort=featured" className="section-link">
            Shop best sellers →
          </Link>
        </div>
        <div className="product-grid">
          {bestSellers.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              isWishlisted={wishlistIds.has(product.id)}
            />
          ))}
        </div>
      </section>

      {/* 8. Maroon Brand Story ("Al Noor means the light") */}
      <section className="brand-story-section jali-bg-maroon">
        <div className="brand-story-inner">
          <div className="brand-story-lead">
            <p className="brand-story-eyebrow">{brandStory.eyebrow || 'The name'}</p>
            <h2 className="brand-story-title">
              {brandStory.heading || 'Al Noor means “the light”.'}
            </h2>
            <p className="brand-story-desc">
              {brandStory.intro ||
                'We bring the elegance of Pakistani-style suits to your wardrobe: soft fabrics, fine embroidery and cuts that flatter.'}
            </p>
            <div style={{ marginTop: 28 }}>
              <Link href="/about" className="btn btn-gold">
                Read Our Origin Story
              </Link>
            </div>
            <div className="brand-story-meta">
              <span>100% Made in India</span>
              <span>Kolkata · Digha · Egra</span>
              <span>GST-Compliant Billing</span>
            </div>
          </div>

          <div className="brand-story-pillars">
            {(brandStory.pillars ?? [
              {
                title: 'Honest about origin',
                copy: 'Designed in the Pakistani style, made in India. We say so clearly on every product page.',
              },
              {
                title: 'Fabric first',
                copy: 'Every yard of khaddar, chiffon and Swiss lawn is inspected before dispatch from Kolkata.',
              },
              {
                title: 'Easy ordering',
                copy: 'Order on the website or on WhatsApp. Pay by UPI, card, net banking or Cash on Delivery.',
              },
            ]).map((pillar) => (
              <div key={pillar.title} className="brand-pillar">
                <div className="brand-pillar-title">{pillar.title}</div>
                <div className="brand-pillar-body">{pillar.copy}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 9. Quality Promise Banner & Stitched vs Unstitched Editorial Split in Warm Sand Band */}
      <div className="tonal-sand-band">
        <section className="section-block tonal-band-inner">
          <div
            className="surface-card"
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 24,
              padding: '36px 32px',
            }}
          >
            <div style={{ flex: '1 1 480px', minWidth: 0 }}>
              <p className="eyebrow">Quality Promise</p>
              <h2 className="section-title" style={{ marginTop: 8 }}>
                {qualityPromise.heading || 'Crafted in Kolkata, Digha & Egra'}
              </h2>
              <p style={{ marginTop: 12, color: 'var(--color-muted)', fontSize: 16 }}>
                {qualityPromise.copy ||
                  'Our ateliers combine long Pakistani-style silhouettes, delicate resham embroidery and breathable Indian cottons, chiffons and winter khaddar—finished with GST-compliant billing and verified quality checks.'}
              </p>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              <Link href="/fabric-care" className="btn btn-secondary">
                Fabric Care Guide
              </Link>
              <Link href="/size-guide" className="btn btn-secondary">
                Size &amp; Yardage Guide
              </Link>
            </div>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
              gap: 24,
              marginTop: 28,
            }}
          >
            <Link
              href="/collections/unstitched"
              className="surface-card"
              style={{
                backgroundColor: 'var(--swatch-cotton)',
                display: 'grid',
                gap: 10,
                padding: 32,
              }}
            >
              <span className="eyebrow">Custom Tailored Fit</span>
              <h3
                className="font-display"
                style={{ fontSize: 34, fontWeight: 600, color: 'var(--color-maroon)' }}
              >
                Unstitched 3-Piece Suits
              </h3>
              <p style={{ color: 'var(--color-muted)', fontSize: 15 }}>
                Generous 2.5m shirt, trouser &amp; 2.4m dupatta yardage in winter khaddar and Swiss lawn.
              </p>
              <span style={{ fontWeight: 600, color: 'var(--color-maroon)', marginTop: 6 }}>
                Browse Unstitched →
              </span>
            </Link>

            <Link
              href="/collections/all?stitchType=Stitched"
              className="surface-card"
              style={{
                backgroundColor: 'var(--swatch-chiffon)',
                display: 'grid',
                gap: 10,
                padding: 32,
              }}
            >
              <span className="eyebrow">Ready To Wear</span>
              <h3
                className="font-display"
                style={{ fontSize: 34, fontWeight: 600, color: 'var(--color-maroon)' }}
              >
                Stitched Suits &amp; Kurtis
              </h3>
              <p style={{ color: 'var(--color-muted)', fontSize: 15 }}>
                Precision-tailored S to XXL silhouettes with 7-day easy first size exchange across India.
              </p>
              <span style={{ fontWeight: 600, color: 'var(--color-maroon)', marginTop: 6 }}>
                Browse Stitched →
              </span>
            </Link>
          </div>
        </section>
      </div>

      {/* 10. Loved by Our Customers (Verified Reviews — existing DB-driven section untouched) */}
      <section className="section-block">
        <div className="section-header">
          <h2 className="section-title">Loved by our customers</h2>
          <Link href="/collections/all" className="section-link">
            Shop verified favourites →
          </Link>
        </div>
        <div className="reviews-grid">
          {featuredReviews.map((review) => (
            <article key={review.id} className="review-card">
              <div style={{ display: 'grid', gap: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span className="review-stars" aria-label={`${review.rating} out of 5 stars`}>
                    {'★'.repeat(review.rating)}
                    {'☆'.repeat(5 - review.rating)}
                  </span>
                  {review.is_verified_purchase === 1 && (
                    <span className="badge badge-success">Verified</span>
                  )}
                </div>
                <p className="review-quote">“{review.body}”</p>
              </div>
              <div className="review-author">
                <strong>{review.reviewer_name}</strong>, {review.reviewer_city} ·{' '}
                <Link
                  href={`/products/${review.product_slug}`}
                  style={{ textDecoration: 'underline' }}
                >
                  {review.product_title}
                </Link>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* 11. Styled by Our Community (Instagram / Lookbook Grid) */}
      <section className="section-block">
        <div className="section-header">
          <div>
            <p className="eyebrow">{lookbook.handle || '@alnoorindia'}</p>
            <h2 className="section-title" style={{ marginTop: 6 }}>
              {lookbook.heading || 'Styled by our community'}
            </h2>
          </div>
          <Link href="/blog" className="section-link">
            Explore Lookbook →
          </Link>
        </div>

        <div className="lookbook-grid">
          {lookbookItems.map((item) => (
            <Link key={item.href + item.caption} href={item.href} className="lookbook-card">
              <div className="lookbook-media">
                <img src={item.imageUrl} alt={item.caption} loading="lazy" />
              </div>
              <div className="lookbook-caption">
                <span className="eyebrow" style={{ fontSize: 11 }}>
                  Shop the look
                </span>
                <strong
                  className="font-display"
                  style={{ fontSize: 22, color: 'var(--color-maroon)' }}
                >
                  {item.caption}
                </strong>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* 12. Lookbook & Styling Journal (Blog Posts) */}
      {blogPosts.length > 0 && (
        <section className="section-block">
          <div className="section-header">
            <h2 className="section-title">From the ALNOOR journal</h2>
            <Link href="/blog" className="section-link">
              All stories →
            </Link>
          </div>
          <div className="reviews-grid">
            {blogPosts.map((post) => (
              <Link
                key={post.id}
                href={`/blog/${post.slug}`}
                className="lookbook-card"
              >
                <div className="lookbook-media" style={{ aspectRatio: '4 / 3' }}>
                  <img
                    src={post.cover_url}
                    alt={post.title}
                    loading="lazy"
                    style={{ objectPosition: 'center 20%' }}
                  />
                </div>
                <div className="lookbook-caption" style={{ padding: 20 }}>
                  <span className="eyebrow" style={{ fontSize: 11 }}>
                    {post.tag}
                  </span>
                  <h3
                    className="font-display"
                    style={{ fontSize: 24, fontWeight: 600, color: 'var(--color-maroon)', lineHeight: 1.15 }}
                  >
                    {post.title}
                  </h3>
                  <p style={{ fontSize: 14, color: 'var(--color-muted)' }}>{post.excerpt}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* 13. VIP WhatsApp & Email Signup */}
      <NewsletterSignup source="homepage" />
    </>
  );
}
