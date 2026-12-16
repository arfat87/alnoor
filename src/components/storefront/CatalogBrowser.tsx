'use client';

import { useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import type { ProductWithDetails } from '@/types/domain';
import { ProductCard } from './ProductCard';

export interface CatalogBrowserProps {
  collectionSlug: string;
  initialProducts: ProductWithDetails[];
  initialWishlistedIds: number[];
}

const CATEGORIES = [
  'Winter Khaddar',
  'Chiffon & Formals',
  'Cotton & Lawn',
  'Kurti Sets',
  'Shawls & Dupattas',
  'Men',
  'Kids',
];

const STITCH_TYPES = ['Stitched', 'Unstitched'];

const SIZES = ['S', 'M', 'L', 'XL', 'XXL', 'Unstitched', 'Free Size', '4-5Y', '6-7Y', '8-9Y'];

export function CatalogBrowser({
  collectionSlug,
  initialProducts,
  initialWishlistedIds,
}: CatalogBrowserProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [products, setProducts] = useState<ProductWithDetails[]>(initialProducts);
  const [loading, setLoading] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const selectedCategory = searchParams.get('category') || '';
  const selectedFabric = searchParams.get('fabric') || '';
  const selectedStitchType = searchParams.get('stitchType') || '';
  const selectedColour = searchParams.get('colour') || '';
  const selectedSize = searchParams.get('size') || '';
  const minPrice = searchParams.get('minPrice') || '';
  const maxPrice = searchParams.get('maxPrice') || '';
  const inStockOnly = searchParams.get('inStock') === 'true';
  const sort = searchParams.get('sort') || 'featured';

  const wishlistSet = useMemo(() => new Set(initialWishlistedIds), [initialWishlistedIds]);

  const availableFabrics = useMemo(() => {
    const set = new Set<string>();
    for (const p of initialProducts) {
      if (p.fabric) set.add(p.fabric);
    }
    return Array.from(set).sort();
  }, [initialProducts]);

  const availableColours = useMemo(() => {
    const set = new Set<string>();
    for (const p of initialProducts) {
      if (p.colour) set.add(p.colour);
    }
    return Array.from(set).sort();
  }, [initialProducts]);

  const queryKey = searchParams.toString();

  useEffect(() => {
    let active = true;
    async function loadFiltered() {
      setLoading(true);
      try {
        const endpoint =
          collectionSlug === 'all'
            ? `/api/products?${queryKey}`
            : `/api/collections/${encodeURIComponent(collectionSlug)}?${queryKey}`;
        const res = await fetch(endpoint, { cache: 'no-store' });
        if (res.ok && active) {
          const data = (await res.json()) as { products?: ProductWithDetails[] };
          if (Array.isArray(data.products)) {
            setProducts(data.products);
          }
        }
      } catch {
        // keep current list on transient failure
      } finally {
        if (active) setLoading(false);
      }
    }

    loadFiltered();
    return () => {
      active = false;
    };
  }, [collectionSlug, queryKey]);

  function updateParam(key: string, value: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (!value) {
      params.delete(key);
    } else {
      params.set(key, value);
    }
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  function clearAllFilters() {
    router.replace(pathname, { scroll: false });
  }

  const activeFilterCount = [
    selectedCategory,
    selectedFabric,
    selectedStitchType,
    selectedColour,
    selectedSize,
    minPrice,
    maxPrice,
    inStockOnly ? 'true' : '',
  ].filter(Boolean).length;

  return (
    <div className="catalog-layout">
      <div>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 12,
          }}
        >
          <button
            type="button"
            className="btn btn-ghost btn-sm mobile-menu-btn"
            style={{ width: 'auto', padding: '0 14px', gap: 8 }}
            onClick={() => setMobileFiltersOpen((v) => !v)}
          >
            <span>{mobileFiltersOpen ? 'Hide Filters' : 'Filters'}</span>
            {activeFilterCount > 0 ? <span>({activeFilterCount})</span> : null}
          </button>
        </div>

        <aside
          className="filter-sidebar"
          style={{
            display: mobileFiltersOpen ? 'grid' : undefined,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong
              className="font-display"
              style={{ fontSize: 22, color: 'var(--color-maroon)' }}
            >
              Filter Collection
            </strong>
            {activeFilterCount > 0 && (
              <button
                type="button"
                onClick={clearAllFilters}
                style={{
                  background: 'transparent',
                  border: 'none',
                  fontSize: 12,
                  color: 'var(--color-maroon)',
                  textDecoration: 'underline',
                }}
              >
                Reset ({activeFilterCount})
              </button>
            )}
          </div>

          <div className="filter-group">
            <div className="filter-group-title">Availability</div>
            <label className="filter-check-label">
              <input
                type="checkbox"
                checked={inStockOnly}
                onChange={(e) => updateParam('inStock', e.target.checked ? 'true' : '')}
              />
              <span>In stock only</span>
            </label>
          </div>

          <div className="filter-group">
            <div className="filter-group-title">Category</div>
            <select
              className="form-select"
              aria-label="Filter by category"
              value={selectedCategory}
              onChange={(e) => updateParam('category', e.target.value)}
            >
              <option value="">All Categories</option>
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="filter-group">
            <div className="filter-group-title">Stitch Type</div>
            {STITCH_TYPES.map((st) => (
              <label key={st} className="filter-check-label">
                <input
                  type="radio"
                  name="stitchType"
                  checked={selectedStitchType === st}
                  onChange={() =>
                    updateParam('stitchType', selectedStitchType === st ? '' : st)
                  }
                />
                <span>{st}</span>
              </label>
            ))}
            {selectedStitchType && (
              <button
                type="button"
                onClick={() => updateParam('stitchType', '')}
                style={{
                  background: 'transparent',
                  border: 'none',
                  textAlign: 'left',
                  fontSize: 12,
                  color: 'var(--color-muted)',
                  padding: 0,
                }}
              >
                Clear stitch filter
              </button>
            )}
          </div>

          <div className="filter-group">
            <div className="filter-group-title">Fabric</div>
            <select
              className="form-select"
              aria-label="Filter by fabric"
              value={selectedFabric}
              onChange={(e) => updateParam('fabric', e.target.value)}
            >
              <option value="">All Fabrics</option>
              {availableFabrics.map((fab) => (
                <option key={fab} value={fab}>
                  {fab}
                </option>
              ))}
            </select>
          </div>

          <div className="filter-group">
            <div className="filter-group-title">Colour</div>
            <select
              className="form-select"
              aria-label="Filter by colour"
              value={selectedColour}
              onChange={(e) => updateParam('colour', e.target.value)}
            >
              <option value="">All Colours</option>
              {availableColours.map((col) => (
                <option key={col} value={col}>
                  {col}
                </option>
              ))}
            </select>
          </div>

          <div className="filter-group">
            <div className="filter-group-title">Size</div>
            <select
              className="form-select"
              aria-label="Filter by size"
              value={selectedSize}
              onChange={(e) => updateParam('size', e.target.value)}
            >
              <option value="">All Sizes</option>
              {SIZES.map((sz) => (
                <option key={sz} value={sz}>
                  {sz}
                </option>
              ))}
            </select>
          </div>

          <div className="filter-group">
            <div className="filter-group-title">Price (INR)</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <input
                type="number"
                className="form-input"
                placeholder="Min ₹"
                aria-label="Minimum price"
                value={minPrice}
                onChange={(e) => updateParam('minPrice', e.target.value)}
              />
              <input
                type="number"
                className="form-input"
                placeholder="Max ₹"
                aria-label="Maximum price"
                value={maxPrice}
                onChange={(e) => updateParam('maxPrice', e.target.value)}
              />
            </div>
          </div>
        </aside>
      </div>

      <div>
        <div className="sort-bar">
          <div style={{ fontSize: 14, color: 'var(--color-muted)' }}>
            {loading ? 'Updating…' : `${products.length} piece${products.length === 1 ? '' : 's'}`}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <label htmlFor="catalog-sort" style={{ fontSize: 13, color: 'var(--color-muted)' }}>
              Sort by
            </label>
            <select
              id="catalog-sort"
              className="form-select"
              style={{ width: 'auto', minHeight: 38, padding: '6px 12px', fontSize: 14 }}
              value={sort}
              onChange={(e) => updateParam('sort', e.target.value)}
            >
              <option value="featured">Featured</option>
              <option value="newest">Newest Arrivals</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
            </select>
          </div>
        </div>

        {products.length === 0 ? (
          <div className="surface-card" style={{ textAlign: 'center', padding: 48 }}>
            <h3 className="font-display" style={{ fontSize: 28, color: 'var(--color-maroon)' }}>
              No ensembles match these filters
            </h3>
            <p style={{ marginTop: 8, color: 'var(--color-muted)', fontSize: 15 }}>
              Try clearing one or more filters to view our full collection.
            </p>
            <button
              type="button"
              className="btn btn-secondary"
              style={{ marginTop: 20 }}
              onClick={clearAllFilters}
            >
              Reset All Filters
            </button>
          </div>
        ) : (
          <div className="product-grid">
            {products.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                isWishlisted={wishlistSet.has(product.id)}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
