import type { Metadata } from 'next';
import Link from 'next/link';
import { getDb, getPublicStoreSettings } from '@/db';
import type { ContentBlockRow } from '@/types/domain';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'About ALNOOR | Designed in the Pakistani Style · Made in India',
  description:
    'Al Noor means “the light”. Discover our Kolkata textile heritage, honest India-made origin, and quality checks on khaddar, chiffon, and Swiss lawn.',
};

export default async function AboutPage() {
  const db = getDb();
  const [settings, brandBlockRow, qualityBlockRow] = await Promise.all([
    getPublicStoreSettings(db),
    db.get<Pick<ContentBlockRow, 'body_json'>>(
      `SELECT body_json FROM content_blocks WHERE key = 'brand_story' LIMIT 1`
    ),
    db.get<Pick<ContentBlockRow, 'body_json'>>(
      `SELECT body_json FROM content_blocks WHERE key = 'quality_promise' LIMIT 1`
    ),
  ]);

  let brandStory: {
    eyebrow?: string;
    heading?: string;
    intro?: string;
    pillars?: Array<{ title: string; copy: string }>;
  } = {};
  let qualityPromise: { heading?: string; copy?: string } = {};

  try {
    if (brandBlockRow) brandStory = JSON.parse(brandBlockRow.body_json || '{}');
  } catch {
    brandStory = {};
  }
  try {
    if (qualityBlockRow) qualityPromise = JSON.parse(qualityBlockRow.body_json || '{}');
  } catch {
    qualityPromise = {};
  }

  return (
    <div>
      <section className="collection-hero">
        <div className="container" style={{ display: 'grid', gap: '14px', maxWidth: '820px', marginInline: 'auto', textAlign: 'center' }}>
          <p className="eyebrow">{brandStory.eyebrow || 'Our Story'}</p>
          <h1 className="hero-title" style={{ fontSize: 'clamp(38px, 5vw, 60px)' }}>
            {brandStory.heading || 'Al Noor means “the light”.'}
          </h1>
          <p style={{ fontSize: '18px', color: 'var(--color-muted)', lineHeight: 1.6 }}>
            {brandStory.intro ||
              'We bring the grace of Pakistani-style silhouettes to your wardrobe: breathable fabrics, refined zari and resham embroidery, and honest craftsmanship made in India.'}
          </p>
        </div>
      </section>

      <section className="container" style={{ paddingBlock: '56px' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '32px', alignItems: 'center' }}>
          <div className="hero-arch" style={{ maxWidth: '380px', marginInline: 'auto' }}>
            <img
              src="/images/hero-winter.webp"
              alt="ALNOOR Pakistani-style winter khaddar and shawl craftsmanship made in India"
            />
          </div>

          <div style={{ display: 'grid', gap: '20px' }}>
            <span className="badge badge-gold" style={{ justifySelf: 'start' }}>
              Designed in the Pakistani style · Made in India
            </span>
            <h2 className="section-title">
              {qualityPromise.heading || 'Crafted in Kolkata, Digha & Egra'}
            </h2>
            <p style={{ color: 'var(--color-muted)', lineHeight: 1.7 }}>
              {qualityPromise.copy ||
                'Our ateliers combine long Pakistani-style silhouettes, delicate resham embroidery and breathable Indian cottons, chiffons and winter khaddar—finished with GST-compliant billing and verified quality checks.'}
            </p>

            <div style={{ display: 'grid', gap: '14px' }}>
              {(
                brandStory.pillars ?? [
                  {
                    title: 'Honest Origin Transparency',
                    copy: 'Every ALNOOR suit clearly states Country of Origin: India and lists MRP, HSN code, and GST % upfront.',
                  },
                  {
                    title: 'Fabric & Drape Inspection',
                    copy: 'Each batch of khaddar, chiffon, organza, and Swiss lawn is checked in Kolkata for weave density, thread finishing, and colour fastness.',
                  },
                  {
                    title: 'Effortless Pan-India Ordering',
                    copy: 'Pay via UPI, cards, or netbanking for an instant 5% prepaid discount, or choose Cash on Delivery up to ₹5,000.',
                  },
                ]
              ).map((pillar) => (
                <div key={pillar.title} className="surface-card" style={{ padding: '18px 20px' }}>
                  <h3 className="font-display" style={{ fontSize: '24px', color: 'var(--color-maroon)' }}>
                    {pillar.title}
                  </h3>
                  <p style={{ fontSize: '14px', color: 'var(--color-muted)', marginTop: '4px' }}>
                    {pillar.copy}
                  </p>
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', paddingTop: '8px' }}>
              <Link href="/collections/all" className="btn btn-primary">
                Shop All Collections
              </Link>
              <Link href="/contact" className="btn btn-secondary">
                Visit / Contact Our Kolkata Team
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className="brand-story-section" style={{ marginTop: '32px' }}>
        <div className="brand-story-inner" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ maxWidth: '620px' }}>
            <p className="brand-story-eyebrow">Registered Indian Business</p>
            <h2 className="brand-story-title">Kolkata Atelier &amp; GST Compliance</h2>
            <p className="brand-story-desc">
              Dispatched from {settings.dispatch_city || 'Kolkata'}, {settings.dispatch_state || 'West Bengal'} · GSTIN:{' '}
              {settings.gstin || '24AABCA9999K1Z5'} · Support: {settings.support_email || 'care@alnoorindia.in'}
            </p>
          </div>
          <Link href="/track-order" className="btn btn-gold">
            Track Your Order
          </Link>
        </div>
      </section>
    </div>
  );
}
