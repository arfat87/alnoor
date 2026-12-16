'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { AccessDeniedCard } from '@/components/admin/AdminShell';
import { useAdmin } from '@/components/admin/AdminContext';
import { PRODUCT_CATEGORIES, formatInr } from '@/components/admin/admin-utils';

interface InventoryRow {
  variant_id: number;
  product_id: number;
  product_title: string;
  product_slug: string;
  category: string;
  product_status: string;
  size: string;
  sku: string;
  price: number;
  mrp: number;
  stock: number;
  low_stock_threshold: number;
  is_active: number;
  image_url: string | null;
}

export default function AdminInventoryPage() {
  const { can } = useAdmin();
  const canWrite = can('inventory:write');

  const [items, setItems] = useState<InventoryRow[]>([]);
  const [hideOutOfStock, setHideOutOfStock] = useState(false);
  const [lowStockCount, setLowStockCount] = useState(0);
  const [outOfStockCount, setOutOfStockCount] = useState(0);

  const [q, setQ] = useState('');
  const [category, setCategory] = useState('all');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [outOfStockOnly, setOutOfStockOnly] = useState(false);

  const [drafts, setDrafts] = useState<
    Record<number, { stock: number; lowStockThreshold: number; isActive: boolean }>
  >({});
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [savingId, setSavingId] = useState<number | 'toggle' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadInventory = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set('q', q.trim());
      if (category !== 'all') params.set('category', category);
      if (lowStockOnly) params.set('lowStockOnly', 'true');
      if (outOfStockOnly) params.set('outOfStockOnly', 'true');

      const res = await fetch(`/api/admin/inventory?${params.toString()}`, { cache: 'no-store' });
      if (res.status === 403) {
        setForbidden(true);
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to load inventory');
        return;
      }
      const rows: InventoryRow[] = data.items || [];
      setItems(rows);
      setHideOutOfStock(Boolean(data.hideOutOfStock));
      setLowStockCount(data.lowStockCount ?? 0);
      setOutOfStockCount(data.outOfStockCount ?? 0);
      const nextDrafts: Record<
        number,
        { stock: number; lowStockThreshold: number; isActive: boolean }
      > = {};
      for (const r of rows) {
        nextDrafts[r.variant_id] = {
          stock: r.stock,
          lowStockThreshold: r.low_stock_threshold,
          isActive: r.is_active === 1,
        };
      }
      setDrafts(nextDrafts);
    } catch {
      setError('Network error loading inventory');
    } finally {
      setLoading(false);
    }
  }, [category, lowStockOnly, outOfStockOnly, q]);

  useEffect(() => {
    void loadInventory();
  }, [loadInventory]);

  const handleToggleHideOutOfStock = async () => {
    if (!canWrite) return;
    setSavingId('toggle');
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/inventory', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hideOutOfStock: !hideOutOfStock }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to update storefront visibility setting');
        return;
      }
      setHideOutOfStock(Boolean(data.hideOutOfStock));
      setFeedback(
        data.hideOutOfStock
          ? 'Storefront now hides products when all variants are out of stock.'
          : 'Storefront now displays out-of-stock products with Sold Out badges.'
      );
    } catch {
      setError('Network error updating setting');
    } finally {
      setSavingId(null);
    }
  };

  const handleSaveRow = async (variantId: number, sku: string) => {
    if (!canWrite) return;
    const draft = drafts[variantId];
    if (!draft) return;
    setSavingId(variantId);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch('/api/admin/inventory', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          variantId,
          stock: Number(draft.stock),
          lowStockThreshold: Number(draft.lowStockThreshold),
          isActive: draft.isActive,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to update stock');
        return;
      }
      setFeedback(`Updated SKU ${sku} stock to ${draft.stock}.`);
      await loadInventory();
    } catch {
      setError('Network error saving stock');
    } finally {
      setSavingId(null);
    }
  };

  if (forbidden) return <AccessDeniedCard />;

  return (
    <>
      <div className="admin-page-header">
        <div>
          <div className="eyebrow">Module 5 · Stock Control</div>
          <h1 className="admin-page-title">Inventory Matrix</h1>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <span className="badge badge-warning">{lowStockCount} Low Stock</span>
          <span className="badge badge-danger">{outOfStockCount} Out of Stock</span>
          {canWrite && (
            <button
              type="button"
              className={`btn btn-sm ${hideOutOfStock ? 'btn-primary' : 'btn-secondary'}`}
              disabled={savingId === 'toggle'}
              onClick={() => void handleToggleHideOutOfStock()}
            >
              {hideOutOfStock ? 'Hide Out-of-Stock: ON' : 'Hide Out-of-Stock: OFF'}
            </button>
          )}
        </div>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}
      {feedback && <div className="alert alert-success">{feedback}</div>}

      <div className="admin-filters-bar">
        <input
          className="form-input"
          style={{ maxWidth: 250 }}
          placeholder="Search product, SKU, size..."
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <select
          className="form-select"
          style={{ width: 190 }}
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        >
          <option value="all">All Categories</option>
          {PRODUCT_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
        <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
          <input
            type="checkbox"
            checked={lowStockOnly}
            onChange={(e) => setLowStockOnly(e.target.checked)}
          />
          Low Stock Only
        </label>
        <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
          <input
            type="checkbox"
            checked={outOfStockOnly}
            onChange={(e) => setOutOfStockOnly(e.target.checked)}
          />
          Out of Stock Only
        </label>
      </div>

      <div className="data-table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Product &amp; SKU</th>
              <th>Size</th>
              <th>Price</th>
              <th>Stock Qty</th>
              <th>Low Threshold</th>
              <th>Active</th>
              {canWrite && <th>Save</th>}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={canWrite ? 7 : 6} style={{ textAlign: 'center', padding: 28 }}>
                  Loading variants...
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={canWrite ? 7 : 6} style={{ textAlign: 'center', padding: 28, color: 'var(--color-muted)' }}>
                  No inventory rows match your filters.
                </td>
              </tr>
            ) : (
              items.map((item) => {
                const draft = drafts[item.variant_id] ?? {
                  stock: item.stock,
                  lowStockThreshold: item.low_stock_threshold,
                  isActive: item.is_active === 1,
                };
                const isLow = draft.stock <= draft.lowStockThreshold;
                return (
                  <tr key={item.variant_id} className={isLow ? 'low-stock-row' : undefined}>
                    <td>
                      <Link
                        href={`/admin/products/${item.product_id}`}
                        style={{ fontWeight: 600, color: 'var(--color-maroon)', textDecoration: 'underline' }}
                      >
                        {item.product_title}
                      </Link>
                      <div style={{ fontSize: 12, fontFamily: 'monospace', color: 'var(--color-muted)' }}>
                        {item.sku} · {item.category}
                      </div>
                    </td>
                    <td>{item.size}</td>
                    <td>{formatInr(item.price)}</td>
                    <td>
                      <input
                        type="number"
                        min={0}
                        className="form-input"
                        style={{ width: 90 }}
                        disabled={!canWrite}
                        value={draft.stock}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [item.variant_id]: { ...draft, stock: Number(e.target.value) },
                          }))
                        }
                      />
                    </td>
                    <td>
                      <input
                        type="number"
                        min={0}
                        className="form-input"
                        style={{ width: 80 }}
                        disabled={!canWrite}
                        value={draft.lowStockThreshold}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [item.variant_id]: {
                              ...draft,
                              lowStockThreshold: Number(e.target.value),
                            },
                          }))
                        }
                      />
                    </td>
                    <td>
                      <input
                        type="checkbox"
                        disabled={!canWrite}
                        checked={draft.isActive}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [item.variant_id]: { ...draft, isActive: e.target.checked },
                          }))
                        }
                      />
                    </td>
                    {canWrite && (
                      <td>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          disabled={savingId === item.variant_id}
                          onClick={() => void handleSaveRow(item.variant_id, item.sku)}
                        >
                          {savingId === item.variant_id ? '...' : 'Save'}
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
