'use client';

import { useState } from 'react';

const FAQ_GROUPS = [
  {
    category: 'Origin & Fabrics',
    items: [
      {
        q: 'Where are ALNOOR suits designed and manufactured?',
        a: 'Every ALNOOR piece is Designed in the Pakistani style and Made in India—crafted across Kolkata, Digha, and Egra ateliers with clear Country of Origin: India labelling and GST billing.',
      },
      {
        q: 'What is included in a 3-piece unstitched suit?',
        a: 'Each 3-piece unstitched set includes 2.5 metres of shirt/kameez fabric, 2.5 metres of trouser fabric, and a 2.4–2.5 metre dupatta or winter shawl—enough for custom tailoring up to a 48-inch bust.',
      },
      {
        q: 'Are stitched chiffons lined?',
        a: 'Yes, all ALNOOR stitched chiffon and organza formals include soft, breathable butter-crepe or cotton-silk lining in the shirt and sleeves/bodice as described on each product page.',
      },
    ],
  },
  {
    category: 'Payments, Discounts & GST',
    items: [
      {
        q: 'How does the 5% Prepaid Discount work?',
        a: 'When you choose UPI (GPay, PhonePe, Paytm), Credit/Debit Card, or Netbanking at checkout, an instant 5% discount is automatically applied on top of any active coupon code.',
      },
      {
        q: 'What are the rules for Cash on Delivery (COD)?',
        a: 'Cash on Delivery is available on serviceable pincodes for orders up to ₹5,000. After placing a COD order, we send a quick WhatsApp confirmation prompt before dispatching from Kolkata.',
      },
      {
        q: 'Do you provide a GST Tax Invoice?',
        a: 'Yes. All product prices are inclusive of GST (5% or 12% based on garment HSN 6204/6205/6214). You can print your itemized CGST+SGST or IGST tax invoice directly from your Order Details page.',
      },
    ],
  },
  {
    category: 'Shipping, Tracking & Returns',
    items: [
      {
        q: 'How long does delivery take across India?',
        a: 'Orders ship within 24–48 business hours from Kolkata, West Bengal via Delhivery, Blue Dart, DTDC, or Xpressbees. Metro deliveries arrive in 2–5 business days, and other Indian cities in 3–6 business days.',
      },
      {
        q: 'What is your return and size exchange policy?',
        a: 'We offer a 7-day return window from delivery and a free first size exchange on stitched garments. Unstitched fabric sets can only be returned if completely uncut, unwashed, and unused with original tags.',
      },
    ],
  },
];

export default function FaqAccordionClient() {
  const [openKey, setOpenKey] = useState<string>('Origin & Fabrics-0');

  return (
    <div style={{ display: 'grid', gap: '28px' }}>
      {FAQ_GROUPS.map((group) => (
        <section key={group.category} className="surface-card" style={{ padding: '24px 28px' }}>
          <p className="eyebrow" style={{ marginBottom: '8px' }}>{group.category}</p>
          <div>
            {group.items.map((item, idx) => {
              const key = `${group.category}-${idx}`;
              const isOpen = openKey === key;
              return (
                <div key={key} className="faq-item">
                  <button
                    type="button"
                    className="faq-trigger"
                    aria-expanded={isOpen}
                    onClick={() => setOpenKey(isOpen ? '' : key)}
                  >
                    <span>{item.q}</span>
                    <span style={{ fontSize: '20px', flexShrink: 0 }}>{isOpen ? '−' : '+'}</span>
                  </button>
                  {isOpen && (
                    <div style={{ paddingBottom: '18px', fontSize: '15px', color: 'var(--color-muted)', lineHeight: 1.65 }}>
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
