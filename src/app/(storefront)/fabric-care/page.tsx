import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Fabric Care Guide | ALNOOR',
  description:
    'How to wash, steam, and store ALNOOR khaddar, chiffon, organza, Swiss lawn, and jamawar shawls for years of wear.',
};

const CARE_CARDS = [
  {
    fabric: 'Winter Khaddar & Velvet-Trim Suits',
    swatch: 'var(--swatch-khaddar)',
    rules: [
      'Dry clean on the first wash, especially for maroon, emerald, or velvet-appliquéd pieces.',
      'For later washes, hand-wash separately in cold water with mild liquid detergent—never soak.',
      'Dry flat in shade and steam-press on the reverse side over embroidered zari panels.',
    ],
  },
  {
    fabric: 'Festive Chiffon & Zari Organza',
    swatch: 'var(--swatch-chiffon)',
    rules: [
      'Strictly dry clean only to protect fine tilla, gota, mirror work, and delicate chiffon yarns.',
      'Steam gently instead of pressing directly with a hot iron; use a muslin pressing cloth if ironing.',
      'Store wrapped in breathable cotton muslin rather than plastic dry-cleaner covers.',
    ],
  },
  {
    fabric: 'Swiss Lawn & Chikankari Cotton',
    swatch: 'var(--swatch-cotton)',
    rules: [
      'Unstitched pure cotton or lawn sets should be soaked in cool plain water for 20 minutes and air-dried in shade before tailoring.',
      'Wash stitched cotton suits gently in cold water using colour-safe detergent.',
      'Avoid wringing chikankari embroidery; press slightly damp on medium cotton heat.',
    ],
  },
  {
    fabric: 'Jamawar Shawls & Cotton-Silk Kurtas',
    swatch: 'var(--swatch-shawl)',
    rules: [
      'Dry clean jamawar wool-blend shawls at the end of each winter season before storing with neem or cedar.',
      'Air shawls in indirect light for an hour after wearing; avoid hanging on thin wire hangers.',
      'Cold gentle hand wash or dry clean for men’s and kids’ cotton-silk kurta pyjamas.',
    ],
  },
];

export default function FabricCarePage() {
  return (
    <div className="container" style={{ paddingBlock: '48px 80px', display: 'grid', gap: '32px' }}>
      <div style={{ borderBottom: '1px solid var(--color-border-cream)', paddingBottom: '20px' }}>
        <p className="eyebrow">Garment Longevity</p>
        <h1 className="section-title" style={{ marginTop: '6px' }}>
          ALNOOR Fabric Care Guide
        </h1>
        <p style={{ color: 'var(--color-muted)', marginTop: '6px', maxWidth: '640px' }}>
          Thoughtful care keeps our Indian-crafted khaddar, chiffon, organza, and Swiss lawn looking fresh season after season.
        </p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '20px' }}>
        {CARE_CARDS.map((card) => (
          <article key={card.fabric} className="surface-card" style={{ display: 'grid', gap: '12px', borderTop: `4px solid ${card.swatch}` }}>
            <h2 className="font-display" style={{ fontSize: '26px', color: 'var(--color-maroon)' }}>
              {card.fabric}
            </h2>
            <ul style={{ display: 'grid', gap: '8px', fontSize: '14px', color: 'var(--color-muted)', paddingLeft: '18px', listStyle: 'disc' }}>
              {card.rules.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          </article>
        ))}
      </div>

      <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
        <Link href="/blog/chiffon-care-and-draping-guide" className="btn btn-primary">
          Read Chiffon &amp; Organza Journal
        </Link>
        <Link href="/collections/all" className="btn btn-secondary">
          Shop All Suits
        </Link>
      </div>
    </div>
  );
}
