import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb } from '@/db';
import { enforceRateLimit, getClientIp } from '@/lib/rate-limit';
import { handleApiError } from '@/lib/rbac';
import { indianPhoneSchema } from '@/lib/validators';

export const dynamic = 'force-dynamic';

const unsubscribeSchema = z.object({
  channel: z.enum(['whatsapp', 'email']).optional(),
  contact: z.string().trim().min(5, 'Contact email or phone is required').max(160),
});

const emailSchema = z
  .string()
  .trim()
  .email('Enter a valid email address')
  .transform((e) => e.toLowerCase());

export async function POST(request: NextRequest) {
  try {
    const db = getDb();
    const ip = getClientIp(request);
    await enforceRateLimit(db, `unsubscribe:${ip}`, 20, 300);

    const body = await request.json().catch(() => ({}));
    const parsed = unsubscribeSchema.parse(body);

    const inferredChannel: 'whatsapp' | 'email' =
      parsed.channel ?? (parsed.contact.includes('@') ? 'email' : 'whatsapp');

    const normalizedContact =
      inferredChannel === 'whatsapp'
        ? indianPhoneSchema.parse(parsed.contact)
        : emailSchema.parse(parsed.contact);

    const nowIso = new Date().toISOString();

    await db.transaction(async (tx) => {
      await tx.run(
        `UPDATE subscribers
         SET is_active = 0
         WHERE LOWER(contact) = LOWER(?)`,
        normalizedContact
      );

      await tx.run(
        `UPDATE consents
         SET withdrawn_at = ?, granted = 0
         WHERE LOWER(contact) = LOWER(?)
           AND purpose IN ('marketing_whatsapp', 'marketing_email', 'abandoned_cart_reminder')
           AND withdrawn_at IS NULL`,
        nowIso,
        normalizedContact
      );
    });

    return NextResponse.json({
      ok: true,
      unsubscribed: true,
      channel: inferredChannel,
      contact: normalizedContact,
      message: 'You have been unsubscribed from ALNOOR marketing updates.',
    });
  } catch (err) {
    return handleApiError(err);
  }
}
