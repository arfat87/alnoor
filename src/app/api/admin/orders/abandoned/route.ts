import { NextResponse } from 'next/server';
import { getDb } from '@/db';
import { buildAbandonedCartWhatsAppLink } from '@/lib/adapters/whatsapp';
import { handleApiError, requireStaff } from '@/lib/rbac';
import type { AbandonedCheckoutRow } from '@/types/domain';
import { safeJsonParse } from '@/app/api/admin/_helpers';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    await requireStaff('orders:read');
    const db = getDb();
    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status')?.trim() || '';

    const rows =
      status && status !== 'all'
        ? await db.all<AbandonedCheckoutRow>(
            'SELECT * FROM abandoned_checkouts WHERE status = ? ORDER BY updated_at DESC, id DESC',
            status
          )
        : await db.all<AbandonedCheckoutRow>(
            'SELECT * FROM abandoned_checkouts ORDER BY updated_at DESC, id DESC'
          );

    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';

    const abandonedCheckouts = rows.map((row) => ({
      ...row,
      shipping: safeJsonParse<Record<string, unknown>>(row.shipping_json, {}),
      items: safeJsonParse<Array<Record<string, unknown>>>(row.items_json, []),
      whatsappRemindUrl: row.phone
        ? buildAbandonedCartWhatsAppLink({
            customerPhone: row.phone,
            customerName: row.customer_name || undefined,
            subtotal: row.subtotal,
            checkoutUrl: `${siteUrl}/checkout`,
          })
        : null,
    }));

    return NextResponse.json({ abandonedCheckouts });
  } catch (err) {
    return handleApiError(err);
  }
}
