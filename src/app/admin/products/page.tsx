'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { AccessDeniedCard } from '@/components/admin/AdminShell';
import { useAdmin } from '@/components/admin/AdminContext';
import { PRODUCT_CATEGORIES, formatInr } from '@/components/admin/admin-utils';
import type { ProductImageRow, ProductRow, VariantRow } from '@/types/domain';

interface AdminProductItem extends ProductRow {
  images: ProductImageRow[];
  variants: VariantRow[];
  minPrice: number;
  maxPrice: number;
  totalStock: number;
}

export default function AdminProductsPage() {
  const { can } = useAdmin();
  const canWrite = can('products:write');

  const [products, setProducts] = useState<AdminProductItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);

  const [q, setQ] = useState('');
  const [category, setCategory] = useState('all');
  const [status, setStatus] = useState('all');
  const [stitchType, setStitchType] = useState('all');

  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [showCsvModal, setShowCsvModal] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [csvFile, setCsvFile] = useState<File | null>(null);
  const [importing, setImporting] = useState(false);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set('q', q.trim());
      if (category !== 'all') params.set('category', category);
      if (status !== 'all') params.set('status', status);
      if (stitchType !== 'all') params.set('stitchType', stitchType);

      const res = await fetch(`/api/admin/products?${params.toString()}`, { cache: 'no-store' });
      if (res.status === 403) {
        setForbidden(true);
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to load products');
        return;
      }
      setProducts(data.products || []);
    } catch {
      setError('Network error loading products');
    } finally {
      setLoading(false);
    }
  }, [category, q, status, stitchType]);

  useEffect(() => {
    void loadProducts();
  }, [loadProducts]);

  const handleToggleStatus = async (prod: AdminProductItem) => {
    const nextStatus = prod.status === 'live' ? 'draft' : 'live';
    setBusyId(prod.id);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/products/${prod.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to toggle status');
        return;
      }
      setFeedback(`"${prod.title}" is now ${nextStatus}.`);
      await loadProducts();
    } catch {
      setError('Network error updating product status');
    } finally {
      setBusyId(null);
    }
  };

  const handleDuplicate = async (prod: AdminProductItem) => {
    setBusyId(prod.id);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/products/${prod.id}/duplicate`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to duplicate product');
        return;
      }
      setFeedback(`Duplicated as "${data.product.title}" (draft).`);
      await loadProducts();
    } catch {
      setError('Network error duplicating product');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteOrArchive = async (prod: AdminProductItem) => {
    setBusyId(prod.id);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/products/${prod.id}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to delete/archive product');
        return;
      }
      setFeedback(
        data.archived
          ? `"${prod.title}" has historical orders and was archived.`
          : `"${prod.title}" was deleted.`
      );
      await loadProducts();
    } catch {
      setError('Network error deleting product');
    } finally {
      setBusyId(null);
    }
  };

  const handleCsvImport = async (e: React.FormEvent) => {
    e.preventDefault();
    setImporting(true);
    setError(null);
    setFeedback(null);
    try {
      let res: Response;
      if (csvFile) {
        const fd = new FormData();
        fd.append('file', csvFile);
        res = await fetch('/api/admin/products/import-csv', {
          method: 'POST',
          body: fd,
        });
      } else {
        res = await fetch('/api/admin/products/import-csv', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ csv: csvText }),
        });
      }
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'CSV import failed');
        return;
      }
      setFeedback(
        `CSV import succeeded: ${data.createdProducts} created, ${data.updatedProducts} updated, ${data.upsertedVariants} variants upserted.`
      );
      setShowCsvModal(false);
      setCsvText('');
      setCsvFile(null);
      await loadProducts();
    } catch {
      setError('Network error importing CSV');
    } finally {
      setImporting(false);
    }
  };

  if (forbidden) return <AccessDeniedCard />;

  return (
    <>
      <div className="admin-page-header">
        <div>
          <div className="eyebrow">Module 3 · Catalog</div>
          <h1 className="admin-page-title">Products ({products.length})</h1>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          <a
            href="/api/admin/products/import-csv"
            download="alnoor-products-template.csv"
            className="btn btn-ghost btn-sm"
          >
            Download CSV Template
          </a>
          {canWrite && (
            <>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setShowCsvModal(true)}
              >
                Bulk CSV Import
              </button>
              <Link href="/admin/products/new" className="btn btn-primary btn-sm">
                + New Product
              </Link>
            </>
          )}
        </div>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}
      {feedback && <div className="alert alert-success">{feedback}</div>}

      <div className="admin-filters-bar">
        <input
          className="form-input"
          style={{ maxWidth: 260 }}
          placeholder="Search title, SKU, fabric, colour..."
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
        <select
          className="form-select"
          style={{ width: 150 }}
          value={stitchType}
          onChange={(e) => setStitchType(e.target.value)}
        >
          <option value="all">All Stitch</option>
          <option value="Stitched">Stitched</option>
          <option value="Unstitched">Unstitched</option>
        </select>
        <select
          className="form-select"
          style={{ width: 150 }}
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          <option value="all">All Status</option>
          <option value="live">Live</option>
          <option value="draft">Draft</option>
          <option value="archived">Archived</option>
        </select>
      </div>

      <div className="data-table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>Product</th>
              <th>Category &amp; HSN</th>
              <th>Price Range</th>
              <th>Variants / Stock</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={6} style={{ textAlign: 'center', padding: 28 }}>
                  Loading catalog...
                </td>
              </tr>
            ) : products.length === 0 ? (
              <tr>
                <td colSpan={6} style={{ textAlign: 'center', padding: 28, color: 'var(--color-muted)' }}>
                  No products found.
                </td>
              </tr>
            ) : (
              products.map((prod) => {
                const thumb = prod.images[0]?.url || '/images/noor-khaddar.webp';
                return (
                  <tr key={prod.id}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                        <img
                          src={thumb}
                          alt={prod.title}
                          style={{
                            width: 48,
                            height: 64,
                            objectFit: 'cover',
                            background: prod.swatch_hex,
                            border: '1px solid var(--color-border-cream)',
                          }}
                        />
                        <div>
                          <Link
                            href={`/admin/products/${prod.id}`}
                            style={{ fontWeight: 600, color: 'var(--color-maroon)', textDecoration: 'underline' }}
                          >
                            {prod.title}
                          </Link>
                          <div style={{ fontSize: 12, color: 'var(--color-muted)' }}>
                            {prod.fabric} · {prod.stitch_type} · {prod.colour}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <div>{prod.category}</div>
                      <div style={{ fontSize: 12, color: 'var(--color-muted)' }}>
                        HSN {prod.hsn_code} · GST {prod.gst_rate}%
                      </div>
                    </td>
                    <td style={{ fontWeight: 600 }}>
                      {prod.minPrice === prod.maxPrice
                        ? formatInr(prod.minPrice)
                        : `${formatInr(prod.minPrice)} – ${formatInr(prod.maxPrice)}`}
                    </td>
                    <td>
                      <div>{prod.variants.length} sizes</div>
                      <span
                        className={
                          prod.totalStock === 0
                            ? 'badge badge-danger'
                            : prod.totalStock <= 5
                            ? 'badge badge-warning'
                            : 'badge badge-success'
                        }
                      >
                        {prod.totalStock} in stock
                      </span>
                    </td>
                    <td>
                      <span
                        className={
                          prod.status === 'live'
                            ? 'badge badge-success'
                            : prod.status === 'draft'
                            ? 'badge badge-warning'
                            : 'badge badge-neutral'
                        }
                      >
                        {prod.status}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        <Link href={`/admin/products/${prod.id}`} className="btn btn-ghost btn-sm">
                          {canWrite ? 'Edit' : 'View'}
                        </Link>
                        {canWrite && (
                          <>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              disabled={busyId === prod.id}
                              onClick={() => void handleToggleStatus(prod)}
                            >
                              {prod.status === 'live' ? 'Set Draft' : 'Publish'}
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              disabled={busyId === prod.id}
                              onClick={() => void handleDuplicate(prod)}
                            >
                              Duplicate
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              style={{ color: 'var(--color-danger)' }}
                              disabled={busyId === prod.id}
                              onClick={() => void handleDeleteOrArchive(prod)}
                            >
                              Archive/Del
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {showCsvModal && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Bulk CSV Import">
          <div className="modal-panel">
            <div className="modal-header">
              <h2 className="modal-title">Bulk CSV Product Import</h2>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setShowCsvModal(false)}
              >
                Close
              </button>
            </div>
            <form onSubmit={handleCsvImport} style={{ display: 'grid', gap: 14 }}>
              <p style={{ fontSize: 13, color: 'var(--color-muted)' }}>
                Upload a CSV file or paste CSV rows matching the ALNOOR product template. Existing
                slugs &amp; SKUs are updated idempotently; new ones are created.
              </p>
              <div>
                <a
                  href="/api/admin/products/import-csv"
                  download="alnoor-products-template.csv"
                  className="btn btn-ghost btn-sm"
                >
                  Download CSV Template
                </a>
              </div>
              <div className="form-group">
                <label className="form-label">Choose CSV File</label>
                <input
                  type="file"
                  accept=".csv,text/csv"
                  className="form-input"
                  onChange={(e) => setCsvFile(e.target.files?.[0] ?? null)}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Or Paste CSV Text</label>
                <textarea
                  className="form-textarea"
                  value={csvText}
                  onChange={(e) => setCsvText(e.target.value)}
                  placeholder="slug,title,subtitle,..."
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setShowCsvModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  disabled={importing || (!csvFile && !csvText.trim())}
                >
                  {importing ? 'Importing...' : 'Run CSV Import'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
