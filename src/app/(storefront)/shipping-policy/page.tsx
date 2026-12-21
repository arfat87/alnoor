import type { Metadata } from 'next';
import Link from 'next/link';
import { getDb, getPublicStoreSettings } from '@/db';
import type { ContentBlockRow } from '@/types/domain';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Shipping Policy | ALNOOR',
  description:
    'Pan-India shipping from Kolkata, West Bengal. Free shipping above ₹1,499, Cash on Delivery up to ₹5,000, and courier delivery SLAs.',
};

export default async function ShippingPolicyPage() {
  const db = getDb();
  const [settings, blockRow] = await Promise.all([
    getPublicStoreSettings(db),
    db.get<Pick<ContentBlockRow, 'body_json'>>(
      `SELECT body_json FROM content_blocks WHERE key = 'policy_shipping' LIMIT 1`
    ),
  ]);

  let policy: {
    freeThreshold?: number;
    standardFee?: number;
    dispatchWindow?: string;
    deliverySla?: string;
  } = {};
  try {
    if (blockRow) policy = JSON.parse(blockRow.body_json || '{}');
  } catch {
    policy = {};
  }

  const freeThreshold = Number(settings.free_shipping_threshold ?? policy.freeThreshold ?? 1499);
  const standardFee = Number(settings.standard_shipping_fee ?? policy.standardFee ?? 99);
  const codMax = Number(settings.cod_max_amount ?? 5000);

  return (
    <div className="container" style={{ paddingBlock: '48px 80px', display: 'grid', gap: '28px', maxWidth: '880px' }}>
      <div style={{ borderBottom: '1px solid var(--color-border-cream)', paddingBottom: '20px' }}>
        <p className="eyebrow">Delivery Across India</p>
        <h1 className="section-title" style={{ marginTop: '6px' }}>
          Shipping &amp; Cash on Delivery Policy
        </h1>
        <p style={{ color: 'var(--color-muted)', marginTop: '6px' }}>
          All orders are quality-checked, GST-billed, and dispatched directly from {settings.dispatch_city || 'Kolkata'}, {settings.dispatch_state || 'West Bengal'}.
        </p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px' }}>
        <div className="surface-card">
          <span className="eyebrow" style={{ fontSize: '11px' }}>Free Shipping</span>
          <h2 className="font-display" style={{ fontSize: '28px', color: 'var(--color-maroon)', marginTop: '6px' }}>
            Orders ₹{freeThreshold.toLocaleString('en-IN')}+
          </h2>
          <p style={{ fontSize: '14px', color: 'var(--color-muted)', marginTop: '6px' }}>
            Standard shipping below ₹{freeThreshold.toLocaleString('en-IN')} is ₹{standardFee}.
          </p>
        </div>

        <div className="surface-card">
          <span className="eyebrow" style={{ fontSize: '11px' }}>Dispatch Window</span>
          <h2 className="font-display" style={{ fontSize: '28px', color: 'var(--color-maroon)', marginTop: '6px' }}>
            24–48 Hours
          </h2>
          <p style={{ fontSize: '14px', color: 'var(--color-muted)', marginTop: '6px' }}>
            {policy.dispatchWindow || '24–48 business hours from Kolkata, West Bengal'}.
          </p>
        </div>

        <div className="surface-card">
          <span className="eyebrow" style={{ fontSize: '11px' }}>Cash on Delivery</span>
          <h2 className="font-display" style={{ fontSize: '28px', color: 'var(--color-maroon)', marginTop: '6px' }}>
            Up to ₹{codMax.toLocaleString('en-IN')}
          </h2>
          <p style={{ fontSize: '14px', color: 'var(--color-muted)', marginTop: '6px' }}>
            Available on serviceable pincodes; quick WhatsApp confirmation sent before dispatch.
          </p>
        </div>
      </div>

      <div className="surface-card" style={{ display: 'grid', gap: '14px', fontSize: '15px', lineHeight: 1.7 }}>
        <h2 className="font-display" style={{ fontSize: '26px', color: 'var(--color-maroon)' }}>
          Courier Partners &amp; Delivery Timelines
        </h2>
        <p>
          We ship via trusted Indian carriers including <strong>Delhivery</strong>, <strong>Blue Dart</strong>, <strong>DTDC</strong>, and <strong>Xpressbees</strong>.
        </p>
        <ul style={{ paddingLeft: '20px', listStyle: 'disc', display: 'grid', gap: '6px', color: 'var(--color-muted)' }}>
          <li><strong>West Bengal &amp; East India:</strong> 1–3 business days</li>
          <li><strong>Metro Cities (Mumbai, Delhi NCR, Bengaluru, Hyderabad, Chennai, Kolkata):</strong> 2–5 business days</li>
          <li><strong>North, South &amp; East India:</strong> 3–6 business days</li>
          <li><strong>North-East &amp; J&amp;K:</strong> 5–9 business days (remote zone surcharge may apply by pincode; prepaid only on select pincodes)</li>
        </ul>
        <p style={{ color: 'var(--color-muted)' }}>
          You can verify exact ETA, courier partner, and COD availability for your pincode directly on any product page, in your shopping bag, or at checkout.
        </p>
      </div>

      <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
        <Link href="/track-order" className="btn btn-primary">
          Track an Existing Order
        </Link>
        <Link href="/cart" className="btn btn-secondary">
          Check Pincode in Bag
        </Link>
      </div>
    </div>
  );
}
