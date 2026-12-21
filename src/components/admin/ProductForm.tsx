'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AVAILABLE_LOCAL_IMAGES,
  CATEGORY_SWATCHES,
  PRODUCT_CATEGORIES,
} from '@/components/admin/admin-utils';
import { AdminImageUploader } from '@/components/admin/AdminImageUploader';
import type {
  GstRate,
  ProductCategory,
  ProductImageRow,
  ProductRow,
  ProductStatus,
  StitchType,
  VariantRow,
} from '@/types/domain';

interface ProductFormProps {
  mode: 'create' | 'edit';
  initialProduct?: ProductRow & {
    images: ProductImageRow[];
    variants: VariantRow[];
  };
  readOnly?: boolean;
}

interface ImageDraft {
  clientId: string;
  url: string;
  altText: string;
  sortOrder: number;
  isPrimary: boolean;
}

let imageDraftSeq = 0;
function nextImageDraftId(): string {
  imageDraftSeq += 1;
  return `img-${imageDraftSeq}`;
}

interface VariantDraft {
  id?: number;
  size: string;
  sku: string;
  price: number;
  mrp: number;
  stock: number;
  lowStockThreshold: number;
  isActive: boolean;
}

export function ProductForm({ mode, initialProduct, readOnly = false }: ProductFormProps) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [title, setTitle] = useState(initialProduct?.title ?? '');
  const [slug, setSlug] = useState(initialProduct?.slug ?? '');
  const [subtitle, setSubtitle] = useState(initialProduct?.subtitle ?? '');
  const [description, setDescription] = useState(
    initialProduct?.description ??
      'Designed in the Pakistani style · Made in India. Crafted with quality natural fabrics and delicate embroidery.'
  );
  const [category, setCategory] = useState<ProductCategory>(
    initialProduct?.category ?? 'Winter Khaddar'
  );
  const [fabric, setFabric] = useState(initialProduct?.fabric ?? 'Khaddar');
  const [stitchType, setStitchType] = useState<StitchType>(
    initialProduct?.stitch_type ?? 'Stitched'
  );
  const [pieces, setPieces] = useState(
    initialProduct?.pieces ?? '3 pc (kurta, trouser, dupatta)'
  );
  const [work, setWork] = useState(initialProduct?.work ?? 'Resham & Zari Embroidery');
  const [colour, setColour] = useState(initialProduct?.colour ?? 'Maroon');
  const [swatchHex, setSwatchHex] = useState(initialProduct?.swatch_hex ?? '#EFE0CE');
  const [careInstructions, setCareInstructions] = useState(
    initialProduct?.care_instructions ?? 'Dry clean recommended for first wash.'
  );
  const [countryOfOrigin, setCountryOfOrigin] = useState(
    initialProduct?.country_of_origin ?? 'India'
  );
  const [originStatement, setOriginStatement] = useState(
    initialProduct?.origin_statement ?? 'Designed in the Pakistani style · Made in India'
  );
  const [hsnCode, setHsnCode] = useState(initialProduct?.hsn_code ?? '6204');
  const [gstRate, setGstRate] = useState<GstRate>(initialProduct?.gst_rate ?? 12);
  const [status, setStatus] = useState<ProductStatus>(initialProduct?.status ?? 'live');
  const [isNewArrival, setIsNewArrival] = useState(
    Boolean(initialProduct?.is_new_arrival)
  );
  const [isBestSeller, setIsBestSeller] = useState(
    Boolean(initialProduct?.is_best_seller)
  );
  const [isFeatured, setIsFeatured] = useState(Boolean(initialProduct?.is_featured));
  const [videoUrl, setVideoUrl] = useState(initialProduct?.video_url ?? '');
  const [seoTitle, setSeoTitle] = useState(initialProduct?.seo_title ?? '');
  const [seoDescription, setSeoDescription] = useState(
    initialProduct?.seo_description ?? ''
  );

  const [usingDefaultPlaceholder, setUsingDefaultPlaceholder] = useState(
    () => mode === 'create' && !initialProduct?.images?.length
  );

  const [images, setImages] = useState<ImageDraft[]>(() => {
    if (initialProduct?.images?.length) {
      return initialProduct.images.map((img, i) => ({
        clientId: nextImageDraftId(),
        url: img.url,
        altText: img.alt_text,
        sortOrder: img.sort_order ?? i,
        isPrimary: Boolean(img.is_primary),
      }));
    }
    return [
      {
        clientId: nextImageDraftId(),
        url: '/images/noor-khaddar.webp',
        altText: 'ALNOOR Suit Front View',
        sortOrder: 0,
        isPrimary: true,
      },
    ];
  });

  const handleUploadedProductImages = (urls: string[]) => {
    if (urls.length === 0) return;
    const baseAlt = title.trim() || 'ALNOOR Product Photo';
    setImages((prev) => {
      const startList = usingDefaultPlaceholder ? [] : prev;
      const hasPrimary = startList.some((item) => item.isPrimary);
      const added: ImageDraft[] = urls.map((url, idx) => ({
        clientId: nextImageDraftId(),
        url,
        altText: `${baseAlt}${startList.length + idx > 0 ? ` – View ${startList.length + idx + 1}` : ''}`,
        sortOrder: startList.length + idx,
        isPrimary: !hasPrimary && idx === 0,
      }));
      return [...startList, ...added].map((item, idx) => ({ ...item, sortOrder: idx }));
    });
    setUsingDefaultPlaceholder(false);
  };

  const handleMoveImage = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    setImages((prev) => {
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next.map((item, i) => ({ ...item, sortOrder: i }));
    });
  };

  const [variants, setVariants] = useState<VariantDraft[]>(() => {
    if (initialProduct?.variants?.length) {
      return initialProduct.variants.map((v) => ({
        id: v.id,
        size: v.size,
        sku: v.sku,
        price: v.price,
        mrp: v.mrp,
        stock: v.stock,
        lowStockThreshold: v.low_stock_threshold,
        isActive: Boolean(v.is_active),
      }));
    }
    return [
      { size: 'S', sku: 'ALN-NEW-001-S', price: 2499, mrp: 3199, stock: 8, lowStockThreshold: 3, isActive: true },
      { size: 'M', sku: 'ALN-NEW-001-M', price: 2499, mrp: 3199, stock: 10, lowStockThreshold: 3, isActive: true },
      { size: 'L', sku: 'ALN-NEW-001-L', price: 2499, mrp: 3199, stock: 10, lowStockThreshold: 3, isActive: true },
    ];
  });

  const handleCategoryChange = (nextCategory: ProductCategory) => {
    setCategory(nextCategory);
    setSwatchHex(CATEGORY_SWATCHES[nextCategory] || '#EFE0CE');
  };

  const applySizePreset = (preset: 'women_stitched' | 'unstitched' | 'free_size' | 'kids') => {
    const baseSku = (slug || title || 'ALN-NEW')
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 14);
    const samplePrice = variants[0]?.price ?? 2199;
    const sampleMrp = variants[0]?.mrp ?? 2799;

    const sizes =
      preset === 'women_stitched'
        ? ['S', 'M', 'L', 'XL', 'XXL']
        : preset === 'unstitched'
        ? ['Unstitched']
        : preset === 'free_size'
        ? ['Free Size']
        : ['4-5Y', '6-7Y', '8-9Y'];

    setVariants(
      sizes.map((size) => ({
        size,
        sku: `${baseSku}-${size.replace(/[^A-Z0-9]/gi, '').toUpperCase()}`,
        price: samplePrice,
        mrp: sampleMrp,
        stock: 10,
        lowStockThreshold: 3,
        isActive: true,
      }))
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) return;
    setSaving(true);
    setError(null);
    setSuccess(null);

    try {
      const primaryIdx = images.findIndex((img) => img.isPrimary);
      const effectivePrimaryIdx = primaryIdx >= 0 ? primaryIdx : 0;

      const payload = {
        ...(slug.trim() ? { slug: slug.trim() } : {}),
        title: title.trim(),
        subtitle: subtitle.trim(),
        description: description.trim(),
        category,
        fabric: fabric.trim(),
        stitchType,
        pieces: pieces.trim(),
        work: work.trim(),
        colour: colour.trim(),
        swatchHex: swatchHex.trim(),
        careInstructions: careInstructions.trim(),
        countryOfOrigin: countryOfOrigin.trim() || 'India',
        originStatement:
          originStatement.trim() || 'Designed in the Pakistani style · Made in India',
        hsnCode: hsnCode.trim() || '6204',
        gstRate,
        status,
        isNewArrival,
        isBestSeller,
        isFeatured,
        videoUrl: videoUrl.trim(),
        seoTitle: seoTitle.trim(),
        seoDescription: seoDescription.trim(),
        images: images.map((img, idx) => ({
          url: img.url.trim(),
          altText: img.altText.trim() || title.trim() || 'ALNOOR product',
          sortOrder: idx,
          isPrimary: idx === effectivePrimaryIdx,
        })),
        variants: variants.map((v) => ({
          ...(v.id ? { id: v.id } : {}),
          size: v.size.trim(),
          sku: v.sku.trim(),
          price: Number(v.price),
          mrp: Number(v.mrp),
          stock: Number(v.stock),
          lowStockThreshold: Number(v.lowStockThreshold),
          isActive: v.isActive,
        })),
      };

      const url =
        mode === 'create'
          ? '/api/admin/products'
          : `/api/admin/products/${initialProduct?.id}`;
      const res = await fetch(url, {
        method: mode === 'create' ? 'POST' : 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to save product');
        return;
      }

      if (mode === 'create') {
        router.push(`/admin/products/${data.product.id}`);
      } else {
        setSuccess('Product and variant matrix saved.');
      }
    } catch {
      setError('Network error while saving product');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 20 }}>
      {error && <div className="alert alert-danger">{error}</div>}
      {success && <div className="alert alert-success">{success}</div>}

      <div className="surface-card" style={{ display: 'grid', gap: 16 }}>
        <h3 className="font-display" style={{ fontSize: 24, color: 'var(--color-maroon)' }}>
          1. Product Identity & Compliance (India Origin)
        </h3>
        <div className="admin-grid-2">
          <div className="form-group">
            <label className="form-label">Product Title *</label>
            <input
              className="form-input"
              required
              disabled={readOnly}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Khaddar Embroidered Pakistani Style Suit – Noor"
            />
          </div>
          <div className="form-group">
            <label className="form-label">URL Slug (auto if blank on create)</label>
            <input
              className="form-input"
              disabled={readOnly}
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              placeholder="noor-khaddar-suit"
            />
          </div>
        </div>

        <div className="form-group">
          <label className="form-label">Subtitle</label>
          <input
            className="form-input"
            disabled={readOnly}
            value={subtitle}
            onChange={(e) => setSubtitle(e.target.value)}
            placeholder="Warm brushed winter khaddar with resham & zari neckline"
          />
        </div>

        <div className="form-group">
          <label className="form-label">Editorial Description *</label>
          <textarea
            className="form-textarea"
            required
            disabled={readOnly}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        <div className="admin-grid-2">
          <div className="form-group">
            <label className="form-label">Category *</label>
            <select
              className="form-select"
              disabled={readOnly}
              value={category}
              onChange={(e) => handleCategoryChange(e.target.value as ProductCategory)}
            >
              {PRODUCT_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Stitch Type *</label>
            <select
              className="form-select"
              disabled={readOnly}
              value={stitchType}
              onChange={(e) => setStitchType(e.target.value as StitchType)}
            >
              <option value="Stitched">Stitched</option>
              <option value="Unstitched">Unstitched</option>
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Fabric *</label>
            <input
              className="form-input"
              required
              disabled={readOnly}
              value={fabric}
              onChange={(e) => setFabric(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label className="form-label">Pieces *</label>
            <input
              className="form-input"
              required
              disabled={readOnly}
              value={pieces}
              onChange={(e) => setPieces(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label className="form-label">Embroidery / Work *</label>
            <input
              className="form-input"
              required
              disabled={readOnly}
              value={work}
              onChange={(e) => setWork(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label className="form-label">Colour & Card Swatch Hex *</label>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                className="form-input"
                required
                disabled={readOnly}
                value={colour}
                onChange={(e) => setColour(e.target.value)}
                placeholder="Maroon"
              />
              <input
                className="form-input"
                style={{ width: 130 }}
                required
                disabled={readOnly}
                value={swatchHex}
                onChange={(e) => setSwatchHex(e.target.value)}
              />
            </div>
          </div>
        </div>

        <div className="admin-grid-2">
          <div className="form-group">
            <label className="form-label">Origin Statement (Compliance) *</label>
            <input
              className="form-input"
              required
              disabled={readOnly}
              value={originStatement}
              onChange={(e) => setOriginStatement(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label className="form-label">Country of Origin *</label>
            <input
              className="form-input"
              required
              disabled={readOnly}
              value={countryOfOrigin}
              onChange={(e) => setCountryOfOrigin(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label className="form-label">HSN Code *</label>
            <input
              className="form-input"
              required
              disabled={readOnly}
              value={hsnCode}
              onChange={(e) => setHsnCode(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label className="form-label">GST Rate (%) *</label>
            <select
              className="form-select"
              disabled={readOnly}
              value={gstRate}
              onChange={(e) => setGstRate(Number(e.target.value) as GstRate)}
            >
              <option value={0}>0%</option>
              <option value={5}>5% (Apparel ≤ ₹1,000)</option>
              <option value={12}>12% (Apparel &gt; ₹1,000)</option>
              <option value={18}>18%</option>
            </select>
          </div>
        </div>

        <div className="form-group">
          <label className="form-label">Care Instructions *</label>
          <input
            className="form-input"
            required
            disabled={readOnly}
            value={careInstructions}
            onChange={(e) => setCareInstructions(e.target.value)}
          />
        </div>

        <div className="admin-grid-2">
          <div className="form-group">
            <label className="form-label">Status</label>
            <select
              className="form-select"
              disabled={readOnly}
              value={status}
              onChange={(e) => setStatus(e.target.value as ProductStatus)}
            >
              <option value="live">Live (Visible on Storefront)</option>
              <option value="draft">Draft (Hidden)</option>
              <option value="archived">Archived</option>
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Merchandising Flags</label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, paddingTop: 10 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 14 }}>
                <input
                  type="checkbox"
                  disabled={readOnly}
                  checked={isNewArrival}
                  onChange={(e) => setIsNewArrival(e.target.checked)}
                />
                New Arrival
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 14 }}>
                <input
                  type="checkbox"
                  disabled={readOnly}
                  checked={isBestSeller}
                  onChange={(e) => setIsBestSeller(e.target.checked)}
                />
                Best Seller
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 14 }}>
                <input
                  type="checkbox"
                  disabled={readOnly}
                  checked={isFeatured}
                  onChange={(e) => setIsFeatured(e.target.checked)}
                />
                Featured Home
              </label>
            </div>
          </div>
        </div>
      </div>

      {/* Section 2: Images */}
      <div className="surface-card" style={{ display: 'grid', gap: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <h3 className="font-display" style={{ fontSize: 24, color: 'var(--color-maroon)' }}>
            2. Product Gallery ({images.length})
          </h3>
          {!readOnly && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                setUsingDefaultPlaceholder(false);
                setImages((prev) => [
                  ...prev,
                  {
                    clientId: nextImageDraftId(),
                    url: '/images/noor-khaddar.webp',
                    altText: title || 'ALNOOR Detail View',
                    sortOrder: prev.length,
                    isPrimary: prev.length === 0,
                  },
                ]);
              }}
            >
              + Add Local Preset Row
            </button>
          )}
        </div>

        {!readOnly && (
          <AdminImageUploader
            multiple
            onUploadMultiple={handleUploadedProductImages}
            hint="Upload one or multiple photos directly from your computer · PNG, JPG, WebP, GIF, AVIF · Max 8 MB each"
          />
        )}

        <div className="admin-gallery-list">
          {images.map((img, idx) => {
            const isLocalPreset = AVAILABLE_LOCAL_IMAGES.includes(img.url);
            return (
              <div key={img.clientId} className="admin-gallery-row">
                <img
                  src={img.url}
                  alt={img.altText || `Product photo ${idx + 1}`}
                  className="admin-gallery-thumb"
                />
                <div className="admin-gallery-fields">
                  <div className="admin-gallery-url-row">
                    {img.url.startsWith('/api/uploads/') ? (
                      <span className="badge badge-success">Uploaded</span>
                    ) : isLocalPreset ? (
                      <span className="badge badge-neutral">Preset</span>
                    ) : (
                      <span className="badge badge-gold">Custom URL</span>
                    )}
                    <input
                      className="form-input"
                      disabled={readOnly}
                      value={img.url}
                      placeholder="/api/uploads/... or /images/..."
                      onChange={(e) => {
                        setUsingDefaultPlaceholder(false);
                        const val = e.target.value;
                        setImages((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, url: val } : item))
                        );
                      }}
                    />
                  </div>
                  <div className="admin-gallery-meta-row">
                    <input
                      className="form-input"
                      disabled={readOnly}
                      value={img.altText}
                      placeholder="Alt text (e.g. Noor Khaddar Front View)"
                      onChange={(e) => {
                        setUsingDefaultPlaceholder(false);
                        setImages((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, altText: e.target.value } : item
                          )
                        );
                      }}
                    />
                    {!readOnly && (
                      <select
                        className="form-select admin-gallery-preset-select"
                        aria-label={`Choose preset for photo ${idx + 1}`}
                        value={isLocalPreset ? img.url : ''}
                        onChange={(e) => {
                          if (!e.target.value) return;
                          setUsingDefaultPlaceholder(false);
                          const val = e.target.value;
                          setImages((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, url: val } : item))
                          );
                        }}
                      >
                        <option value="">Swap with preset...</option>
                        {AVAILABLE_LOCAL_IMAGES.map((path) => (
                          <option key={path} value={path}>
                            {path}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                </div>
                <div className="admin-gallery-actions">
                  <label className="admin-gallery-primary-toggle">
                    <input
                      type="radio"
                      name="primaryImage"
                      disabled={readOnly}
                      checked={img.isPrimary}
                      onChange={() =>
                        setImages((prev) =>
                          prev.map((item, i) => ({ ...item, isPrimary: i === idx }))
                        )
                      }
                    />
                    <span>Primary</span>
                  </label>
                  {!readOnly && (
                    <div className="admin-gallery-order-btns">
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm stl-icon-btn"
                        disabled={idx === 0}
                        onClick={() => handleMoveImage(idx, -1)}
                        aria-label={`Move image ${idx + 1} up`}
                        title="Move Up"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm stl-icon-btn"
                        disabled={idx === images.length - 1}
                        onClick={() => handleMoveImage(idx, 1)}
                        aria-label={`Move image ${idx + 1} down`}
                        title="Move Down"
                      >
                        ↓
                      </button>
                      {images.length > 1 && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm stl-icon-btn stl-remove-btn"
                          onClick={() => {
                            setUsingDefaultPlaceholder(false);
                            setImages((prev) => {
                              const next = prev.filter((_, i) => i !== idx);
                              if (next.length > 0 && !next.some((item) => item.isPrimary)) {
                                return next.map((item, i) => ({
                                  ...item,
                                  sortOrder: i,
                                  isPrimary: i === 0,
                                }));
                              }
                              return next.map((item, i) => ({ ...item, sortOrder: i }));
                            });
                          }}
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Section 3: Variant Matrix */}
      <div className="surface-card" style={{ display: 'grid', gap: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <h3 className="font-display" style={{ fontSize: 24, color: 'var(--color-maroon)' }}>
            3. Variant Matrix (Sizes, SKUs, Pricing & Stock)
          </h3>
          {!readOnly && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => applySizePreset('women_stitched')}
              >
                Preset: S–XXL
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => applySizePreset('unstitched')}
              >
                Preset: Unstitched
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => applySizePreset('free_size')}
              >
                Preset: Free Size
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() =>
                  setVariants((prev) => [
                    ...prev,
                    {
                      size: 'XL',
                      sku: `ALN-SKU-${Date.now().toString().slice(-4)}`,
                      price: prev[0]?.price ?? 1999,
                      mrp: prev[0]?.mrp ?? 2599,
                      stock: 5,
                      lowStockThreshold: 3,
                      isActive: true,
                    },
                  ])
                }
              >
                + Add Variant Row
              </button>
            </div>
          )}
        </div>

        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Size</th>
                <th>SKU</th>
                <th>Selling Price (₹)</th>
                <th>MRP (₹)</th>
                <th>Stock</th>
                <th>Low Alert</th>
                <th>Active</th>
                {!readOnly && <th></th>}
              </tr>
            </thead>
            <tbody>
              {variants.map((v, idx) => (
                <tr key={idx}>
                  <td>
                    <input
                      className="form-input"
                      style={{ minWidth: 96 }}
                      disabled={readOnly}
                      value={v.size}
                      onChange={(e) =>
                        setVariants((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, size: e.target.value } : row))
                        )
                      }
                    />
                  </td>
                  <td>
                    <input
                      className="form-input"
                      style={{ minWidth: 150 }}
                      disabled={readOnly}
                      value={v.sku}
                      onChange={(e) =>
                        setVariants((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, sku: e.target.value } : row))
                        )
                      }
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      min={0}
                      className="form-input"
                      style={{ width: 105 }}
                      disabled={readOnly}
                      value={v.price}
                      onChange={(e) =>
                        setVariants((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, price: Number(e.target.value) } : row
                          )
                        )
                      }
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      min={0}
                      className="form-input"
                      style={{ width: 105 }}
                      disabled={readOnly}
                      value={v.mrp}
                      onChange={(e) =>
                        setVariants((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, mrp: Number(e.target.value) } : row
                          )
                        )
                      }
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      min={0}
                      className="form-input"
                      style={{ width: 85 }}
                      disabled={readOnly}
                      value={v.stock}
                      onChange={(e) =>
                        setVariants((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, stock: Number(e.target.value) } : row
                          )
                        )
                      }
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      min={0}
                      className="form-input"
                      style={{ width: 80 }}
                      disabled={readOnly}
                      value={v.lowStockThreshold}
                      onChange={(e) =>
                        setVariants((prev) =>
                          prev.map((row, i) =>
                            i === idx
                              ? { ...row, lowStockThreshold: Number(e.target.value) }
                              : row
                          )
                        )
                      }
                    />
                  </td>
                  <td>
                    <input
                      type="checkbox"
                      disabled={readOnly}
                      checked={v.isActive}
                      onChange={(e) =>
                        setVariants((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, isActive: e.target.checked } : row
                          )
                        )
                      }
                    />
                  </td>
                  {!readOnly && (
                    <td>
                      {variants.length > 1 && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={() =>
                            setVariants((prev) => prev.filter((_, i) => i !== idx))
                          }
                        >
                          Remove
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Section 4: SEO & Video */}
      <div className="surface-card" style={{ display: 'grid', gap: 14 }}>
        <h3 className="font-display" style={{ fontSize: 24, color: 'var(--color-maroon)' }}>
          4. Media & SEO Metadata
        </h3>
        <div className="admin-grid-2">
          <div className="form-group">
            <label className="form-label">Lookbook Video URL (optional)</label>
            <input
              className="form-input"
              disabled={readOnly}
              value={videoUrl}
              onChange={(e) => setVideoUrl(e.target.value)}
            />
          </div>
          <div className="form-group">
            <label className="form-label">SEO Title</label>
            <input
              className="form-input"
              disabled={readOnly}
              value={seoTitle}
              onChange={(e) => setSeoTitle(e.target.value)}
            />
          </div>
        </div>
        <div className="form-group">
          <label className="form-label">SEO Meta Description</label>
          <input
            className="form-input"
            disabled={readOnly}
            value={seoDescription}
            onChange={(e) => setSeoDescription(e.target.value)}
          />
        </div>
      </div>

      {!readOnly && (
        <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => router.push('/admin/products')}
          >
            Back to Products
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving
              ? 'Saving...'
              : mode === 'create'
              ? 'Create Product'
              : 'Save Product Changes'}
          </button>
        </div>
      )}
    </form>
  );
}
