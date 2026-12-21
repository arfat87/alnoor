'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { buildProductOrderWhatsAppLink } from '@/lib/adapters/whatsapp';
import type {
  PincodeCheckResult,
  ProductWithDetails,
  ReviewRow,
} from '@/types/domain';
import { ProductCard } from './ProductCard';
import { emitCartUpdated, emitWishlistUpdated } from './storefront-events';

export interface ProductDetailClientProps {
  product: ProductWithDetails;
  reviews: ReviewRow[];
  ratingAvg: number;
  reviewCount: number;
  relatedProducts: ProductWithDetails[];
  whatsappNumber: string;
  initialWishlisted: boolean;
  wishlistedRelatedIds: number[];
}

function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

function categorySlug(category: string): string {
  switch (category) {
    case 'Winter Khaddar':
      return 'winter-khaddar';
    case 'Chiffon & Formals':
      return 'chiffon-formals';
    case 'Cotton & Lawn':
      return 'cotton-lawn';
    case 'Kurti Sets':
      return 'kurti-sets';
    case 'Shawls & Dupattas':
      return 'shawls-dupattas';
    case 'Men':
      return 'men';
    case 'Kids':
      return 'kids';
    default:
      return 'all';
  }
}

const SIZE_CHART_IN = [
  { size: 'S', bust: '36"', waist: '30"', hip: '39"', length: '44"' },
  { size: 'M', bust: '38"', waist: '32"', hip: '41"', length: '45"' },
  { size: 'L', bust: '40"', waist: '34"', hip: '43"', length: '45"' },
  { size: 'XL', bust: '42"', waist: '36"', hip: '45"', length: '46"' },
  { size: 'XXL', bust: '44"', waist: '38"', hip: '47"', length: '46"' },
];

const SIZE_CHART_CM = [
  { size: 'S', bust: '91 cm', waist: '76 cm', hip: '99 cm', length: '112 cm' },
  { size: 'M', bust: '97 cm', waist: '81 cm', hip: '104 cm', length: '114 cm' },
  { size: 'L', bust: '102 cm', waist: '86 cm', hip: '109 cm', length: '114 cm' },
  { size: 'XL', bust: '107 cm', waist: '91 cm', hip: '114 cm', length: '117 cm' },
  { size: 'XXL', bust: '112 cm', waist: '97 cm', hip: '119 cm', length: '117 cm' },
];

