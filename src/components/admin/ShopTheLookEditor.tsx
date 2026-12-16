'use client';

import React, { useEffect, useMemo, useState } from 'react';
import type { ShopTheLookConfig, ShopTheLookPiece } from '@/lib/shop-the-look';
import { formatInr } from '@/components/admin/admin-utils';
import { AdminImageUploader } from '@/components/admin/AdminImageUploader';

export interface CatalogProductOption {
  id: number;
  slug: string;
  title: string;
  subtitle: string;
  category: string;
  minPrice: number;
  imageUrl: string;
}

export interface ShopTheLookEditorProps {
  initialConfig: ShopTheLookConfig;
  catalogProducts: CatalogProductOption[];
  onSaved: (
    updatedBlocks: Array<{
      key: string;
      title: string;
      body_json: string;
      body: Record<string, unknown>;
      updated_at: string;
    }>
  ) => void;
}

function clampCoord(value: number): number {
  if (!Number.isFinite(value)) return 50;
  return Math.round(Math.min(95, Math.max(5, value)));
}

export default function ShopTheLookEditor({
  initialConfig,
  catalogProducts,
  onSaved,
}: ShopTheLookEditorProps) {
  const [config, setConfig] = useState<ShopTheLookConfig>(initialConfig);
  const [selectedPieceId, setSelectedPieceId] = useState<string | null>(
    initialConfig.pieces[0]?.id ?? null
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    setConfig(initialConfig);
    setSelectedPieceId((prev) => {
      if (prev && initialConfig.pieces.some((p) => p.id === prev)) {
        return prev;
      }
      return initialConfig.pieces[0]?.id ?? null;
    });
  }, [initialConfig]);

  const productBySlug = useMemo(() => {
    const map = new Map<string, CatalogProductOption>();
    for (const product of catalogProducts) {
      map.set(product.slug, product);
    }
    return map;
  }, [catalogProducts]);

  const selectedIndex = useMemo(
    () => config.pieces.findIndex((p) => p.id === selectedPieceId),
    [config.pieces, selectedPieceId]
  );

  const selectedPiece = selectedIndex >= 0 ? config.pieces[selectedIndex] : null;
  const selectedLinkedProduct = selectedPiece
    ? productBySlug.get(selectedPiece.productSlug) ?? null
    : null;

  const bundlePieces = useMemo(
    () => config.pieces.filter((p) => p.includeInBundle),
    [config.pieces]
  );

  const bundleBaseTotal = useMemo(() => {
    return bundlePieces.reduce((sum, piece) => {
      const prod = productBySlug.get(piece.productSlug);
      return sum + (prod ? prod.minPrice : 0);
    }, 0);
  }, [bundlePieces, productBySlug]);

  const updateConfigField = <K extends keyof ShopTheLookConfig>(
    key: K,
    value: ShopTheLookConfig[K]
  ) => {
    setConfig((prev) => ({ ...prev, [key]: value }));
  };

  const updateSelectedPiece = (patch: Partial<ShopTheLookPiece>) => {
    if (!selectedPieceId) return;
    setConfig((prev) => ({
      ...prev,
      pieces: prev.pieces.map((piece) =>
        piece.id === selectedPieceId ? { ...piece, ...patch } : piece
      ),
    }));
  };

  const handleAddPiece = () => {
    const nextNumber = config.pieces.length + 1;
    const newPiece: ShopTheLookPiece = {
      id: `piece-${Date.now()}`,
      tag: `Piece ${nextNumber} · Accent`,
      productSlug: catalogProducts[0]?.slug ?? '',
      customTitle: '',
      customDescription: '',
      customImageUrl: '',
      hotspotX: 50,
      hotspotY: 50,
      includeInBundle: true,
    };
    setConfig((prev) => ({
      ...prev,
      pieces: [...prev.pieces, newPiece],
    }));
    setSelectedPieceId(newPiece.id);
    setFeedback(null);
    setError(null);
  };

  const handleMovePiece = (index: number, direction: -1 | 1) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= config.pieces.length) return;
    setConfig((prev) => {
      const next = [...prev.pieces];
      const [moved] = next.splice(index, 1);
      next.splice(targetIndex, 0, moved);
      return { ...prev, pieces: next };
    });
  };

  const handleRemovePiece = (id: string) => {
    const removedIdx = config.pieces.findIndex((p) => p.id === id);
    if (removedIdx === -1) return;
    const nextPieces = config.pieces.filter((p) => p.id !== id);
    setConfig((prev) => ({ ...prev, pieces: nextPieces }));
    if (selectedPieceId === id) {
      const fallback = nextPieces[Math.min(removedIdx, nextPieces.length - 1)] ?? null;
      setSelectedPieceId(fallback?.id ?? null);
    }
  };

  const handleStageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!selectedPieceId) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const x = clampCoord(((e.clientX - rect.left) / rect.width) * 100);
    const y = clampCoord(((e.clientY - rect.top) / rect.height) * 100);
    updateSelectedPiece({ hotspotX: x, hotspotY: y });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setFeedback(null);

    const sanitizedPayload: ShopTheLookConfig = {
      ...config,
      eyebrow: config.eyebrow.trim(),
      heading: config.heading.trim(),
      description: config.description.trim(),
      mainImageUrl: config.mainImageUrl.trim(),
      bundleEyebrow: config.bundleEyebrow.trim(),
      bundleTitle: config.bundleTitle.trim(),
      bundleSubtitle: config.bundleSubtitle.trim(),
      bundleDiscountAmount: Math.max(0, Math.round(Number(config.bundleDiscountAmount) || 0)),
      bundleCouponCode: config.bundleCouponCode.trim().toUpperCase(),
      bundleCtaLabel: config.bundleCtaLabel.trim(),
      pieces: config.pieces.map((piece) => ({
        ...piece,
        tag: piece.tag.trim(),
        customTitle: piece.customTitle.trim(),
        customDescription: piece.customDescription.trim(),
        customImageUrl: piece.customImageUrl.trim(),
        hotspotX: clampCoord(piece.hotspotX),
        hotspotY: clampCoord(piece.hotspotY),
      })),
    };

    try {
      const res = await fetch('/api/admin/content', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          key: 'shop_the_look',
          title: 'Shop the Look & Bundle',
          body: sanitizedPayload,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to save Shop the Look configuration.');
        return;
      }
      setConfig(sanitizedPayload);
      setFeedback('Shop the Look & Bundle settings saved and published to storefront.');
      if (Array.isArray(data.blocks)) {
        onSaved(data.blocks);
      }
    } catch {
      setError('Network error while saving Shop the Look settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="stl-editor">
      {error && <div className="alert alert-danger">{error}</div>}
      {feedback && <div className="alert alert-success">{feedback}</div>}

      {/* Section 1: Spotlight & Bundle Settings */}
      <div className="surface-card stl-card">
        <div className="stl-card-header">
          <div>
            <div className="eyebrow">Section 1 · Homepage Spotlight &amp; Offer</div>
            <h2 className="font-display stl-card-title">Spotlight &amp; Bundle Settings</h2>
          </div>
          <label className="stl-checkbox-row stl-toggle-pill">
            <input
              type="checkbox"
              checked={config.enabled}
              onChange={(e) => updateConfigField('enabled', e.target.checked)}
            />
            <span>Show &ldquo;Shop the Look&rdquo; Spotlight on Homepage</span>
          </label>
        </div>

        <div className="stl-settings-grid">
          <div className="form-group">
            <label className="form-label" htmlFor="stl-eyebrow">
              Eyebrow
            </label>
            <input
              id="stl-eyebrow"
              className="form-input"
              value={config.eyebrow}
              onChange={(e) => updateConfigField('eyebrow', e.target.value)}
              placeholder="Signature Ensemble"
            />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="stl-heading">
              Heading
            </label>
            <input
              id="stl-heading"
              className="form-input"
              value={config.heading}
              onChange={(e) => updateConfigField('heading', e.target.value)}
              placeholder="Shop the Look"
            />
          </div>

          <div className="form-group stl-span-full">
            <label className="form-label" htmlFor="stl-description">
              Description
            </label>
            <textarea
              id="stl-description"
              className="form-textarea"
              style={{ minHeight: 72 }}
              value={config.description}
              onChange={(e) => updateConfigField('description', e.target.value)}
              placeholder="Describe the curated lookbook ensemble..."
            />
          </div>

          <div className="form-group stl-span-full">
            <AdminImageUploader
              label="Main Lookbook Image"
              value={config.mainImageUrl}
              onChange={(url) => updateConfigField('mainImageUrl', url)}
              previewAspect="portrait"
              hint="Upload the main Lookbook photo from your computer · Updates the hotspot preview immediately"
            />
          </div>
        </div>

        <hr className="stl-section-divider" />

        <div className="stl-subsection-heading">Bundle Card &amp; Auto-Coupon Settings</div>

        <div className="stl-settings-grid">
          <div className="form-group">
            <label className="form-label" htmlFor="stl-bundle-eyebrow">
              Bundle Eyebrow
            </label>
            <input
              id="stl-bundle-eyebrow"
              className="form-input"
              value={config.bundleEyebrow}
              onChange={(e) => updateConfigField('bundleEyebrow', e.target.value)}
              placeholder="Complete Look Bundle"
            />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="stl-bundle-title">
              Bundle Headline
            </label>
            <input
              id="stl-bundle-title"
              className="form-input"
              value={config.bundleTitle}
              onChange={(e) => updateConfigField('bundleTitle', e.target.value)}
              placeholder="Own the Full Winter Look"
            />
          </div>

          <div className="form-group stl-span-full">
            <label className="form-label" htmlFor="stl-bundle-subtitle">
              Bundle Subtitle
            </label>
            <input
              id="stl-bundle-subtitle"
              className="form-input"
              value={config.bundleSubtitle}
              onChange={(e) => updateConfigField('bundleSubtitle', e.target.value)}
              placeholder="Add all curated pieces to bag in one click and save automatically."
            />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="stl-bundle-discount">
              Bundle Savings Display (₹)
            </label>
            <input
              id="stl-bundle-discount"
              type="number"
              min={0}
              step={1}
              className="form-input"
              value={config.bundleDiscountAmount}
              onChange={(e) =>
                updateConfigField('bundleDiscountAmount', Math.max(0, Number(e.target.value) || 0))
              }
            />
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="stl-bundle-coupon">
              Auto-Apply Coupon Code
            </label>
            <input
              id="stl-bundle-coupon"
              className="form-input"
              value={config.bundleCouponCode}
              onChange={(e) => updateConfigField('bundleCouponCode', e.target.value.toUpperCase())}
              placeholder="WINTER200"
            />
          </div>

          <div className="form-group stl-span-full">
            <label className="form-label" htmlFor="stl-bundle-cta">
              Bundle CTA Button Label
            </label>
            <input
              id="stl-bundle-cta"
              className="form-input"
              value={config.bundleCtaLabel}
              onChange={(e) => updateConfigField('bundleCtaLabel', e.target.value)}
              placeholder="Add Full Look to Bag"
            />
          </div>
        </div>
      </div>

      {/* Section 2: Interactive Hotspot Placement Preview + Piece List */}
      <div className="stl-editor-grid">
        {/* Left: Live Lookbook Hotspot Preview */}
        <div className="surface-card stl-preview-card">
          <div className="stl-card-header" style={{ marginBottom: 4 }}>
            <div>
              <div className="eyebrow">Section 2 · Interactive Placement</div>
              <h2 className="font-display stl-card-title">Hotspot Placement Preview</h2>
            </div>
            {selectedPiece && (
              <span className="badge badge-gold">
                Pin #{selectedIndex + 1} · {clampCoord(selectedPiece.hotspotX)}%,{' '}
                {clampCoord(selectedPiece.hotspotY)}%
              </span>
            )}
          </div>

          <p className="stl-preview-hint">
            Select a piece, then click anywhere on the photo to move its hotspot pin.
          </p>

          <div
            className="stl-preview-stage"
            onClick={handleStageClick}
            role="presentation"
          >
            {config.mainImageUrl ? (
              <img
                src={config.mainImageUrl}
                alt={config.heading || 'Shop the Look preview'}
                className="stl-preview-img"
                draggable={false}
              />
            ) : (
              <div className="stl-preview-empty">
                Select or enter a Main Lookbook Image URL above to preview hotspots.
              </div>
            )}

            {config.pieces.map((piece, idx) => {
              const isSelected = piece.id === selectedPieceId;
              const linked = productBySlug.get(piece.productSlug);
              const pinLabel =
                piece.customTitle || linked?.title || piece.tag || `Piece ${idx + 1}`;
              return (
                <button
                  key={piece.id}
                  type="button"
                  className={`stl-preview-pin ${isSelected ? 'active' : ''}`}
                  style={{
                    left: `${clampCoord(piece.hotspotX)}%`,
                    top: `${clampCoord(piece.hotspotY)}%`,
                  }}
                  aria-label={`Select piece ${idx + 1}: ${pinLabel}`}
                  aria-pressed={isSelected}
                  title={`#${idx + 1} ${pinLabel} (${clampCoord(piece.hotspotX)}%, ${clampCoord(piece.hotspotY)}%)`}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedPieceId(piece.id);
                  }}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>

          <div className="stl-preview-footer">
            <span>
              {selectedPiece ? (
                <>
                  Active pin: <strong>#{selectedIndex + 1}</strong>{' '}
                  {selectedPiece.tag || 'Untitled Piece'}
                </>
              ) : (
                'Add or select a piece to place its hotspot pin.'
              )}
            </span>
            <span className="badge badge-neutral">
              {bundlePieces.length} of {config.pieces.length} in bundle
            </span>
          </div>
        </div>

        {/* Right: Piece List & Selected Piece Editor */}
        <div className="stl-sidebar-col">
          {/* Piece List Card */}
          <div className="surface-card stl-card">
            <div className="stl-card-header">
              <h2 className="font-display stl-card-title">
                Pieces ({config.pieces.length})
              </h2>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleAddPiece}
              >
                + Add Piece
              </button>
            </div>

            {config.pieces.length === 0 ? (
              <div className="alert alert-info">
                No pieces added yet. Click <strong>+ Add Piece</strong> to link products and drop
                hotspot pins on the lookbook photo.
              </div>
            ) : (
              <div className="stl-piece-list">
                {config.pieces.map((piece, idx) => {
                  const isSelected = piece.id === selectedPieceId;
                  const linked = productBySlug.get(piece.productSlug);
                  const displayName =
                    piece.customTitle ||
                    linked?.title ||
                    piece.productSlug ||
                    'Unlinked product';

                  return (
                    <div
                      key={piece.id}
                      className={`stl-piece-row ${isSelected ? 'active' : ''}`}
                      onClick={() => setSelectedPieceId(piece.id)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedPieceId(piece.id);
                        }
                      }}
                    >
                      <div className="stl-piece-row-main">
                        <span className={`stl-piece-num ${isSelected ? 'active' : ''}`}>
                          #{idx + 1}
                        </span>
                        <div className="stl-piece-meta">
                          <div className="stl-piece-tag-line">
                            <span className="stl-piece-tag">
                              {piece.tag || `Piece ${idx + 1}`}
                            </span>
                            {piece.includeInBundle && (
                              <span className="badge badge-gold">Bundle</span>
                            )}
                          </div>
                          <div className="stl-piece-product">{displayName}</div>
                        </div>
                      </div>

                      <div
                        className="stl-piece-actions"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm stl-icon-btn"
                          disabled={idx === 0}
                          onClick={() => handleMovePiece(idx, -1)}
                          aria-label={`Move piece ${idx + 1} up`}
                          title="Move Up"
                        >
                          Up
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm stl-icon-btn"
                          disabled={idx === config.pieces.length - 1}
                          onClick={() => handleMovePiece(idx, 1)}
                          aria-label={`Move piece ${idx + 1} down`}
                          title="Move Down"
                        >
                          Down
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm stl-icon-btn stl-remove-btn"
                          onClick={() => handleRemovePiece(piece.id)}
                          aria-label={`Remove piece ${idx + 1}`}
                          title="Remove Piece"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Selected Piece Editor Card */}
          <div className="surface-card stl-card">
            {selectedPiece ? (
              <>
                <div className="stl-piece-editor-header">
                  <div>
                    <div className="eyebrow">Selected Piece #{selectedIndex + 1}</div>
                    <h3 className="font-display stl-card-title">
                      {selectedPiece.tag || `Piece #${selectedIndex + 1}`}
                    </h3>
                  </div>
                  {(selectedPiece.customImageUrl || selectedLinkedProduct?.imageUrl) && (
                    <img
                      src={selectedPiece.customImageUrl || selectedLinkedProduct?.imageUrl || ''}
                      alt={selectedLinkedProduct?.title || selectedPiece.tag}
                      className="stl-piece-thumb"
                    />
                  )}
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="stl-piece-product">
                    Linked Product
                  </label>
                  <select
                    id="stl-piece-product"
                    className="form-select"
                    value={selectedPiece.productSlug}
                    onChange={(e) => updateSelectedPiece({ productSlug: e.target.value })}
                  >
                    {catalogProducts.length === 0 && (
                      <option value="">No catalog products loaded</option>
                    )}
                    {selectedPiece.productSlug &&
                      !productBySlug.has(selectedPiece.productSlug) && (
                        <option value={selectedPiece.productSlug}>
                          {selectedPiece.productSlug} (not in catalog)
                        </option>
                      )}
                    {catalogProducts.map((product) => (
                      <option key={product.id} value={product.slug}>
                        {product.title} — {product.category} ({formatInr(product.minPrice)})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="stl-piece-tag">
                    Piece Label / Tag
                  </label>
                  <input
                    id="stl-piece-tag"
                    className="form-input"
                    value={selectedPiece.tag}
                    onChange={(e) => updateSelectedPiece({ tag: e.target.value })}
                    placeholder="Piece 1 · Centerpiece"
                  />
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="stl-piece-title">
                    Custom Title Override (optional)
                  </label>
                  <input
                    id="stl-piece-title"
                    className="form-input"
                    value={selectedPiece.customTitle}
                    onChange={(e) => updateSelectedPiece({ customTitle: e.target.value })}
                    placeholder={selectedLinkedProduct?.title || 'Leave empty to use linked product title'}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="stl-piece-desc">
                    Custom Description Override (optional)
                  </label>
                  <textarea
                    id="stl-piece-desc"
                    className="form-textarea"
                    style={{ minHeight: 72 }}
                    value={selectedPiece.customDescription}
                    onChange={(e) => updateSelectedPiece({ customDescription: e.target.value })}
                    placeholder={
                      selectedLinkedProduct?.subtitle ||
                      'Leave empty to use linked product subtitle'
                    }
                  />
                </div>

                <div className="form-group">
                  <AdminImageUploader
                    label="Custom Image Override (optional)"
                    value={selectedPiece.customImageUrl}
                    onChange={(url) => updateSelectedPiece({ customImageUrl: url })}
                    allowClear
                    clearLabel="Use linked product photo"
                    compact
                    previewAspect="portrait"
                    emptyPlaceholder="Using linked product photo"
                    hint="Upload a custom photo for this piece · PNG, JPG, WebP, GIF, AVIF · Max 8 MB"
                  />
                </div>

                <div className="stl-coords-grid">
                  <div className="form-group">
                    <label className="form-label" htmlFor="stl-piece-x">
                      Hotspot X (%)
                    </label>
                    <input
                      id="stl-piece-x"
                      type="number"
                      min={5}
                      max={95}
                      className="form-input"
                      value={selectedPiece.hotspotX}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        if (Number.isFinite(val)) {
                          updateSelectedPiece({ hotspotX: Math.min(95, Math.max(0, Math.round(val))) });
                        }
                      }}
                      onBlur={() =>
                        updateSelectedPiece({ hotspotX: clampCoord(selectedPiece.hotspotX) })
                      }
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label" htmlFor="stl-piece-y">
                      Hotspot Y (%)
                    </label>
                    <input
                      id="stl-piece-y"
                      type="number"
                      min={5}
                      max={95}
                      className="form-input"
                      value={selectedPiece.hotspotY}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        if (Number.isFinite(val)) {
                          updateSelectedPiece({ hotspotY: Math.min(95, Math.max(0, Math.round(val))) });
                        }
                      }}
                      onBlur={() =>
                        updateSelectedPiece({ hotspotY: clampCoord(selectedPiece.hotspotY) })
                      }
                    />
                  </div>
                </div>

                <label className="stl-checkbox-row">
                  <input
                    type="checkbox"
                    checked={selectedPiece.includeInBundle}
                    onChange={(e) => updateSelectedPiece({ includeInBundle: e.target.checked })}
                  />
                  <span>Include this piece in &ldquo;Add Full Look&rdquo; Bundle</span>
                </label>
              </>
            ) : (
              <div className="form-help">
                Select a piece from the list above (or click <strong>+ Add Piece</strong>) to edit
                its linked product, copy overrides, and hotspot coordinates.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Save Footer Bar */}
      <div className="surface-card stl-save-bar">
        <div className="stl-save-summary">
          <strong>
            {bundlePieces.length} bundle {bundlePieces.length === 1 ? 'piece' : 'pieces'}
          </strong>
          {bundleBaseTotal > 0 && (
            <span>
              {' '}
              · Est. bundle value {formatInr(bundleBaseTotal)}
              {config.bundleDiscountAmount > 0
                ? ` → ${formatInr(Math.max(0, bundleBaseTotal - config.bundleDiscountAmount))} (Save ${formatInr(config.bundleDiscountAmount)})`
                : ''}
            </span>
          )}
          {config.bundleCouponCode && (
            <span className="badge badge-gold" style={{ marginLeft: 8 }}>
              Code: {config.bundleCouponCode}
            </span>
          )}
        </div>

        <button type="submit" className="btn btn-primary" disabled={saving}>
          {saving ? 'Saving...' : 'Save Shop the Look & Bundle'}
        </button>
      </div>
    </form>
  );
}
