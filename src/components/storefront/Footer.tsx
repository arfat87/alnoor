import Link from 'next/link';
import { buildWhatsAppLink } from '@/lib/adapters/whatsapp';

export interface FooterProps {
  storeName?: string;
  footerTagline?: string;
  footerCopyright?: string;
  footerPaymentNote?: string;
  whatsappNumber: string;
  supportEmail: string;
}

const DEFAULT_FOOTER_TAGLINE =
  'Designed in the Pakistani style · Made in India. Dispatched pan-India from Kolkata, West Bengal.';
const DEFAULT_FOOTER_COPYRIGHT =
  '© 2026 ALNOOR India · Designed in the Pakistani style · Made in India';
const DEFAULT_FOOTER_PAYMENT_NOTE =
  'UPI · Cards · Net Banking · Cash on Delivery · GST Compliant';

export function Footer({
  storeName = 'ALNOOR',
  footerTagline,
  footerCopyright,
  footerPaymentNote,
  whatsappNumber,
  supportEmail,
}: FooterProps) {
  const displayWa = whatsappNumber.startsWith('91') && whatsappNumber.length === 12
    ? `+91 ${whatsappNumber.slice(2, 7)} ${whatsappNumber.slice(7)}`
    : whatsappNumber;

  const waHref = buildWhatsAppLink(
    whatsappNumber,
    'Assalamu Alaikum ALNOOR! I have a question about your Pakistani-style suits made in India.'
  );

  return (
    <footer className="storefront-footer no-print">
      <div className="footer-inner">
        <div className="footer-brand">
          <div className="footer-wordmark">{storeName || 'ALNOOR'}</div>
          <p className="footer-tagline">
            {footerTagline?.trim() || DEFAULT_FOOTER_TAGLINE}
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-gold btn-sm"
            >
              WhatsApp: {displayWa}
            </a>
          </div>
          <p style={{ marginTop: 12, fontSize: 13, color: 'var(--color-soft-sand)' }}>
            Support: <a href={`mailto:${supportEmail}`}>{supportEmail}</a>
          </p>
        </div>

        <div className="footer-columns">
          <div className="footer-col">
            <div className="footer-col-title">Shop</div>
            <Link href="/collections/new-arrivals">New Arrivals</Link>
            <Link href="/collections/winter">Winter Edit</Link>
            <Link href="/collections/winter-khaddar">Winter Khaddar</Link>
            <Link href="/collections/chiffon-formals">Chiffon &amp; Formals</Link>
            <Link href="/collections/cotton-lawn">Cotton &amp; Lawn</Link>
            <Link href="/collections/unstitched">Unstitched</Link>
            <Link href="/collections/sale">Seasonal Sale</Link>
          </div>

          <div className="footer-col">
            <div className="footer-col-title">Customer Care</div>
            <Link href="/track-order">Track Order</Link>
            <Link href="/size-guide">Size Guide</Link>
            <Link href="/fabric-care">Fabric Care</Link>
            <Link href="/shipping-policy">Shipping Policy</Link>
            <Link href="/returns">Returns &amp; Exchanges</Link>
            <Link href="/faq">FAQ</Link>
          </div>

          <div className="footer-col">
            <div className="footer-col-title">ALNOOR</div>
            <Link href="/about">About Us</Link>
            <Link href="/blog">Lookbook &amp; Journal</Link>
            <Link href="/contact">Contact &amp; Grievance</Link>
            <Link href="/privacy">Privacy Policy</Link>
            <Link href="/terms">Terms &amp; Conditions</Link>
            <Link href="/account">Customer Account</Link>
          </div>
        </div>
      </div>

      <div className="footer-bottom">
        <span>{footerCopyright?.trim() || DEFAULT_FOOTER_COPYRIGHT}</span>
        <span>{footerPaymentNote?.trim() || DEFAULT_FOOTER_PAYMENT_NOTE}</span>
      </div>
    </footer>
  );
}
