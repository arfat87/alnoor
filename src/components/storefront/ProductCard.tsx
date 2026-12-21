'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { ProductWithDetails } from '@/types/domain';
import { emitWishlistUpdated } from './storefront-events';

export interface ProductCardProps {
  product: ProductWithDetails;
  isWishlisted?: boolean;
}

function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export function ProductCard({ product, isWishlisted = false }: ProductCardProps) {
  const [wishlisted, setWishlisted] = useState(isWishlisted);
  const [toggling, setToggling] = useState(false);

  useEffect(() => {
    setWishlisted(isWishlisted);
  }, [isWishlisted]);

  const primaryImage =
    product.images.find((img) => img.is_primary === 1) ?? product.images[0];
  const imageUrl = primaryImage?.url || '/images/noor-khaddar.webp';
  const imageAlt = primaryImage?.alt_text || product.title;

  async function handleToggleWishlist(e: React.MouseEvent<HTMLButtonElement>) {
    e.preventDefault();
    e.stopPropagation();
    if (toggling) return;
    setToggling(true);
    try {
      const res = await fetch('/api/wishlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId: product.id }),
      });
      if (res.ok) {
        const data = (await res.json()) as { wishlisted: boolean };
        setWishlisted(Boolean(data.wishlisted));
        emitWishlistUpdated();
      }
    } catch {
      // ignore network failures
    } finally {
      setToggling(false);
    }
  }

  return (
    <article className="product-card" data-testid={`product-card-${product.slug}`}>
      <div
        className="product-card-media"
        style={{ backgroundColor: product.swatch_hex || 'var(--swatch-khaddar)' }}
      >
        <div className="product-card-badges">
          {!product.inStock ? (
            <span className="badge badge-neutral">Sold Out</span>
          ) : (
            <>
              {product.is_new_arrival === 1 && (
                <span className="badge badge-maroon">New</span>
              )}
              {product.discountPct > 0 && (
                <span className="badge badge-gold">Save {product.discountPct}%</span>
              )}
            </>
          )}
        </div>

        <button
          type="button"
          className={`product-wishlist-btn ${wishlisted ? 'active' : ''}`}
          aria-label={wishlisted ? `Remove ${product.title} from wishlist` : `Save ${product.title} to wishlist`}
          aria-pressed={wishlisted}
          onClick={handleToggleWishlist}
          disabled={toggling}
        >
          <svg
            width="17"
            height="17"
            viewBox="0 0 24 24"
            fill={wishlisted ? 'currentColor' : 'none'}
            stroke="currentColor"
            strokeWidth="1.7"
          >
            <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
          </svg>
        </button>

        <Link href={`/products/${product.slug}`} style={{ display: 'block', height: '100%' }}>
          <img src={imageUrl} alt={imageAlt} loading="lazy" decoding="async" />
        </Link>
      </div>

      <Link href={`/products/${product.slug}`} className="product-card-meta">
        <div className="product-card-kicker">
          {product.fabric} · {product.stitch_type}
        </div>
        <h3 className="product-card-title">{product.title}</h3>
        <div className="product-card-price-row">
          <span>{formatInr(product.minPrice)}</span>
          {product.minMrp > product.minPrice && (
            <>
              <span className="price-mrp">{formatInr(product.minMrp)}</span>
              <span className="price-discount">{product.discountPct}% off</span>
            </>
          )}
        </div>
      </Link>
    </article>
  );
}
