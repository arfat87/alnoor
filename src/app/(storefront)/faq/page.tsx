import type { Metadata } from 'next';
import Link from 'next/link';
import FaqAccordionClient from './FaqAccordionClient';

export const metadata: Metadata = {
  title: 'Frequently Asked Questions | ALNOOR',
  description:
    'Answers on ALNOOR fabric origin, sizing, unstitched yardage, UPI 5% discount, Cash on Delivery, shipping, and GST invoices.',
};

export default function FaqPage() {
  return (
    <div className="container" style={{ paddingBlock: '48px 80px', maxWidth: '880px', display: 'grid', gap: '28px' }}>
      <div style={{ borderBottom: '1px solid var(--color-border-cream)', paddingBottom: '20px' }}>
        <p className="eyebrow">Help Centre</p>
        <h1 className="section-title" style={{ marginTop: '6px' }}>
          Frequently Asked Questions
        </h1>
        <p style={{ color: 'var(--color-muted)', marginTop: '6px' }}>
          Everything you need to know about ALNOOR ensembles, payments, delivery across India, and returns.
        </p>
      </div>

      <FaqAccordionClient />

      <div className="surface-card" style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', alignItems: 'center' }}>
        <div>
          <h2 className="font-display" style={{ fontSize: '26px', color: 'var(--color-maroon)' }}>
            Still have a question?
          </h2>
          <p style={{ fontSize: '14px', color: 'var(--color-muted)' }}>
            Message our Kolkata concierge on WhatsApp or send an inquiry via our contact form.
          </p>
        </div>
        <Link href="/contact" className="btn btn-primary">
          Contact Support
        </Link>
      </div>
    </div>
  );
}
