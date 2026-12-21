'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import type { HydratedShopTheLook } from '@/lib/shop-the-look';
import { emitCartUpdated } from '@/components/storefront/storefront-events';

export interface ShopTheLookSpotlightProps {
  shopTheLook: HydratedShopTheLook;
}

function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export function ShopTheLookSpotlight({
  shopTheLook,
}: ShopTheLookSpotlightProps) {
  const { config, pieces } = shopTheLook;
  const [activePieceId, setActivePieceId] = useState<string>(
    pieces[0]?.id ?? ''
  );
  const [addingPieceId, setAddingPieceId] = useState<string | null>(null);
  const [addingBundle, setAddingBundle] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const activePiece = useMemo(() => {
    if (!pieces || pieces.length === 0) return null;
    return pieces.find((p) => p.id === activePieceId) ?? pieces[0];
  }, [pieces, activePieceId]);

  const bundlePieces = useMemo(
    () => (pieces ?? []).filter((p) => p.includeInBundle),
    [pieces]
  );

  const purchasableBundlePieces = useMemo(
    () =>
      bundlePieces.filter((p) => p.inStock && p.defaultVariantId != null),
    [bundlePieces]
  );

  const bundleRawTotal = useMemo(
    () => bundlePieces.reduce((sum, p) => sum + (p.price || 0), 0),
    [bundlePieces]
  );

  const bundleDiscount = Math.max(0, config?.bundleDiscountAmount || 0);
  const bundleFinalPrice = Math.max(0, bundleRawTotal - bundleDiscount);

  if (!config?.enabled || !pieces || pieces.length === 0 || !activePiece) {
    return null;
  }

  async function handleAddSinglePiece() {
    if (!activePiece) return;
    if (!activePiece.inStock || activePiece.defaultVariantId == null) {
      setStatusMessage({
        type: 'error',
        text: `${activePiece.resolvedTitle} is currently out of stock.`,
      });
      return;
    }

    setAddingPieceId(activePiece.id);
    setStatusMessage(null);
    try {
      const res = await fetch('/api/cart', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'add',
          variantId: activePiece.defaultVariantId,
          quantity: 1,
        }),
      });
      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as {
          error?: string;
        };
        setStatusMessage({
          type: 'error',
          text: errData.error || 'Could not add this piece to your bag.',
        });
        return;
      }

      setStatusMessage({
        type: 'success',
        text: `Added ${activePiece.resolvedTitle} to your bag.`,
      });
      emitCartUpdated({ openDrawer: true });
    } catch {
      setStatusMessage({
        type: 'error',
        text: 'Network error while adding item. Please try again.',
      });
    } finally {
      setAddingPieceId(null);
    }
  }

  async function handleAddFullLook() {
    if (purchasableBundlePieces.length === 0) {
      setStatusMessage({
        type: 'error',
        text: 'No in-stock bundle pieces are currently available.',
      });
      return;
    }

    setAddingBundle(true);
    setStatusMessage(null);

    let addedCount = 0;
    let firstError: string | null = null;

    try {
      for (const piece of purchasableBundlePieces) {
        const res = await fetch('/api/cart', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'add',
            variantId: piece.defaultVariantId,
            quantity: 1,
          }),
        });
        if (res.ok) {
          addedCount += 1;
        } else if (!firstError) {
          const errData = (await res.json().catch(() => ({}))) as {
            error?: string;
          };
          firstError = errData.error || `Could not add ${piece.resolvedTitle}.`;
        }
      }

      if (addedCount === 0) {
        setStatusMessage({
          type: 'error',
          text: firstError || 'Could not add the full look to your bag.',
        });
        return;
      }

      const couponCode = (config.bundleCouponCode || '').trim();
      let couponAppliedNote = '';

      if (couponCode) {
        const couponRes = await fetch('/api/cart', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'apply_coupon',
            couponCode,
          }),
        });
        if (couponRes.ok) {
          couponAppliedNote = ` Code ${couponCode} applied.`;
        }
      }

      setStatusMessage({
        type: 'success',
        text: `Added ${addedCount} ${addedCount === 1 ? 'piece' : 'pieces'} from the look to your bag.${couponAppliedNote}`,
      });
      emitCartUpdated({ openDrawer: true });
    } catch {
      setStatusMessage({
        type: 'error',
        text: 'Network error while adding the full look. Please try again.',
      });
    } finally {
      setAddingBundle(false);
    }
  }

  const activeIndex = pieces.findIndex((p) => p.id === activePiece.id);

  return (
    <section
      className="stl-section jali-bg-maroon"
      aria-labelledby="shop-the-look-heading"
      data-testid="shop-the-look-spotlight"
    >
      <div className="stl-inner">
        <div className="stl-grid">
          {/* Left Column: Arched Lookbook Portrait + Pulsing Gold Hotspots */}
          <div className="stl-media-col">
            <div className="stl-portrait-stage">
              <div className="stl-portrait-outline" aria-hidden="true" />
              <div className="stl-portrait-frame">
                <img
                  src={config.mainImageUrl || '/images/hero-winter.webp'}
                  alt={config.heading || 'ALNOOR Shop the Look ensemble'}
                  loading="eager"
                />
                {pieces.map((piece, idx) => {
                  const isActive = piece.id === activePiece.id;
                  const x = Math.min(92, Math.max(8, piece.hotspotX));
                  const y = Math.min(92, Math.max(8, piece.hotspotY));
                  return (
                    <button
                      key={piece.id}
                      type="button"
                      className={`stl-hotspot ${isActive ? 'active' : ''}`}
                      style={{ left: `${x}%`, top: `${y}%` }}
                      aria-label={`Select piece ${idx + 1}: ${piece.resolvedTitle}`}
                      aria-pressed={isActive}
                      data-testid={`stl-hotspot-${piece.id}`}
                      onClick={() => {
                        setActivePieceId(piece.id);
                        setStatusMessage(null);
                      }}
                    >
                      <span className="stl-hotspot-pulse" aria-hidden="true" />
                      <span className="stl-hotspot-num">{idx + 1}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Accessible Piece Selector Strip */}
            <div
              className="stl-piece-pills"
              role="group"
              aria-label="Pieces in this look"
            >
              {pieces.map((piece, idx) => {
                const isActive = piece.id === activePiece.id;
                const rawTag = piece.tag || piece.resolvedTitle;
                const shortLabel = rawTag.includes('·')
                  ? rawTag.split('·').slice(1).join('·').trim()
                  : rawTag;
                return (
                  <button
                    key={piece.id}
                    type="button"
                    className={`stl-piece-pill ${isActive ? 'active' : ''}`}
                    aria-pressed={isActive}
                    data-testid={`stl-pill-${piece.id}`}
                    onClick={() => {
                      setActivePieceId(piece.id);
                      setStatusMessage(null);
                    }}
                  >
                    <span className="stl-piece-pill-idx">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <span className="stl-piece-pill-tag">{shortLabel}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Column: Editorial Header, Active Piece Card, Bundle Builder */}
          <div className="stl-details-col">
            <div className="stl-intro">
              <p className="stl-eyebrow">
                {config.eyebrow || 'Shop the Look'}
              </p>
              <h2 id="shop-the-look-heading" className="stl-heading">
                {config.heading || 'The Winter Dawat Ensemble'}
              </h2>
              {config.description && (
                <p className="stl-desc">{config.description}</p>
              )}
            </div>

            {/* Active Piece Detail Card */}
            <div className="stl-piece-card" data-testid="stl-active-piece-card">
              <Link
                href={activePiece.productHref}
                className="stl-piece-thumb-link"
              >
                <img
                  src={activePiece.resolvedImageUrl || '/images/noor-khaddar.webp'}
                  alt={activePiece.resolvedTitle}
                  loading="eager"
                />
              </Link>

              <div className="stl-piece-body">
                <div className="stl-piece-top-row">
                  <span className="stl-piece-tag">
                    {activePiece.tag || `Piece ${activeIndex + 1}`}
                  </span>
                  {activePiece.defaultVariantSize && (
                    <span className="stl-piece-size">
                      {activePiece.defaultVariantSize}
                    </span>
                  )}
                </div>

                <h3 className="stl-piece-title">
                  <Link href={activePiece.productHref}>
                    {activePiece.resolvedTitle}
                  </Link>
                </h3>

                {activePiece.resolvedDescription && (
                  <p className="stl-piece-desc">
                    {activePiece.resolvedDescription}
                  </p>
                )}

                <div className="stl-piece-price-row">
                  <span className="stl-piece-price">
                    {formatInr(activePiece.price)}
                  </span>
                  {activePiece.mrp > activePiece.price && (
                    <span className="price-mrp">
                      {formatInr(activePiece.mrp)}
                    </span>
                  )}
                </div>

                <div className="stl-piece-actions">
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    data-testid="stl-add-piece-btn"
                    onClick={handleAddSinglePiece}
                    disabled={
                      addingPieceId === activePiece.id ||
                      addingBundle ||
                      !activePiece.inStock ||
                      activePiece.defaultVariantId == null
                    }
                  >
                    {addingPieceId === activePiece.id
                      ? 'Adding…'
                      : !activePiece.inStock
                        ? 'Sold Out'
                        : '+ Add to Bag'}
                  </button>
                  <Link
                    href={activePiece.productHref}
                    className="stl-piece-view-link"
                  >
                    View details →
                  </Link>
                </div>
              </div>
            </div>

            {/* Complete Ensemble Bundle Bar */}
            {bundlePieces.length > 0 && (
              <div className="stl-bundle-bar" data-testid="stl-bundle-bar">
                <div className="stl-bundle-info">
                  <p className="stl-bundle-eyebrow">
                    {config.bundleEyebrow ||
                      `Complete Ensemble · ${bundlePieces.length} Pieces`}
                  </p>
                  <h3 className="stl-bundle-title">
                    {config.bundleTitle || 'Shop the Complete Look'}
                  </h3>
                  {config.bundleSubtitle && (
                    <p className="stl-bundle-subtitle">
                      {config.bundleSubtitle}
                    </p>
                  )}
                  <div className="stl-bundle-included">
                    {bundlePieces.map((bp) => (
                      <span key={bp.id} className="stl-bundle-chip">
                        {bp.tag || bp.resolvedTitle}
                      </span>
                    ))}
                    {config.bundleCouponCode && (
                      <span className="stl-bundle-coupon-pill">
                        Code: {config.bundleCouponCode}
                      </span>
                    )}
                  </div>
                </div>

                <div className="stl-bundle-cta-col">
                  <div className="stl-bundle-pricing">
                    <span className="stl-bundle-final-price">
                      {formatInr(bundleFinalPrice)}
                    </span>
                    {bundleDiscount > 0 && bundleRawTotal > bundleFinalPrice && (
                      <span className="stl-bundle-raw-price">
                        {formatInr(bundleRawTotal)}
                      </span>
                    )}
                    {bundleDiscount > 0 && (
                      <span className="stl-bundle-save-badge">
                        Save {formatInr(bundleDiscount)}
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    className="btn stl-bundle-btn"
                    data-testid="stl-add-full-look"
                    onClick={handleAddFullLook}
                    disabled={addingBundle || purchasableBundlePieces.length === 0}
                  >
                    {addingBundle
                      ? 'Adding Full Look…'
                      : config.bundleCtaLabel || 'Add Full Look'}
                  </button>
                </div>
              </div>
            )}

            {statusMessage && (
              <div
                className={`stl-status ${statusMessage.type === 'error' ? 'stl-status-error' : 'stl-status-success'}`}
                role="status"
                aria-live="polite"
                data-testid="stl-status-message"
              >
                {statusMessage.text}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