export function ProductDetailClient({
  product,
  reviews: initialReviews,
  ratingAvg,
  reviewCount,
  relatedProducts,
  whatsappNumber,
  initialWishlisted,
  wishlistedRelatedIds,
}: ProductDetailClientProps) {
  const router = useRouter();
  const images =
    product.images.length > 0
      ? product.images
      : [{ id: 0, product_id: product.id, url: '/images/noor-khaddar.webp', alt_text: product.title, sort_order: 0, is_primary: 1 }];

  const defaultVariant =
    product.variants.find((v) => v.stock > 0) ?? product.variants[0];

  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [showVideoMode, setShowVideoMode] = useState(false);
  const [selectedVariantId, setSelectedVariantId] = useState<number>(
    defaultVariant?.id ?? 0
  );
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false);
  const [sizeUnit, setSizeUnit] = useState<'in' | 'cm'>('in');

  // Pincode check state
  const [pincode, setPincode] = useState('');
  const [pincodeLoading, setPincodeLoading] = useState(false);
  const [pincodeResult, setPincodeResult] = useState<PincodeCheckResult | null>(null);
  const [pincodeError, setPincodeError] = useState('');

  // Cart & wishlist action state
  const [addingToCart, setAddingToCart] = useState(false);
  const [buyingNow, setBuyingNow] = useState(false);
  const [cartFeedback, setCartFeedback] = useState('');
  const [wishlisted, setWishlisted] = useState(initialWishlisted);
  const [wishlistBusy, setWishlistBusy] = useState(false);

  // Details tabs
  const [activeTab, setActiveTab] = useState<'details' | 'care' | 'shipping'>('details');

  // Reviews
  const [reviews] = useState<ReviewRow[]>(initialReviews);
  const [reviewerName, setReviewerName] = useState('');
  const [reviewerCity, setReviewerCity] = useState('');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewBody, setReviewBody] = useState('');
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [reviewFeedback, setReviewFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const selectedVariant = useMemo(
    () => product.variants.find((v) => v.id === selectedVariantId) ?? defaultVariant,
    [product.variants, selectedVariantId, defaultVariant]
  );

  const relatedWishlistSet = useMemo(
    () => new Set(wishlistedRelatedIds),
    [wishlistedRelatedIds]
  );

  const currentPrice = selectedVariant?.price ?? product.minPrice;
  const currentMrp = selectedVariant?.mrp ?? product.minMrp;
  const currentDiscountPct =
    currentMrp > currentPrice && currentMrp > 0
      ? Math.round(((currentMrp - currentPrice) / currentMrp) * 100)
      : 0;
  const variantInStock = (selectedVariant?.stock ?? 0) > 0;

  const waHref = buildProductOrderWhatsAppLink({
    storeWhatsApp: whatsappNumber,
    productTitle: product.title,
    size: selectedVariant?.size,
    price: currentPrice,
    url: typeof window !== 'undefined' ? window.location.href : undefined,
  });

  async function handleCheckPincode(e: React.FormEvent) {
    e.preventDefault();
    setPincodeError('');
    setPincodeResult(null);
    if (!/^[1-9]\d{5}$/.test(pincode.trim())) {
      setPincodeError('Enter a valid 6-digit Indian pincode');
      return;
    }
    setPincodeLoading(true);
    try {
      const res = await fetch(`/api/pincode?pincode=${encodeURIComponent(pincode.trim())}`);
      const data = await res.json();
      if (!res.ok) {
        setPincodeError(data?.error || 'Could not check pincode');
        return;
      }
      setPincodeResult(data as PincodeCheckResult);
    } catch {
      setPincodeError('Network error checking pincode');
    } finally {
      setPincodeLoading(false);
    }
  }

  async function handleAddToCart(mode: 'drawer' | 'buy_now') {
    if (!selectedVariant || !variantInStock) return;
    setCartFeedback('');
    if (mode === 'drawer') {
      setAddingToCart(true);
    } else {
      setBuyingNow(true);
    }

    try {
      const res = await fetch('/api/cart', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'add',
          variantId: selectedVariant.id,
          quantity: 1,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCartFeedback(data?.error || 'Could not add item to bag');
        return;
      }

      if (mode === 'drawer') {
        emitCartUpdated({ openDrawer: true });
      } else {
        emitCartUpdated({ openDrawer: false });
        router.push('/checkout');
      }
    } catch {
      setCartFeedback('Network error while adding to bag');
    } finally {
      setAddingToCart(false);
      setBuyingNow(false);
    }
  }

  async function handleToggleWishlist() {
    if (wishlistBusy) return;
    setWishlistBusy(true);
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
    } finally {
      setWishlistBusy(false);
    }
  }

  async function handleReviewSubmit(e: React.FormEvent) {
    e.preventDefault();
    setReviewSubmitting(true);
    setReviewFeedback(null);
    try {
      const res = await fetch('/api/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId: product.id,
          reviewerName,
          reviewerCity,
          rating: reviewRating,
          title: reviewTitle,
          body: reviewBody,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setReviewFeedback({
          type: 'error',
          text: data?.error || 'Please fill in all required review fields.',
        });
        return;
      }
      setReviewFeedback({
        type: 'success',
        text: data?.message || 'Thank you! Your review has been submitted for approval.',
      });
      setReviewerName('');
      setReviewerCity('');
      setReviewTitle('');
      setReviewBody('');
      setReviewRating(5);
    } catch {
      setReviewFeedback({
        type: 'error',
        text: 'Network error while submitting review.',
      });
    } finally {
      setReviewSubmitting(false);
    }
  }

  const activeImage = images[activeImageIdx] ?? images[0];

  return (
    <div className="container" style={{ paddingTop: 28, paddingBottom: 72 }}>
      {/* 1. Breadcrumb */}
      <nav aria-label="Breadcrumb" style={{ fontSize: 13, color: 'var(--color-muted)', marginBottom: 24 }}>
        <Link href="/">Home</Link> /{' '}
        <Link href={`/collections/${categorySlug(product.category)}`}>{product.category}</Link> /{' '}
        <span style={{ color: 'var(--color-ink)' }}>{product.title}</span>
      </nav>

      <div className="pdp-layout">
        {/* 2. Gallery Thumbnails + Video Toggle */}
        <div className="pdp-gallery">
          <div
            className="pdp-main-media"
            style={{ backgroundColor: product.swatch_hex || 'var(--swatch-khaddar)' }}
          >
            {showVideoMode ? (
              product.video_url ? (
                <video
                  src={product.video_url}
                  controls
                  autoPlay
                  loop
                  muted
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
              ) : (
                <div
                  style={{
                    height: '100%',
                    display: 'grid',
                    placeItems: 'center',
                    padding: 32,
                    textAlign: 'center',
                    background:
                      'linear-gradient(145deg, rgba(91,26,43,0.92), rgba(43,26,30,0.96))',
                    color: 'var(--color-cream)',
                  }}
                >
                  <div style={{ display: 'grid', gap: 14, maxWidth: 320 }}>
                    <span className="eyebrow" style={{ color: 'var(--color-gold-light)' }}>
                      Drape &amp; Craft Reel
                    </span>
                    <h3 className="font-display" style={{ fontSize: 32 }}>
                      {product.fabric} · {product.work}
                    </h3>
                    <p style={{ fontSize: 14, color: 'var(--color-soft-sand)' }}>
                      {product.pieces}. Inspected and dispatched from Kolkata, India in breathable
                      garment packaging.
                    </p>
                    <button
                      type="button"
                      className="btn btn-gold btn-sm"
                      onClick={() => setShowVideoMode(false)}
                    >
                      Back to Studio Photos
                    </button>
                  </div>
                </div>
              )
            ) : (
              <img src={activeImage.url} alt={activeImage.alt_text || product.title} />
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
            <div className="pdp-thumbs">
              {images.map((img, idx) => (
                <button
                  key={`${img.url}-${idx}`}
                  type="button"
                  className={`pdp-thumb ${!showVideoMode && activeImageIdx === idx ? 'active' : ''}`}
                  aria-label={`View image ${idx + 1}`}
                  onClick={() => {
                    setShowVideoMode(false);
                    setActiveImageIdx(idx);
                  }}
                >
                  <img src={img.url} alt={img.alt_text || product.title} />
                </button>
              ))}
            </div>

            <button
              type="button"
              className={`btn btn-sm ${showVideoMode ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setShowVideoMode((v) => !v)}
            >
              {showVideoMode ? 'Show Photos' : 'Video / Drape Preview'}
            </button>
          </div>
        </div>

        {/* Right Info Column */}
        <div className="pdp-info">
          {/* 3 & 4. Fabric & Stitch Badges + Title + Price/MRP/Discount */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <span className="badge badge-maroon">{product.fabric}</span>
            <span className="badge badge-gold">{product.stitch_type}</span>
            {product.is_new_arrival === 1 && (
              <span className="badge badge-neutral">New Arrival</span>
            )}
          </div>

          <div>
            <h1 className="pdp-title">{product.title}</h1>
            {product.subtitle && (
              <p style={{ marginTop: 8, fontSize: 16, color: 'var(--color-muted)' }}>
                {product.subtitle}
              </p>
            )}
            {reviewCount > 0 && (
              <p style={{ marginTop: 8, fontSize: 14, color: 'var(--color-gold-dark)' }}>
                {'★'.repeat(Math.round(ratingAvg))} {ratingAvg} ({reviewCount} verified review
                {reviewCount === 1 ? '' : 's'})
              </p>
            )}
          </div>

          <div className="pdp-price-block">
            <span className="pdp-selling-price" data-testid="pdp-price">
              {formatInr(currentPrice)}
            </span>
            {currentMrp > currentPrice && (
              <>
                <span className="price-mrp" style={{ fontSize: 17 }}>
                  MRP {formatInr(currentMrp)}
                </span>
                <span className="badge badge-success">Save {currentDiscountPct}%</span>
              </>
            )}
            <span style={{ width: '100%', fontSize: 12, color: 'var(--color-muted)' }}>
              Inclusive of all taxes ({product.gst_rate}% GST · HSN {product.hsn_code}) · Country of Origin: {product.country_of_origin}
            </span>
          </div>

          {/* 5. Size Selector + Size Guide Modal */}
          <div style={{ display: 'grid', gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 14, fontWeight: 600 }}>
                Select Size: <span style={{ color: 'var(--color-maroon)' }}>{selectedVariant?.size}</span>
              </span>
              <button
                type="button"
                onClick={() => setSizeGuideOpen(true)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  fontSize: 13,
                  fontWeight: 600,
                  color: 'var(--color-maroon)',
                  textDecoration: 'underline',
                }}
              >
                Size Guide
              </button>
            </div>

            <div className="size-pills" role="radiogroup" aria-label="Select size">
              {product.variants.map((v) => {
                const isSelected = v.id === selectedVariant?.id;
                const out = v.stock <= 0;
                return (
                  <button
                    key={v.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    disabled={out}
                    className={`size-pill ${isSelected ? 'active' : ''}`}
                    onClick={() => setSelectedVariantId(v.id)}
                  >
                    {v.size}
                  </button>
                );
              })}
            </div>

            {selectedVariant && selectedVariant.stock > 0 && selectedVariant.stock <= selectedVariant.low_stock_threshold && (
              <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-warning)' }}>
                Only {selectedVariant.stock} left in {selectedVariant.size} — order soon.
              </p>
            )}
            {selectedVariant && selectedVariant.stock <= 0 && (
              <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-danger)' }}>
                Selected size is currently out of stock.
              </p>
            )}
          </div>

          {/* 7. Add to Cart, Buy Now, Order on WhatsApp */}
          <div className="pdp-cta-stack">
            {cartFeedback && (
              <div className="alert alert-danger" role="alert">
                {cartFeedback}
              </div>
            )}

            <div className="pdp-cta-pair">
              <button
                type="button"
                className="btn btn-primary"
                data-testid="add-to-cart-btn"
                disabled={!variantInStock || addingToCart || buyingNow}
                onClick={() => handleAddToCart('drawer')}
              >
                {addingToCart
                  ? 'Adding…'
                  : variantInStock
                  ? 'Add to Cart'
                  : 'Out of Stock'}
              </button>

              <button
                type="button"
                className="btn btn-secondary"
                data-testid="buy-now-btn"
                disabled={!variantInStock || addingToCart || buyingNow}
                onClick={() => handleAddToCart('buy_now')}
              >
                {buyingNow ? 'Preparing Checkout…' : 'Buy Now'}
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 10 }}>
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-ghost"
              >
                Order on WhatsApp
              </a>

              <button
                type="button"
                className={`btn ${wishlisted ? 'btn-primary' : 'btn-ghost'}`}
                onClick={handleToggleWishlist}
                disabled={wishlistBusy}
                aria-label="Toggle wishlist"
              >
                {wishlisted ? '♥ Saved' : '♡ Save'}
              </button>
            </div>
          </div>

          {/* 6. Pincode Delivery ETA & COD Check */}
          <div className="pincode-box">
            <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-maroon)' }}>
              Check Delivery ETA &amp; Cash on Delivery
            </div>
            <form className="pincode-row" onSubmit={handleCheckPincode}>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                className="form-input"
                placeholder="Enter 6-digit pincode (e.g. 400001)"
                aria-label="Delivery pincode"
                value={pincode}
                onChange={(e) => setPincode(e.target.value)}
              />
              <button type="submit" className="btn btn-secondary" disabled={pincodeLoading}>
                {pincodeLoading ? 'Checking…' : 'Check'}
              </button>
            </form>

            {pincodeError && <p className="form-error">{pincodeError}</p>}

            {pincodeResult && (
              <div
                className={`alert ${pincodeResult.serviceable ? 'alert-success' : 'alert-danger'}`}
                style={{ fontSize: 13 }}
                data-testid="pincode-result"
              >
                {pincodeResult.serviceable ? (
                  <>
                    <strong>
                      Delivery to {pincodeResult.city}, {pincodeResult.state} ({pincodeResult.pincode})
                    </strong>
                    <div>
                      Estimated delivery in{' '}
                      <strong>
                        {pincodeResult.etaMin}–{pincodeResult.etaMax} working days
                      </strong>{' '}
                      via {pincodeResult.preferredCourier}.
                    </div>
                    <div>
                      {pincodeResult.codAvailable
                        ? 'Cash on Delivery available (orders up to ₹5,000).'
                        : 'Prepaid only (UPI / Card / Net Banking) for this pincode.'}
                      {pincodeResult.extraShippingFee > 0
                        ? ` Remote zone surcharge: ₹${pincodeResult.extraShippingFee}.`
                        : ''}
                    </div>
                  </>
                ) : (
                  <span>
                    Sorry, pincode {pincodeResult.pincode} is currently outside our courier
                    serviceable network.
                  </span>
                )}
              </div>
            )}
          </div>

          {/* 9. Delivery & Return Trust Strip */}
          <div
            className="surface-card"
            style={{
              padding: 16,
              display: 'grid',
              gap: 8,
              fontSize: 13,
              backgroundColor: 'var(--color-cream)',
            }}
          >
            <div>✓ Dispatched within 24–48 business hours from Kolkata, West Bengal</div>
            <div>✓ Free pan-India shipping on orders ₹1,499+ · Extra 5% off Prepaid UPI/Card</div>
            <div>
              ✓ 7-day easy size exchange (first exchange free).{' '}
              {product.stitch_type === 'Unstitched'
                ? 'Unstitched fabric sets must remain uncut and unwashed.'
                : 'Unused items with original tags eligible.'}
            </div>
          </div>

          {/* 8. Structured Details (Origin, Fabric, Work, Pieces, Care, HSN, GST%) */}
          <div>
            <div className="pdp-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'details'}
                className={`pdp-tab-btn ${activeTab === 'details' ? 'active' : ''}`}
                onClick={() => setActiveTab('details')}
              >
                Details &amp; Origin
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'care'}
                className={`pdp-tab-btn ${activeTab === 'care' ? 'active' : ''}`}
                onClick={() => setActiveTab('care')}
              >
                Fabric &amp; Care
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'shipping'}
                className={`pdp-tab-btn ${activeTab === 'shipping' ? 'active' : ''}`}
                onClick={() => setActiveTab('shipping')}
              >
                Shipping &amp; Returns
              </button>
            </div>

            <div className="surface-card" style={{ borderTop: 'none', padding: 20 }}>
              {activeTab === 'details' && (
                <div style={{ display: 'grid', gap: 14 }}>
                  <p style={{ fontSize: 15, lineHeight: 1.6 }}>{product.description}</p>
                  <table className="data-table">
                    <tbody>
                      <tr>
                        <th>Fabric</th>
                        <td>{product.fabric}</td>
                      </tr>
                      <tr>
                        <th>Stitch Type</th>
                        <td>{product.stitch_type}</td>
                      </tr>
                      <tr>
                        <th>Pieces</th>
                        <td>{product.pieces}</td>
                      </tr>
                      <tr>
                        <th>Work / Craft</th>
                        <td>{product.work}</td>
                      </tr>
                      <tr>
                        <th>Colour</th>
                        <td>{product.colour}</td>
                      </tr>
                      <tr>
                        <th>Origin</th>
                        <td>
                          <strong>{product.origin_statement}</strong> (Country of Origin:{' '}
                          {product.country_of_origin})
                        </td>
                      </tr>
                      <tr>
                        <th>HSN &amp; GST</th>
                        <td>
                          HSN {product.hsn_code} · {product.gst_rate}% GST (included in selling price)
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}

              {activeTab === 'care' && (
                <div style={{ display: 'grid', gap: 10, fontSize: 14 }}>
                  <p>
                    <strong>Care Instructions:</strong> {product.care_instructions}
                  </p>
                  <p style={{ color: 'var(--color-muted)' }}>
                    Read our full <Link href="/fabric-care" style={{ textDecoration: 'underline', color: 'var(--color-maroon)' }}>Fabric Care Guide</Link> for tips on storing khaddar, chiffon, and Swiss lawn in Indian climates.
                  </p>
                </div>
              )}

              {activeTab === 'shipping' && (
                <div style={{ display: 'grid', gap: 10, fontSize: 14 }}>
                  <p>
                    Orders are dispatched from Kolkata, West Bengal within 24–48 hours via Delhivery,
                    Blue Dart, DTDC, or Xpressbees. Free shipping on orders ₹1,499+.
                  </p>
                  <p style={{ color: 'var(--color-muted)' }}>
                    7-day return &amp; exchange policy. First size exchange is free. Unstitched suits
                    are non-returnable once cut or tailored. See{' '}
                    <Link href="/returns" style={{ textDecoration: 'underline', color: 'var(--color-maroon)' }}>
                      Returns &amp; Exchanges
                    </Link>.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 10 & 11. Verified Reviews + Review Submission Form */}
      <section className="section-block" style={{ paddingInline: 0 }}>
        <div className="section-header">
          <div>
            <p className="eyebrow">Customer Feedback</p>
            <h2 className="section-title" style={{ marginTop: 6 }}>
              Verified Reviews ({reviewCount})
            </h2>
          </div>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
            gap: 28,
            alignItems: 'start',
          }}
        >
          <div style={{ display: 'grid', gap: 16 }}>
            {reviews.length === 0 ? (
              <div className="surface-card">
                <p style={{ color: 'var(--color-muted)' }}>
                  No approved reviews yet for this outfit. Be the first to share your fit &amp; fabric
                  experience.
                </p>
              </div>
            ) : (
              reviews.map((r) => (
                <article key={r.id} className="review-card">
                  <div style={{ display: 'grid', gap: 8 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span className="review-stars">
                        {'★'.repeat(r.rating)}
                        {'☆'.repeat(5 - r.rating)}
                      </span>
                      {r.is_verified_purchase === 1 && (
                        <span className="badge badge-success">Verified Purchase</span>
                      )}
                    </div>
                    {r.title && (
                      <strong style={{ fontSize: 16, color: 'var(--color-maroon)' }}>
                        {r.title}
                      </strong>
                    )}
                    <p style={{ fontSize: 15, lineHeight: 1.55 }}>{r.body}</p>
                    <p className="review-author">
                      <strong>{r.reviewer_name}</strong>, {r.reviewer_city}
                    </p>
                    {r.admin_reply && (
                      <div
                        className="alert alert-info"
                        style={{ marginTop: 6, fontSize: 13, padding: 12 }}
                      >
                        <strong>ALNOOR Team:</strong> {r.admin_reply}
                      </div>
                    )}
                  </div>
                </article>
              ))
            )}
          </div>

          <form className="surface-card" style={{ display: 'grid', gap: 14 }} onSubmit={handleReviewSubmit}>
            <h3 className="font-display" style={{ fontSize: 28, color: 'var(--color-maroon)' }}>
              Write a Review
            </h3>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div className="form-group">
                <label className="form-label" htmlFor="rev-name">Your Name</label>
                <input
                  id="rev-name"
                  className="form-input"
                  required
                  value={reviewerName}
                  onChange={(e) => setReviewerName(e.target.value)}
                  placeholder="Ayesha Khan"
                />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="rev-city">City</label>
                <input
                  id="rev-city"
                  className="form-input"
                  required
                  value={reviewerCity}
                  onChange={(e) => setReviewerCity(e.target.value)}
                  placeholder="Kolkata"
                />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="rev-rating">Rating</label>
              <select
                id="rev-rating"
                className="form-select"
                value={reviewRating}
                onChange={(e) => setReviewRating(Number(e.target.value))}
              >
                <option value={5}>5 ★ — Loved it</option>
                <option value={4}>4 ★ — Very good</option>
                <option value={3}>3 ★ — Good</option>
                <option value={2}>2 ★ — Fair</option>
                <option value={1}>1 ★ — Needs improvement</option>
              </select>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="rev-title">Headline (optional)</label>
              <input
                id="rev-title"
                className="form-input"
                value={reviewTitle}
                onChange={(e) => setReviewTitle(e.target.value)}
                placeholder="Beautiful fabric fall and zari border"
              />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="rev-body">Your Review</label>
              <textarea
                id="rev-body"
                className="form-textarea"
                required
                minLength={10}
                value={reviewBody}
                onChange={(e) => setReviewBody(e.target.value)}
                placeholder="Share how the fabric, embroidery, and sizing felt..."
              />
            </div>

            {reviewFeedback && (
              <div
                className={`alert ${
                  reviewFeedback.type === 'success' ? 'alert-success' : 'alert-danger'
                }`}
              >
                {reviewFeedback.text}
              </div>
            )}

            <button type="submit" className="btn btn-primary" disabled={reviewSubmitting}>
              {reviewSubmitting ? 'Submitting…' : 'Submit Review'}
            </button>
          </form>
        </div>
      </section>

      {/* 12. You May Also Like */}
      {relatedProducts.length > 0 && (
        <section className="section-block" style={{ paddingInline: 0 }}>
          <div className="section-header">
            <h2 className="section-title">You may also like</h2>
            <Link href="/collections/all" className="section-link">
              View all →
            </Link>
          </div>
          <div className="product-grid">
            {relatedProducts.map((rel) => (
              <ProductCard
                key={rel.id}
                product={rel}
                isWishlisted={relatedWishlistSet.has(rel.id)}
              />
            ))}
          </div>
        </section>
      )}

      {/* Size Guide Modal */}
      {sizeGuideOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="ALNOOR Size Guide"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSizeGuideOpen(false);
          }}
        >
          <div className="modal-panel">
            <div className="modal-header">
              <h2 className="modal-title">ALNOOR Size &amp; Yardage Guide</h2>
              <button
                type="button"
                className="icon-btn"
                aria-label="Close size guide"
                onClick={() => setSizeGuideOpen(false)}
              >
                ✕
              </button>
            </div>

            <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
              <button
                type="button"
                className={`btn btn-sm ${sizeUnit === 'in' ? 'btn-primary' : 'btn-ghost'}`}
                onClick={() => setSizeUnit('in')}
              >
                Inches
              </button>
              <button
                type="button"
                className={`btn btn-sm ${sizeUnit === 'cm' ? 'btn-primary' : 'btn-ghost'}`}
                onClick={() => setSizeUnit('cm')}
              >
                Centimetres
              </button>
            </div>

            <div className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Size</th>
                    <th>Bust</th>
                    <th>Waist</th>
                    <th>Hip</th>
                    <th>Kurta Length</th>
                  </tr>
                </thead>
                <tbody>
                  {(sizeUnit === 'in' ? SIZE_CHART_IN : SIZE_CHART_CM).map((row) => (
                    <tr key={row.size}>
                      <td><strong>{row.size}</strong></td>
                      <td>{row.bust}</td>
                      <td>{row.waist}</td>
                      <td>{row.hip}</td>
                      <td>{row.length}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="alert alert-info" style={{ marginTop: 16, fontSize: 13 }}>
              <strong>Unstitched 3-Piece Sets:</strong> Shirt 2.5m · Trouser 2.5m · Dupatta/Shawl
              2.4–2.5m. Ideal for custom tailoring up to 3XL.
            </div>

            <div style={{ marginTop: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <Link
                href="/size-guide"
                style={{ fontSize: 13, fontWeight: 600, color: 'var(--color-maroon)', textDecoration: 'underline' }}
                onClick={() => setSizeGuideOpen(false)}
              >
                Open Full Size Guide Page →
              </Link>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => setSizeGuideOpen(false)}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
