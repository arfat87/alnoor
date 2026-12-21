import type { Metadata } from 'next';
import { getDb, getPublicStoreSettings } from '@/db';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Terms & Conditions | ALNOOR',
  description: 'Terms of sale, pricing, GST billing, COD rules, and return eligibility for ALNOOR India.',
};

export default async function TermsPage() {
  const db = getDb();
  const settings = await getPublicStoreSettings(db);

  return (
    <div className="container" style={{ paddingBlock: '48px 80px', maxWidth: '840px', display: 'grid', gap: '24px' }}>
      <div style={{ borderBottom: '1px solid var(--color-border-cream)', paddingBottom: '18px' }}>
        <p className="eyebrow">Store Policies</p>
        <h1 className="section-title" style={{ marginTop: '6px' }}>
          Terms &amp; Conditions
        </h1>
        <p style={{ color: 'var(--color-muted)', marginTop: '6px', fontSize: '14px' }}>
          Operated from {settings.dispatch_city || 'Kolkata'}, {settings.dispatch_state || 'West Bengal'} · GSTIN {settings.gstin || '24AABCA9999K1Z5'}
        </p>
      </div>

      <div className="surface-card" style={{ display: 'grid', gap: '16px', fontSize: '15px', lineHeight: 1.7 }}>
        <section style={{ display: 'grid', gap: '6px' }}>
          <h2 className="font-display" style={{ fontSize: '24px', color: 'var(--color-maroon)' }}>
            1. Product Origin &amp; Descriptions
          </h2>
          <p style={{ color: 'var(--color-muted)' }}>
            All ALNOOR garments are Designed in the Pakistani style and Made in India (Country of Origin: India). Subtle variations in hand-guided embroidery, dye tone, or weave texture are natural characteristics of textile craft.
          </p>
        </section>

        <section style={{ display: 'grid', gap: '6px' }}>
          <h2 className="font-display" style={{ fontSize: '24px', color: 'var(--color-maroon)' }}>
            2. Pricing, GST &amp; Cash on Delivery
          </h2>
          <p style={{ color: 'var(--color-muted)' }}>
            All prices displayed on ALNOOR are in Indian Rupees (INR) and inclusive of applicable GST (5% or 12%). Prepaid orders via UPI, Credit/Debit Card, and Netbanking receive an automatic {settings.prepaid_discount_pct || '5'}% discount. Cash on Delivery is available on eligible pincodes up to ₹{Number(settings.cod_max_amount ?? 5000).toLocaleString('en-IN')} and requires confirmation before dispatch.
          </p>
        </section>

        <section style={{ display: 'grid', gap: '6px' }}>
          <h2 className="font-display" style={{ fontSize: '24px', color: 'var(--color-maroon)' }}>
            3. Returns, Exchanges &amp; Governing Law
          </h2>
          <p style={{ color: 'var(--color-muted)' }}>
            Returns and exchanges are governed by our {settings.return_window_days || '7'}-day policy; unstitched fabric sets must be uncut, unwashed, and unused. All disputes are subject to the exclusive jurisdiction of courts in Kolkata, West Bengal, India.
          </p>
        </section>
      </div>
    </div>
  );
}
