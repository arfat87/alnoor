import type { Metadata } from 'next';
import { getDb, getPublicStoreSettings } from '@/db';
import { buildWhatsAppLink } from '@/lib/adapters/whatsapp';
import ContactFormClient from './ContactFormClient';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Contact Us & Grievance Officer | ALNOOR',
  description:
    'Reach ALNOOR Customer Care on WhatsApp, email, or via our Surat office. View statutory Indian Grievance Officer contact details.',
};

export default async function ContactPage() {
  const db = getDb();
  const settings = await getPublicStoreSettings(db);

  const whatsappNum = settings.whatsapp_number || '919876543210';
  const supportEmail = settings.support_email || 'care@alnoorindia.in';
  const grievanceName = settings.grievance_officer_name || 'Zainab Shaikh';
  const grievanceDesignation =
    settings.grievance_officer_designation || 'Compliance & Customer Care Lead';
  const grievanceEmail = settings.grievance_officer_email || 'grievance@alnoorindia.in';
  const grievancePhone = settings.grievance_officer_phone || whatsappNum;
  const grievanceAddress =
    settings.grievance_address || 'Ring Road Textile Market, Surat, Gujarat 395002';

  const whatsappHref = buildWhatsAppLink(
    whatsappNum,
    'Assalamu Alaikum ALNOOR! I have a question about an order or ensemble.'
  );

  return (
    <div className="container" style={{ paddingBlock: '48px 80px', display: 'grid', gap: '32px' }}>
      <div style={{ borderBottom: '1px solid var(--color-border-cream)', paddingBottom: '20px' }}>
        <p className="eyebrow">Concierge &amp; Support</p>
        <h1 className="section-title" style={{ marginTop: '6px' }}>
          Contact ALNOOR
        </h1>
        <p style={{ color: 'var(--color-muted)', marginTop: '6px', maxWidth: '640px' }}>
          Questions about sizing, unstitched yardage, bulk festive orders, or an existing shipment? Our Surat team responds Monday to Saturday, 10 AM – 7 PM IST.
        </p>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '28px', alignItems: 'start' }}>
        <ContactFormClient />

        <aside style={{ display: 'grid', gap: '20px' }}>
          <div className="surface-card" style={{ display: 'grid', gap: '10px' }}>
            <span className="eyebrow" style={{ fontSize: '11px' }}>Direct Channels</span>
            <h2 className="font-display" style={{ fontSize: '26px', color: 'var(--color-maroon)' }}>
              WhatsApp &amp; Email Care
            </h2>
            <p style={{ fontSize: '14px', color: 'var(--color-muted)' }}>
              WhatsApp Concierge: <strong>+{whatsappNum}</strong>
            </p>
            <p style={{ fontSize: '14px', color: 'var(--color-muted)' }}>
              Support Email: <a href={`mailto:${supportEmail}`} style={{ color: 'var(--color-maroon)', textDecoration: 'underline' }}>{supportEmail}</a>
            </p>
            <p style={{ fontSize: '14px', color: 'var(--color-muted)' }}>
              Atelier Address: {grievanceAddress}
            </p>
            <div style={{ paddingTop: '6px' }}>
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-secondary btn-sm"
              >
                Chat on WhatsApp
              </a>
            </div>
          </div>

          <div className="surface-card" style={{ display: 'grid', gap: '8px', backgroundColor: 'var(--color-surface)' }}>
            <span className="eyebrow" style={{ fontSize: '11px' }}>
              Consumer Protection (E-Commerce) Rules, 2020
            </span>
            <h2 className="font-display" style={{ fontSize: '24px', color: 'var(--color-maroon)' }}>
              Grievance Officer
            </h2>
            <p style={{ fontSize: '14px' }}>
              <strong>Name:</strong> {grievanceName} ({grievanceDesignation})
            </p>
            <p style={{ fontSize: '14px' }}>
              <strong>Phone:</strong> +{grievancePhone}
            </p>
            <p style={{ fontSize: '14px' }}>
              <strong>Email:</strong>{' '}
              <a href={`mailto:${grievanceEmail}`} style={{ color: 'var(--color-maroon)', textDecoration: 'underline' }}>
                {grievanceEmail}
              </a>
            </p>
            <p style={{ fontSize: '14px', color: 'var(--color-muted)' }}>
              <strong>Office:</strong> {grievanceAddress}
            </p>
            <p style={{ fontSize: '12px', color: 'var(--color-muted)', marginTop: '4px' }}>
              GSTIN: {settings.gstin || '24AABCA9999K1Z5'} · Grievances are acknowledged within 48 hours and resolved within 14 working days.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
