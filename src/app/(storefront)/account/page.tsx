import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getDb } from '@/db';
import { getCurrentCustomer } from '@/lib/auth';
import { AccountPrivacyCard } from '@/components/storefront/AccountPrivacyCard';
import AccountShell from './_components/AccountShell';
import AccountProfileClient from './AccountProfileClient';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'My Account | ALNOOR',
  description: 'Manage your ALNOOR profile, orders, GST invoices, and saved Indian delivery addresses.',
};

export default async function AccountPage() {
  const customer = await getCurrentCustomer();
  if (!customer) {
    redirect('/account/login?next=/account');
  }

  const db = getDb();
  const [orderStats, addressStats] = await Promise.all([
    db.get<{ count: number }>(
      `SELECT COUNT(*) AS count
       FROM orders
       WHERE customer_id = ? OR customer_phone = ?`,
      customer.id,
      customer.phone
    ),
    db.get<{ count: number }>(
      `SELECT COUNT(*) AS count FROM addresses WHERE customer_id = ?`,
      customer.id
    ),
  ]);

  let parsedTags: string[] = [];
  try {
    parsedTags = JSON.parse(customer.tags || '[]') as string[];
  } catch {
    parsedTags = [];
  }

  return (
    <AccountShell
      active="profile"
      customerName={customer.name}
      customerPhone={customer.phone}
    >
      <AccountProfileClient
        initialCustomer={{
          name: customer.name,
          phone: customer.phone,
          email: customer.email ?? '',
          tags: parsedTags,
        }}
        ordersCount={Number(orderStats?.count ?? 0)}
        addressesCount={Number(addressStats?.count ?? 0)}
      />
      <AccountPrivacyCard />
    </AccountShell>
  );
}
