import type { Metadata } from 'next';
import { Suspense } from 'react';
import { getDb, getPublicStoreSettings } from '@/db';
import { getCurrentCustomer } from '@/lib/auth';
import type { AddressRow } from '@/types/domain';
import CheckoutClient from './CheckoutClient';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Checkout | ALNOOR',
  description: 'Complete your ALNOOR order with UPI, Card, Netbanking (5% instant prepaid discount) or Cash on Delivery across India.',
};

export default async function CheckoutPage() {
  const customer = await getCurrentCustomer();
  const db = getDb();
  const [settings, savedAddresses] = await Promise.all([
    getPublicStoreSettings(db),
    customer
      ? db.all<AddressRow>(
          'SELECT * FROM addresses WHERE customer_id = ? ORDER BY is_default DESC, id DESC',
          customer.id
        )
      : Promise.resolve([] as AddressRow[]),
  ]);

  return (
    <Suspense
      fallback={
        <div className="container" style={{ paddingBlock: '64px', textAlign: 'center' }}>
          <p style={{ color: 'var(--color-muted)' }}>Preparing secure checkout...</p>
        </div>
      }
    >
      <CheckoutClient
        initialCustomer={
          customer
            ? {
                name: customer.name,
                phone: customer.phone,
                email: customer.email ?? '',
              }
            : null
        }
        initialAddresses={savedAddresses}
        codMaxAmount={Number(settings.cod_max_amount ?? 5000)}
        codEnabled={(settings.cod_enabled ?? 'true') === 'true'}
        prepaidDiscountPct={Number(settings.prepaid_discount_pct ?? 5)}
      />
    </Suspense>
  );
}
