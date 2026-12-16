import type { Metadata } from 'next';
import { Suspense } from 'react';
import { getDb, getPublicStoreSettings } from '@/db';
import { buildWhatsAppLink } from '@/lib/adapters/whatsapp';
import { getCurrentCustomer, verifyReceiptToken } from '@/lib/auth';
import type { OrderItemRow, OrderRow } from '@/types/domain';
import ThankYouClient from './ThankYouClient';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Order Confirmed | ALNOOR',
  description: 'Thank you for shopping with ALNOOR. View your order confirmation and GST summary.',
};

export default async function ThankYouPage(props: {
  searchParams: Promise<{ orderNumber?: string; token?: string }>;
}) {
  const { orderNumber, token } = await props.searchParams;
  const cleanOrderNumber = (orderNumber || '').trim();
  const cleanToken = (token || '').trim();

  const db = getDb();
  const [settings, customer] = await Promise.all([
    getPublicStoreSettings(db),
    getCurrentCustomer(),
  ]);

  let authorizedOrder: Omit<OrderRow, 'receipt_token'> | null = null;
  let items: Array<OrderItemRow & { image_url: string }> = [];
  let receiptPrivate = false;

  if (cleanOrderNumber) {
    const foundOrder = await db.get<OrderRow>(
      'SELECT * FROM orders WHERE UPPER(order_number) = UPPER(?) LIMIT 1',
      cleanOrderNumber
    );

    if (foundOrder) {
      const hasValidToken = Boolean(
        foundOrder.receipt_token &&
          verifyReceiptToken(cleanToken, foundOrder.receipt_token)
      );
      const isOwner = Boolean(
        customer &&
          ((foundOrder.customer_id !== null && customer.id === foundOrder.customer_id) ||
            customer.phone === foundOrder.customer_phone)
      );
      const isLegacyLoggedIn = Boolean(customer && !foundOrder.receipt_token);

      if (hasValidToken || isOwner || isLegacyLoggedIn) {
        const { receipt_token: _ignoredToken, ...safeOrder } = foundOrder;
        void _ignoredToken;
        authorizedOrder = safeOrder;
        items = await db.all<OrderItemRow & { image_url: string }>(
          `SELECT oi.*,
                  COALESCE(
                    (SELECT url FROM product_images pi
                     WHERE pi.product_id = oi.product_id
                     ORDER BY pi.is_primary DESC, pi.sort_order ASC, pi.id ASC
                     LIMIT 1),
                    ''
                  ) AS image_url
           FROM order_items oi
           WHERE oi.order_id = ?
           ORDER BY oi.id ASC`,
          foundOrder.id
        );
      } else {
        receiptPrivate = true;
      }
    } else {
      receiptPrivate = true;
    }
  }

  const storeWhatsApp = settings.whatsapp_number || '919876543210';
  const waHref = authorizedOrder
    ? buildWhatsAppLink(
        storeWhatsApp,
        `Assalamu Alaikum ALNOOR! I just placed order ${authorizedOrder.order_number} (₹${authorizedOrder.total}) for ${authorizedOrder.shipping_city}. Please share dispatch updates.`
      )
    : buildWhatsAppLink(
        storeWhatsApp,
        `Assalamu Alaikum ALNOOR! I would like an update on my recent order.`
      );

  return (
    <Suspense
      fallback={
        <div className="container" style={{ paddingBlock: '64px', textAlign: 'center' }}>
          <p style={{ color: 'var(--color-muted)' }}>Loading your order confirmation...</p>
        </div>
      }
    >
      <ThankYouClient
        order={authorizedOrder}
        items={items}
        whatsappHref={waHref}
        gstin={settings.gstin || '24AABCA9999K1Z5'}
        receiptPrivate={receiptPrivate}
      />
    </Suspense>
  );
}
