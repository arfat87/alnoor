import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb } from '@/db';
import { buildWhatsAppLink } from '@/lib/adapters/whatsapp';
import { logNotificationEvent } from '@/lib/notifications';
import { handleApiError, requireStaff } from '@/lib/rbac';
import type { SubscriberRow } from '@/types/domain';

export const dynamic = 'force-dynamic';

const broadcastSchema = z.object({
  channel: z.enum(['whatsapp', 'email']),
  subject: z.string().trim().max(160).optional().default('ALNOOR New Arrivals & Festive Offers'),
  message: z.string().trim().min(5, 'Broadcast message is required').max(1500),
});

export async function POST(request: Request) {
  try {
    await requireStaff('marketing:write');
    const body = await request.json();
    const { channel, subject, message } = broadcastSchema.parse(body);

    const db = getDb();
    const recipients = await db.all<SubscriberRow>(
      'SELECT * FROM subscribers WHERE channel = ? AND is_active = 1 ORDER BY id ASC',
      channel
    );

    const links: Array<{ contact: string; whatsappUrl?: string }> = [];

    for (const sub of recipients) {
      const whatsappUrl =
        channel === 'whatsapp' ? buildWhatsAppLink(sub.contact, message) : undefined;

      await logNotificationEvent({
        eventType: 'order_placed',
        channel,
        recipient: sub.contact,
        orderId: null,
        payload: {
          broadcast: true,
          subject,
          message,
          whatsappUrl,
        },
        status: 'sent_sandbox',
        db,
      });

      links.push({
        contact: sub.contact,
        ...(whatsappUrl ? { whatsappUrl } : {}),
      });
    }

    return NextResponse.json({
      ok: true,
      channel,
      sentCount: recipients.length,
      status: 'sent_sandbox',
      recipients: links,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
