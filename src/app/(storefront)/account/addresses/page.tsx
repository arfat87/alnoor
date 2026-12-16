import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getDb } from '@/db';
import { getCurrentCustomer } from '@/lib/auth';
import type { AddressRow } from '@/types/domain';
import AccountShell from '../_components/AccountShell';
import AddressesClient from './AddressesClient';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Saved Addresses | ALNOOR',
  description: 'Manage your saved Indian delivery addresses for faster checkout at ALNOOR.',
};

export default async function AccountAddressesPage() {
  const customer = await getCurrentCustomer();
  if (!customer) {
    redirect('/account/login?next=/account/addresses');
  }

  const db = getDb();
  const addresses = await db.all<AddressRow>(
    `SELECT * FROM addresses
     WHERE customer_id = ?
     ORDER BY is_default DESC, id DESC`,
    customer.id
  );

  return (
    <AccountShell
      active="addresses"
      customerName={customer.name}
      customerPhone={customer.phone}
    >
      <AddressesClient
        initialAddresses={addresses}
        defaultName={customer.name}
        defaultPhone={customer.phone}
      />
    </AccountShell>
  );
}
