import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import { getCurrentCustomer, isStrictProductionMode } from '@/lib/auth';
import AccountLoginClient from './AccountLoginClient';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Sign In with Mobile OTP | ALNOOR',
  description: 'Sign in or register with your 10-digit Indian mobile number to view ALNOOR orders, GST invoices, and saved addresses.',
};

export default async function AccountLoginPage(props: {
  searchParams: Promise<{ next?: string }>;
}) {
  const customer = await getCurrentCustomer();
  const { next } = await props.searchParams;

  if (customer) {
    const safeNext =
      next && next.startsWith('/') && !next.startsWith('//') ? next : '/account';
    redirect(safeNext);
  }

  const showDemoHint = !isStrictProductionMode();

  return (
    <Suspense
      fallback={
        <div className="container" style={{ paddingBlock: '64px', textAlign: 'center' }}>
          <p style={{ color: 'var(--color-muted)' }}>Loading login...</p>
        </div>
      }
    >
      <AccountLoginClient showDemoHint={showDemoHint} />
    </Suspense>
  );
}
