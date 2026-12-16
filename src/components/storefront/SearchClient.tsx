'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import type { CollectionRow, ProductWithDetails } from '@/types/domain';
import { ProductCard } from './ProductCard';

export interface SearchClientProps {
  initialProducts: ProductWithDetails[];
  collections: CollectionRow[];
  initialWishlistedIds: number[];
}

const POPULAR_TERMS = [
  'Khaddar',
  'Chiffon',
  'Swiss Lawn',
  'Unstitched',
  'Chikankari',
  'Shawl',
  'Kurti',
  'Kurta',
];

export function SearchClient({
  initialProducts,
  collections,
  initialWishlistedIds,
}: SearchClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlQ = searchParams.get('q') || '';

  const [query, setQuery] = useState(urlQ);
  const [results, setResults] = useState<ProductWithDetails[]>(initialProducts);
  const [loading, setLoading] = useState(false);

  const wishlistSet = useMemo(
    () => new Set(initialWishlistedIds),
    [initialWishlistedIds]
  );

  useEffect(() => {
    setQuery(urlQ);
  }, [urlQ]);

  useEffect(() => {
    let active = true;
    async function runSearch() {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/products?q=${encodeURIComponent(urlQ)}`,
          { cache: 'no-store' }
        );
        if (res.ok && active) {
          const data = (await res.json()) as { products?: ProductWithDetails[] };
          if (Array.isArray(data.products)) {
            setResults(data.products);
          }
        }
      } catch {
        // ignore transient error
      } finally {
        if (active) setLoading(false);
      }
    }
    runSearch();
    return () => {
      active = false;
    };
  }, [urlQ]);

  function submitTerm(term: string) {
    const trimmed = term.trim();
    router.replace(
      trimmed ? `/search?q=${encodeURIComponent(trimmed)}` : '/search',
      { scroll: false }
    );
  }

  return (
    <div className="container" style={{ paddingTop: 40, paddingBottom: 72 }}>
      <div style={{ maxWidth: 720, marginBottom: 32 }}>
        <p className="eyebrow">Catalogue Search</p>
        <h1 className="section-title" style={{ marginTop: 8 }}>
          Search ALNOOR
        </h1>

        <form
          style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 20 }}
          onSubmit={(e) => {
            e.preventDefault();
            submitTerm(query);
          }}
        >
          <input
            type="search"
            className="form-input"
            style={{ minWidth: 0, flex: '1 1 200px' }}
            aria-label="Search Pakistani-style suits, fabric, or SKU"
            placeholder="Search khaddar, chiffon, lawn, shawl, maroon, SKU…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button type="submit" className="btn btn-primary">
            Search
          </button>
          {urlQ && (
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                setQuery('');
                submitTerm('');
              }}
            >
              Clear
            </button>
          )}
        </form>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 14 }}>
          {POPULAR_TERMS.map((term) => (
            <button
              key={term}
              type="button"
              className={`btn btn-sm ${
                urlQ.toLowerCase() === term.toLowerCase() ? 'btn-primary' : 'btn-ghost'
              }`}
              onClick={() => submitTerm(term)}
            >
              {term}
            </button>
          ))}
        </div>
      </div>

      <div className="sort-bar">
        <div style={{ fontSize: 14, color: 'var(--color-muted)' }}>
          {loading
            ? 'Searching…'
            : urlQ
            ? `${results.length} result${results.length === 1 ? '' : 's'} for “${urlQ}”`
            : `Showing ${results.length} curated pieces`}
        </div>
      </div>

      {results.length === 0 ? (
        <div className="surface-card" style={{ padding: 40, textAlign: 'center' }}>
          <h2 className="font-display" style={{ fontSize: 28, color: 'var(--color-maroon)' }}>
            No pieces matched “{urlQ}”
          </h2>
          <p style={{ marginTop: 8, color: 'var(--color-muted)' }}>
            Try searching by fabric (Khaddar, Chiffon, Lawn), colour (Maroon, Emerald), or
            browse a trending collection below.
          </p>
        </div>
      ) : (
        <div className="product-grid">
          {results.map((p) => (
            <ProductCard
              key={p.id}
              product={p}
              isWishlisted={wishlistSet.has(p.id)}
            />
          ))}
        </div>
      )}

      {collections.length > 0 && (
        <section style={{ marginTop: 64 }}>
          <h2 className="section-title" style={{ marginBottom: 20 }}>
            Trending Collections
          </h2>
          <div className="category-grid">
            {collections.slice(0, 6).map((col) => (
              <Link
                key={col.id}
                href={`/collections/${col.slug}`}
                className="category-tile"
                style={{
                  minHeight: 150,
                  backgroundColor: col.swatch_hex || 'var(--swatch-khaddar)',
                }}
              >
                <span className="category-tile-title" style={{ fontSize: 24 }}>
                  {col.name}
                </span>
                <span className="category-tile-cta">Explore →</span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
