import { NextResponse } from 'next/server';
import { getDb } from '@/db';
import { buildAbandonedCartWhatsAppLink } from '@/lib/adapters/whatsapp';
import { notifyOrderLifecycle } from '@/lib/notifications';
import { ApiError, handleApiError, hasPermission, requireAnyStaffPermission } from '@/lib/rbac';
import type { AbandonedCheckoutRow, AbandonedCheckoutStatus } from '@/types/domain';
import { parsePositiveIntId } from '@/app/api/admin/_helpers';

export const dynamic = 'force-dynamic';

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    // M1: Require order-write capability (orders:confirm_cod) or marketing:write — blocks Packing staff
    const { staff } = await requireAnyStaffPermission(['orders:confirm_cod', 'marketing:write']);
    const { id } = await context.params;
    const abandonedId = parsePositiveIntId(id, 'abandoned checkout ID');

    const db = getDb();
    const row = await db.get<AbandonedCheckoutRow>(
      'SELECT * FROM abandoned_checkouts WHERE id = ?',
      abandonedId
    );

    if (!row) {
      throw new ApiError('Abandoned checkout not found', 404, 'NOT_FOUND');
    }
    if (row.status === 'recovered') {
      throw new ApiError('Checkout has already been recovered', 400, 'ALREADY_RECOVERED');
    }
    if (!row.phone) {
      throw new ApiError('Customer phone number is missing on this abandoned checkout', 400, 'MISSING_PHONE');
    }

    const nextStatus: AbandonedCheckoutStatus =
      row.status === 'open'
        ? 'reminded_1h'
        : row.status === 'reminded_1h'
        ? 'reminded_24h'
        : row.status;

    const nowIso = new Date().toISOString();
    await db.run(
      `UPDATE abandoned_checkouts
       SET status = ?, last_reminded_at = ?, updated_at = ?
       WHERE id = ?`,
      nextStatus,
      nowIso,
      nowIso,
      abandonedId
    );

    const updated = (await db.get<AbandonedCheckoutRow>(
      'SELECT * FROM abandoned_checkouts WHERE id = ?',
      abandonedId
    ))!;

    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
    const whatsappUrl = buildAbandonedCartWhatsAppLink({
      customerPhone: row.phone,
      customerName: row.customer_name || undefined,
      subtotal: row.subtotal,
      checkoutUrl: `${siteUrl}/checkout`,
    });

    await notifyOrderLifecycle({
      eventType: 'abandoned_cart_reminder',
      recipientPhone: row.phone,
      recipientEmail: row.email || undefined,
      orderId: null,
      payload: {
        abandonedId: row.id,
        customerName: row.customer_name,
        subtotal: row.subtotal,
        reminderStage: nextStatus,
        whatsappUrl,
      },
      db,
    });

    const canReadOrders = hasPermission(staff.role, 'orders:read');
    if (!canReadOrders) {
      return NextResponse.json({
        abandoned: {
          id: updated.id,
          status: updated.status,
          subtotal: updated.subtotal,
          last_reminded_at: updated.last_reminded_at,
          created_at: updated.created_at,
          updated_at: updated.updated_at,
        },
        whatsappUrl: null,
      });
    }

    return NextResponse.json({
      abandoned: updated,
      whatsappUrl,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
