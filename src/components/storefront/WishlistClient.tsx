'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import type { ProductWithDetails } from '@/types/domain';
import {
  ALNOOR_WISHLIST_EVENT,
  emitCartUpdated,
  emitWishlistUpdated,
} from './storefront-events';

export interface WishlistClientProps {
  initialItems: ProductWithDetails[];
}

function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export function WishlistClient({ initialItems }: WishlistClientProps) {
  const [items, setItems] = useState<ProductWithDetails[]>(initialItems);
  const [selectedSizes, setSelectedSizes] = useState<Record<number, number>>(() => {
    const map: Record<number, number> = {};
    for (const p of initialItems) {
      const firstAvail = p.variants.find((v) => v.stock > 0) ?? p.variants[0];
      if (firstAvail) map[p.id] = firstAvail.id;
    }
    return map;
  });
  const [busyProductId, setBusyProductId] = useState<number | null>(null);
  const [error, setError] = useState('');

  const refreshWishlist = useCallback(async () => {
    try {
      const res = await fetch('/api/wishlist', { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as { items?: ProductWithDetails[] };
        if (Array.isArray(data.items)) {
          setItems(data.items);
          setSelectedSizes((prev) => {
            const next = { ...prev };
            for (const p of data.items!) {
              if (!next[p.id]) {
                const firstAvail = p.variants.find((v) => v.stock > 0) ?? p.variants[0];
                if (firstAvail) next[p.id] = firstAvail.id;
              }
            }
            return next;
          });
        }
      }
    } catch {
      // ignore transient error
    }
  }, []);

  useEffect(() => {
    const onWishlistUpdated = () => {
      refreshWishlist();
    };
    window.addEventListener(ALNOOR_WISHLIST_EVENT, onWishlistUpdated);
    return () => window.removeEventListener(ALNOOR_WISHLIST_EVENT, onWishlistUpdated);
  }, [refreshWishlist]);

  async function handleRemove(productId: number) {
    setBusyProductId(productId);
    setError('');
    try {
      const res = await fetch('/api/wishlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId }),
      });
      if (res.ok) {
        const data = (await res.json()) as { items?: ProductWithDetails[] };
        if (Array.isArray(data.items)) {
          setItems(data.items);
        }
        emitWishlistUpdated();
      }
    } finally {
      setBusyProductId(null);
    }
  }

  async function handleQuickAdd(product: ProductWithDetails) {
    const variantId =
      selectedSizes[product.id] ??
      (product.variants.find((v) => v.stock > 0) ?? product.variants[0])?.id;
    if (!variantId) return;

    setBusyProductId(product.id);
    setError('');
    try {
      const res = await fetch('/api/cart', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'add', variantId, quantity: 1 }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error || 'Could not add item to bag');
        return;
      }
      emitCartUpdated({ openDrawer: true });
    } catch {
      setError('Network error while adding to bag');
    } finally {
      setBusyProductId(null);
    }
  }

  return (
    <div className="container" style={{ paddingTop: 40, paddingBottom: 72 }}>
      <div style={{ marginBottom: 32 }}>
        <p className="eyebrow">Saved Pieces</p>
        <h1 className="section-title" style={{ marginTop: 8 }}>
          Your Wishlist ({items.length})
        </h1>
      </div>

      {error && (
        <div className="alert alert-danger" style={{ marginBottom: 20 }}>
          {error}
        </div>
      )}

      {items.length === 0 ? (
        <div className="surface-card" style={{ padding: 48, textAlign: 'center', display: 'grid', gap: 14 }}>
          <h2 className="font-display" style={{ fontSize: 30, color: 'var(--color-maroon)' }}>
            No saved items yet
          </h2>
          <p style={{ color: 'var(--color-muted)', maxWidth: 460, margin: '0 auto' }}>
            Tap the heart icon on any khaddar, chiffon, or Swiss lawn ensemble to save it here
            for easy comparison.
          </p>
          <div style={{ marginTop: 8 }}>
            <Link href="/collections/all" className="btn btn-primary">
              Browse Collections
            </Link>
          </div>
        </div>
      ) : (
        <div className="product-grid">
          {items.map((product) => {
            const img =
              product.images.find((i) => i.is_primary === 1) ?? product.images[0];
            const selectedId = selectedSizes[product.id];
            const activeVariant =
              product.variants.find((v) => v.id === selectedId) ?? product.variants[0];
            const inStock = (activeVariant?.stock ?? 0) > 0;
            const busy = busyProductId === product.id;

            return (
              <article key={product.id} className="surface-card" style={{ padding: 16, display: 'grid', gap: 12 }}>
                <Link
                  href={`/products/${product.slug}`}
                  className="product-card-media"
                  style={{ backgroundColor: product.swatch_hex || 'var(--swatch-khaddar)' }}
                >
                  <img
                    src={img?.url || '/images/noor-khaddar.webp'}
                    alt={img?.alt_text || product.title}
                  />
                </Link>

                <div style={{ display: 'grid', gap: 6 }}>
                  <div className="product-card-kicker">
                    {product.fabric} · {product.stitch_type}
                  </div>
                  <Link
                    href={`/products/${product.slug}`}
                    className="font-display"
                    style={{ fontSize: 22, fontWeight: 600, lineHeight: 1.2 }}
                  >
                    {product.title}
                  </Link>
                  <div className="product-card-price-row">
                    <span>{formatInr(activeVariant?.price ?? product.minPrice)}</span>
                    {(activeVariant?.mrp ?? product.minMrp) >
                      (activeVariant?.price ?? product.minPrice) && (
                      <span className="price-mrp">
                        {formatInr(activeVariant?.mrp ?? product.minMrp)}
                      </span>
                    )}
                  </div>
                </div>

                {product.variants.length > 1 && (
                  <select
                    className="form-select"
                    style={{ minHeight: 38, padding: '6px 10px', fontSize: 13 }}
                    aria-label={`Select size for ${product.title}`}
                    value={activeVariant?.id ?? ''}
                    onChange={(e) =>
                      setSelectedSizes((prev) => ({
                        ...prev,
                        [product.id]: Number(e.target.value),
                      }))
                    }
                  >
                    {product.variants.map((v) => (
                      <option key={v.id} value={v.id} disabled={v.stock <= 0}>
                        {v.size} {v.stock <= 0 ? '(Out of Stock)' : ''}
                      </option>
                    ))}
                  </select>
                )}

                <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 8 }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={!inStock || busy}
                    onClick={() => handleQuickAdd(product)}
                  >
                    {inStock ? (busy ? 'Adding…' : 'Add to Cart') : 'Out of Stock'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    disabled={busy}
                    onClick={() => handleRemove(product.id)}
                  >
                    Remove
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
