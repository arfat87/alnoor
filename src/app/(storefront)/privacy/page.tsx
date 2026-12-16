import type { Metadata } from 'next';
import Link from 'next/link';
import { getDb, getPublicStoreSettings } from '@/db';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Privacy Policy (DPDP Aligned) | ALNOOR',
  description: 'How ALNOOR collects, uses, and protects your personal information in compliance with India’s DPDP Act, 2023.',
};

export default async function PrivacyPolicyPage() {
  const db = getDb();
  const settings = await getPublicStoreSettings(db);

  const legalEntity = settings.legal_entity_name || 'ALNOOR Textile Craft Private Limited';
  const grievanceName = settings.grievance_officer_name || 'Zainab Shaikh';
  const grievanceDesignation =
    settings.grievance_officer_designation || 'Compliance & Customer Care Lead';
  const grievanceEmail = settings.grievance_officer_email || 'grievance@alnoorindia.in';
  const grievancePhone =
    settings.grievance_officer_phone || settings.whatsapp_number || '919876543210';
  const grievanceAddress =
    settings.grievance_address || 'Ring Road Textile Market, Surat, Gujarat 395002';

  return (
    <div className="container" style={{ paddingBlock: '48px 80px', maxWidth: '840px', display: 'grid', gap: '24px' }}>
      <div style={{ borderBottom: '1px solid var(--color-border-cream)', paddingBottom: '18px' }}>
        <p className="eyebrow">Legal &amp; Data Protection</p>
        <h1 className="section-title" style={{ marginTop: '6px' }}>
          Privacy Policy
        </h1>
        <p style={{ color: 'var(--color-muted)', marginTop: '6px', fontSize: '14px' }}>
          {legalEntity} · Aligned with the Digital Personal Data Protection (DPDP) Act, 2023 (India)
        </p>
      </div>

      <div className="surface-card" style={{ display: 'grid', gap: '18px', fontSize: '15px', lineHeight: 1.7 }}>
        <section style={{ display: 'grid', gap: '6px' }}>
          <h2 className="font-display" style={{ fontSize: '24px', color: 'var(--color-maroon)' }}>
            1. Information We Collect &amp; Purpose Limitation
          </h2>
          <p style={{ color: 'var(--color-muted)' }}>
            When you browse or place an order with ALNOOR, we collect only the details strictly required to fulfill your order, verify your mobile OTP session, deliver your parcel across India, and issue CGST-compliant tax invoices: your name, 10-digit Indian mobile number, optional email address, and shipping address. Optional marketing or cart-reminder messages are sent only when you affirmatively opt in.
          </p>
        </section>

        <section style={{ display: 'grid', gap: '6px' }}>
          <h2 className="font-display" style={{ fontSize: '24px', color: 'var(--color-maroon)' }}>
            2. Payments, Cookies &amp; India Data Residency
          </h2>
          <p style={{ color: 'var(--color-muted)' }}>
            Prepaid transactions (UPI, Cards, Netbanking) are processed through Razorpay’s RBI-compliant payment infrastructure; ALNOOR never stores your card numbers or UPI PINs. Our primary customer database and uploaded media are hosted in India on Supabase Mumbai (<code>ap-south-1</code>), and transactional OTP SMS messages are routed via MSG91 (TRAI DLT-registered Indian gateway). We use essential HTTP-only session cookies to maintain your shopping bag, wishlist, and signed-in account.
          </p>
        </section>

        <section style={{ display: 'grid', gap: '6px' }}>
          <h2 className="font-display" style={{ fontSize: '24px', color: 'var(--color-maroon)' }}>
            3. Sharing with Logistics &amp; Statutory Partners
          </h2>
          <p style={{ color: 'var(--color-muted)' }}>
            Your shipping details are shared strictly with Indian courier partners (Delhivery, Blue Dart, DTDC, Xpressbees / Shiprocket) and transactional notification providers (MSG91 / WhatsApp / Email) solely to fulfill, ship, and update you on your order. We never sell personal data to third-party data brokers.
          </p>
        </section>

        <section style={{ display: 'grid', gap: '6px' }}>
          <h2 className="font-display" style={{ fontSize: '24px', color: 'var(--color-maroon)' }}>
            4. Data Retention Summary (DPDP Act)
          </h2>
          <ul style={{ paddingLeft: '20px', listStyle: 'disc', display: 'grid', gap: '6px', color: 'var(--color-muted)' }}>
            <li><strong>Customer Profile &amp; Saved Addresses:</strong> Retained while your account is active, and erased promptly upon your self-service deletion request.</li>
            <li><strong>Tax Invoices &amp; Order Accounting Records:</strong> Retained for 8 financial years in accordance with India’s CGST Act and Income Tax Act; if you erase your account, personal profile links are anonymized while statutory invoice records are preserved.</li>
            <li><strong>Mobile OTP &amp; Session Tokens:</strong> One-time passwords expire within 10 minutes; signed-in sessions expire automatically or immediately on logout/erasure.</li>
            <li><strong>Marketing Subscriptions:</strong> Retained until you opt out or delete your account.</li>
          </ul>
        </section>

        <section style={{ display: 'grid', gap: '6px' }}>
          <h2 className="font-display" style={{ fontSize: '24px', color: 'var(--color-maroon)' }}>
            5. Self-Service Data Export, Erasure &amp; Grievance Officer
          </h2>
          <p style={{ color: 'var(--color-muted)' }}>
            Under India’s DPDP Act, 2023, you can export a copy of your personal data in JSON format or permanently delete your account at any time directly from{' '}
            <Link href="/account" style={{ color: 'var(--color-maroon)', fontWeight: 600, textDecoration: 'underline' }}>
              My Account → Privacy &amp; Data Rights
            </Link>.
          </p>
          <p style={{ color: 'var(--color-muted)' }}>
            For privacy requests, consent withdrawal, or statutory grievances under the Consumer Protection (E-Commerce) Rules, 2020, contact our Grievance Officer:
          </p>
          <div style={{ padding: '14px 16px', backgroundColor: 'var(--color-cream)', border: '1px solid var(--color-border-cream)', fontSize: '14px', display: 'grid', gap: '4px' }}>
            <p><strong>Grievance Officer:</strong> {grievanceName}</p>
            <p><strong>Designation:</strong> {grievanceDesignation}</p>
            <p>
              <strong>Email:</strong>{' '}
              <a href={`mailto:${grievanceEmail}`} style={{ color: 'var(--color-maroon)', textDecoration: 'underline' }}>
                {grievanceEmail}
              </a>
            </p>
            <p><strong>Phone:</strong> +{grievancePhone}</p>
            <p><strong>Address:</strong> {grievanceAddress}</p>
          </div>
        </section>
      </div>
    </div>
  );
}
