import type { Metadata } from 'next';
import { getDb, getPublicStoreSettings } from '@/db';
import type { ContentBlockRow } from '@/types/domain';
import ReturnsFormClient from './ReturnsFormClient';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Returns & 7-Day Easy Exchange | ALNOOR',
  description:
    'Read ALNOOR’s 7-day return & free first size exchange policy and submit your return or exchange request online.',
};

export default async function ReturnsPage() {
  const db = getDb();
  const [settings, blockRow] = await Promise.all([
    getPublicStoreSettings(db),
    db.get<Pick<ContentBlockRow, 'body_json'>>(
      `SELECT body_json FROM content_blocks WHERE key = 'policy_returns' LIMIT 1`
    ),
  ]);

  let policy: {
    windowDays?: number;
    firstExchangeFree?: boolean;
    unstitchedRule?: string;
  } = {};
  try {
    if (blockRow) policy = JSON.parse(blockRow.body_json || '{}');
  } catch {
    policy = {};
  }

  const windowDays = Number(settings.return_window_days ?? policy.windowDays ?? 7);

  return (
    <div className="container" style={{ paddingBlock: '48px 80px', display: 'grid', gap: '32px', maxWidth: '940px' }}>
      <div style={{ borderBottom: '1px solid var(--color-border-cream)', paddingBottom: '20px' }}>
        <p className="eyebrow">Hassle-Free Support</p>
        <h1 className="section-title" style={{ marginTop: '6px' }}>
          Returns &amp; {windowDays}-Day Easy Size Exchange
        </h1>
        <p style={{ color: 'var(--color-muted)', marginTop: '6px' }}>
          We stand behind every stitch and fabric. Eligible Delivered orders can request a return or exchange within {windowDays} days of delivery.
        </p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '16px' }}>
        <div className="surface-card">
          <span className="eyebrow" style={{ fontSize: '11px' }}>Eligibility Window</span>
          <h2 className="font-display" style={{ fontSize: '26px', color: 'var(--color-maroon)', marginTop: '6px' }}>
            {windowDays} Days From Delivery
          </h2>
          <p style={{ fontSize: '14px', color: 'var(--color-muted)', marginTop: '6px' }}>
            Items must be unused, unwashed, with original ALNOOR tags and packaging intact.
          </p>
        </div>

        <div className="surface-card">
          <span className="eyebrow" style={{ fontSize: '11px' }}>Size Exchanges</span>
          <h2 className="font-display" style={{ fontSize: '26px', color: 'var(--color-maroon)', marginTop: '6px' }}>
            Free First Exchange
          </h2>
          <p style={{ fontSize: '14px', color: 'var(--color-muted)', marginTop: '6px' }}>
            Need a different size on a stitched suit or kurti? Your first reverse pickup &amp; replacement dispatch is free.
          </p>
        </div>

        <div className="surface-card">
          <span className="eyebrow" style={{ fontSize: '11px' }}>Unstitched Sets</span>
          <h2 className="font-display" style={{ fontSize: '26px', color: 'var(--color-maroon)', marginTop: '6px' }}>
            Uncut &amp; Untailored
          </h2>
          <p style={{ fontSize: '14px', color: 'var(--color-muted)', marginTop: '6px' }}>
            {policy.unstitchedRule ||
              'Unstitched fabric sets are non-returnable once cut, washed, or tailored.'}
          </p>
        </div>
      </div>

      <ReturnsFormClient windowDays={windowDays} />
    </div>
  );
}
