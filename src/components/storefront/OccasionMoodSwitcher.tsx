'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import type { ProductCategory, ProductWithDetails } from '@/types/domain';
import { ProductCard } from '@/components/storefront/ProductCard';

export interface OccasionMoodSwitcherProps {
  products: ProductWithDetails[];
  wishlistIds: number[];
}

interface OccasionTab {
  id: 'nikah-walima' | 'winter-dinners' | 'everyday-grace';
  label: string;
  eyebrow: string;
  stylistNote: string;
  categories: ProductCategory[];
  ctaLabel: string;
  ctaHref: string;
}

const OCCASION_TABS: OccasionTab[] = [
  {
    id: 'nikah-walima',
    label: 'Nikah & Walima',
    eyebrow: 'Wedding & Festive Edit',
    stylistNote:
      'Luminous zari chiffons, scalloped organza dupattas, and tailored cotton-silk silhouettes crafted for sunlit nikahs and candlelit walima receptions.',
    categories: ['Chiffon & Formals', 'Shawls & Dupattas', 'Men'],
    ctaLabel: 'Explore Formal Edit →',
    ctaHref: '/collections/chiffon-formals',
  },
  {
    id: 'winter-dinners',
    label: 'Winter Dinners',
    eyebrow: 'Heirloom Warmth',
    stylistNote:
      'Dense brushed winter khaddar 3-piece suits layered with Ludhiana-woven jamawar shawls—warmth without bulk for evening dawats.',
    categories: ['Winter Khaddar', 'Shawls & Dupattas'],
    ctaLabel: 'Explore Winter Edit →',
    ctaHref: '/collections/winter',
  },
  {
    id: 'everyday-grace',
    label: 'Everyday Grace',
    eyebrow: 'Daytime Ease',
    stylistNote:
      'Breathable Swiss lawn, Lucknowi-inspired chikankari cottons, and crisp stitched kurtis tailored for effortless poise from morning to dusk.',
    categories: ['Cotton & Lawn', 'Kurti Sets'],
    ctaLabel: 'Explore Everyday Edit →',
    ctaHref: '/collections/cotton-lawn',
  },
];

export function OccasionMoodSwitcher({
  products,
  wishlistIds,
}: OccasionMoodSwitcherProps) {
  const [activeId, setActiveId] = useState<OccasionTab['id']>('nikah-walima');

  const wishlistSet = useMemo(() => new Set(wishlistIds), [wishlistIds]);

  const activeTab = useMemo(
    () => OCCASION_TABS.find((t) => t.id === activeId) ?? OCCASION_TABS[0],
    [activeId]
  );

  const visibleProducts = useMemo(() => {
    const matched = products.filter((p) =>
      activeTab.categories.includes(p.category)
    );
    if (matched.length === 0) {
      return products.slice(0, 4);
    }
    return matched.slice(0, 4);
  }, [products, activeTab]);

  if (products.length === 0) {
    return null;
  }

  return (
    <section
      className="tonal-sand-band jali-bg"
      aria-labelledby="occasion-mood-heading"
      data-testid="occasion-mood-switcher"
    >
      <div className="section-block tonal-band-inner">
        <div className="occasion-header">
          <div className="occasion-heading-group">
            <p className="eyebrow">Curated by Occasion</p>
            <h2 id="occasion-mood-heading" className="section-title">
              What are you dressing for?
            </h2>
          </div>

          <div
            className="occasion-tabs"
            role="tablist"
            aria-label="Occasion styling moods"
          >
            {OCCASION_TABS.map((tab) => {
              const isActive = tab.id === activeTab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  id={`occasion-tab-${tab.id}`}
                  aria-selected={isActive}
                  aria-controls={`occasion-panel-${tab.id}`}
                  className={`occasion-tab-btn ${isActive ? 'active' : ''}`}
                  data-testid={`occasion-tab-${tab.id}`}
                  onClick={() => setActiveId(tab.id)}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        <div
          id={`occasion-panel-${activeTab.id}`}
          role="tabpanel"
          aria-labelledby={`occasion-tab-${activeTab.id}`}
        >
          <div className="occasion-stylist-bar">
            <div className="occasion-stylist-copy">
              <span className="occasion-stylist-label">{activeTab.eyebrow}</span>
              <p className="occasion-stylist-note">{activeTab.stylistNote}</p>
            </div>
            <Link href={activeTab.ctaHref} className="section-link occasion-cta-link">
              {activeTab.ctaLabel}
            </Link>
          </div>

          <div className="product-grid occasion-product-grid">
            {visibleProducts.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                isWishlisted={wishlistSet.has(product.id)}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
