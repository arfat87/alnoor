import type { Metadata } from 'next';
import { Suspense } from 'react';
import { getDb, getPublicStoreSettings } from '@/db';
import TrackOrderClient from './TrackOrderClient';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Track Your Order | ALNOOR',
  description: 'Track your ALNOOR order status, courier AWB number, and delivery timeline in real time.',
};

export default async function TrackOrderPage() {
  const db = getDb();
  const settings = await getPublicStoreSettings(db);

  return (
    <Suspense
      fallback={
        <div className="container" style={{ paddingBlock: '64px', textAlign: 'center' }}>
          <p style={{ color: 'var(--color-muted)' }}>Loading order tracker...</p>
        </div>
      }
    >
      <TrackOrderClient storeWhatsApp={settings.whatsapp_number || '919876543210'} />
    </Suspense>
  );
}
