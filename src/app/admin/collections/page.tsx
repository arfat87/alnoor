'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { AccessDeniedCard } from '@/components/admin/AdminShell';
import { useAdmin } from '@/components/admin/AdminContext';
import { AdminImageUploader } from '@/components/admin/AdminImageUploader';
import type { CollectionRow, CollectionType, ProductRow } from '@/types/domain';

interface AdminCollectionItem extends CollectionRow {
  rule: Record<string, unknown>;
  productIds: number[];
}

export default function AdminCollectionsPage() {
  const { can } = useAdmin();
  const canWrite = can('collections:write');

  const [collections, setCollections] = useState<AdminCollectionItem[]>([]);
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [forbidden, setForbidden] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [bannerUrl, setBannerUrl] = useState('/images/hero-winter.webp');
  const [swatchHex, setSwatchHex] = useState('#EFE0CE');
  const [type, setType] = useState<CollectionType>('rule');
  const [ruleJson, setRuleJson] = useState('{"category":"Winter Khaddar"}');
  const [sortOrder, setSortOrder] = useState(0);
  const [isActive, setIsActive] = useState(true);
  const [selectedProductIds, setSelectedProductIds] = useState<number[]>([]);
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [colRes, prodRes] = await Promise.all([
        fetch('/api/admin/collections', { cache: 'no-store' }),
        fetch('/api/admin/products', { cache: 'no-store' }),
      ]);
      if (colRes.status === 403) {
        setForbidden(true);
        return;
      }
      const colData = await colRes.json();
      if (!colRes.ok) {
        setError(colData.error || 'Failed to load collections');
        return;
      }
      setCollections(colData.collections || []);
      if (prodRes.ok) {
        const prodData = await prodRes.json();
        setProducts(prodData.products || []);
      }
    } catch {
      setError('Network error loading collections');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setSlug('');
    setDescription('');
    setBannerUrl('/images/hero-winter.webp');
    setSwatchHex('#EFE0CE');
    setType('rule');
    setRuleJson('{"category":"Winter Khaddar"}');
    setSortOrder(collections.length + 1);
    setIsActive(true);
    setSelectedProductIds([]);
  };

  const startEdit = (col: AdminCollectionItem) => {
    setEditingId(col.id);
    setName(col.name);
    setSlug(col.slug);
    setDescription(col.description);
    setBannerUrl(col.banner_url || '/images/hero-winter.webp');
    setSwatchHex(col.swatch_hex || '#EFE0CE');
    setType(col.type);
    setRuleJson(col.rule_json || '{}');
    setSortOrder(col.sort_order);
    setIsActive(col.is_active === 1);
    setSelectedProductIds(col.productIds || []);
    setFeedback(null);
    setError(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canWrite) return;
    setSaving(true);
    setError(null);
    setFeedback(null);
    try {
      const payload = {
        name: name.trim(),
        slug: slug.trim() || name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        description: description.trim(),
        bannerUrl: bannerUrl.trim(),
        swatchHex: swatchHex.trim(),
        type,
        ruleJson: type === 'rule' ? ruleJson.trim() || '{}' : '{}',
        sortOrder: Number(sortOrder),
        isActive,
        productIds: type === 'manual' ? selectedProductIds : [],
      };
      const url = editingId ? `/api/admin/collections/${editingId}` : '/api/admin/collections';
      const res = await fetch(url, {
        method: editingId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to save collection');
        return;
      }
      setFeedback(`Collection "${data.collection.name}" saved.`);
      resetForm();
      await loadData();
    } catch {
      setError('Network error saving collection');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number, colName: string) => {
    setError(null);
    setFeedback(null);
    const res = await fetch(`/api/admin/collections/${id}`, { method: 'DELETE' });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || 'Failed to delete collection');
      return;
    }
    setFeedback(`Collection "${colName}" deleted.`);
    if (editingId === id) resetForm();
    await loadData();
  };

  if (forbidden) return <AccessDeniedCard />;

  return (
    <>
      <div className="admin-page-header">
        <div>
          <div className="eyebrow">Module 4 · Merchandising</div>
          <h1 className="admin-page-title">Collections ({collections.length})</h1>
        </div>
        {canWrite && editingId && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={resetForm}>
            + Create New Collection
          </button>
        )}
      </div>

      {error && <div className="alert alert-danger">{error}</div>}
      {feedback && <div className="alert alert-success">{feedback}</div>}

      <div className="admin-grid-2">
        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Collection</th>
                <th>Type / Rule</th>
                <th>Sort</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center', padding: 24 }}>
                    Loading collections...
                  </td>
                </tr>
              ) : (
                collections.map((col) => (
                  <tr key={col.id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{col.name}</div>
                      <div style={{ fontSize: 12, color: 'var(--color-muted)' }}>/{col.slug}</div>
                    </td>
                    <td>
                      <span className="badge badge-gold">{col.type}</span>
                      <div style={{ fontSize: 11, color: 'var(--color-muted)', marginTop: 4 }}>
                        {col.type === 'rule'
                          ? col.rule_json
                          : `${col.productIds.length} manual products`}
                      </div>
                    </td>
                    <td>{col.sort_order}</td>
                    <td>
                      <span className={col.is_active ? 'badge badge-success' : 'badge badge-neutral'}>
                        {col.is_active ? 'Active' : 'Hidden'}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() => startEdit(col)}
                        >
                          {canWrite ? 'Edit' : 'Inspect'}
                        </button>
                        {canWrite && (
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            style={{ color: 'var(--color-danger)' }}
                            onClick={() => void handleDelete(col.id, col.name)}
                          >
                            Delete
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <form onSubmit={handleSave} className="surface-card" style={{ display: 'grid', gap: 12 }}>
          <h2 className="font-display" style={{ fontSize: 24, color: 'var(--color-maroon)' }}>
            {editingId ? 'Edit Collection' : 'Create Collection'}
          </h2>
          <div className="form-group">
            <label className="form-label">Name *</label>
            <input
              className="form-input"
              required
              disabled={!canWrite}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label className="form-label">Slug *</label>
            <input
              className="form-input"
              required
              disabled={!canWrite}
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              placeholder="festive-eid-edit"
            />
          </div>
          <div className="form-group">
            <label className="form-label">Description</label>
            <textarea
              className="form-textarea"
              style={{ minHeight: 72 }}
              disabled={!canWrite}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div className="form-group">
              <label className="form-label">Collection Type</label>
              <select
                className="form-select"
                disabled={!canWrite}
                value={type}
                onChange={(e) => setType(e.target.value as CollectionType)}
              >
                <option value="rule">Auto-Rule (JSON)</option>
                <option value="manual">Manual Product Pick</option>
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Sort Order</label>
              <input
                type="number"
                min={0}
                className="form-input"
                disabled={!canWrite}
                value={sortOrder}
                onChange={(e) => setSortOrder(Number(e.target.value))}
              />
            </div>
          </div>
          <div className="form-group">
            <AdminImageUploader
              label="Banner Image"
              value={bannerUrl}
              onChange={setBannerUrl}
              disabled={!canWrite}
              compact
              previewAspect="landscape"
              hint="Upload a collection banner from your computer · PNG, JPG, WebP, GIF, AVIF · Max 8 MB"
            />
          </div>
          <div className="form-group">
            <label className="form-label">Swatch Hex</label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span
                style={{
                  width: 34,
                  height: 34,
                  border: '1px solid var(--color-border-cream)',
                  backgroundColor: swatchHex || '#EFE0CE',
                  flexShrink: 0,
                }}
              />
              <input
                className="form-input"
                style={{ maxWidth: 160 }}
                disabled={!canWrite}
                value={swatchHex}
                onChange={(e) => setSwatchHex(e.target.value)}
              />
            </div>
          </div>

          {type === 'rule' ? (
            <div className="form-group">
              <label className="form-label">Rule JSON</label>
              <textarea
                className="form-textarea"
                style={{ minHeight: 74, fontFamily: 'monospace', fontSize: 13 }}
                disabled={!canWrite}
                value={ruleJson}
                onChange={(e) => setRuleJson(e.target.value)}
              />
              <span className="form-help">
                Examples: {`{"category":"Winter Khaddar"}`}, {`{"stitch_type":"Unstitched"}`},{' '}
                {`{"on_sale":true}`}
              </span>
            </div>
          ) : (
            <div className="form-group">
              <label className="form-label">
                Select Products ({selectedProductIds.length} selected)
              </label>
              <div
                style={{
                  maxHeight: 200,
                  overflowY: 'auto',
                  border: '1px solid var(--color-border-cream)',
                  padding: 10,
                  display: 'grid',
                  gap: 6,
                }}
              >
                {products.map((p) => {
                  const checked = selectedProductIds.includes(p.id);
                  return (
                    <label
                      key={p.id}
                      style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}
                    >
                      <input
                        type="checkbox"
                        disabled={!canWrite}
                        checked={checked}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedProductIds((prev) => [...prev, p.id]);
                          } else {
                            setSelectedProductIds((prev) => prev.filter((id) => id !== p.id));
                          }
                        }}
                      />
                      <span>{p.title}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
            <input
              type="checkbox"
              disabled={!canWrite}
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
            />
            Collection Active on Storefront
          </label>

          {canWrite && (
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
                {saving ? 'Saving...' : editingId ? 'Update Collection' : 'Create Collection'}
              </button>
              {editingId && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={resetForm}>
                  Cancel
                </button>
              )}
            </div>
          )}
        </form>
      </div>
    </>
  );
}
