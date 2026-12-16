import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb } from '@/db';
import { getCurrentCustomer } from '@/lib/auth';
import { enforceRateLimit, getClientIp } from '@/lib/rate-limit';
import { handleApiError } from '@/lib/rbac';
import { indianPhoneSchema, subscriberSchema } from '@/lib/validators';

export const dynamic = 'force-dynamic';

const emailSchema = z
  .string()
  .trim()
  .email('Enter a valid email address')
  .transform((e) => e.toLowerCase());

export async function POST(request: NextRequest) {
  try {
    const db = getDb();
    const ip = getClientIp(request);
    await enforceRateLimit(db, `subscribers:${ip}`, 20, 300);

    const body = await request.json().catch(() => ({}));
    const parsed = subscriberSchema.parse(body);

    const normalizedContact =
      parsed.channel === 'whatsapp'
        ? indianPhoneSchema.parse(parsed.contact)
        : emailSchema.parse(parsed.contact);

    const customer = await getCurrentCustomer();
    const nowIso = new Date().toISOString();
    const purpose =
      parsed.channel === 'whatsapp' ? 'marketing_whatsapp' : 'marketing_email';

    await db.run(
      `INSERT INTO subscribers (channel, contact, source, is_active, created_at)
       VALUES (?, ?, ?, 1, ?)
       ON CONFLICT(contact) DO UPDATE SET
         channel = EXCLUDED.channel,
         source = EXCLUDED.source,
         is_active = 1`,
      parsed.channel,
      normalizedContact,
      parsed.source,
      nowIso
    );

    await db.run(
      `INSERT INTO consents (
         customer_id, contact, purpose, policy_version, granted, ip_address, consented_at, withdrawn_at
       ) VALUES (?, ?, ?, '2026-12', 1, ?, ?, NULL)`,
      customer?.id ?? null,
      normalizedContact,
      purpose,
      ip,
      nowIso
    );

    return NextResponse.json(
      {
        subscribed: true,
        channel: parsed.channel,
        contact: normalizedContact,
        message:
          parsed.channel === 'whatsapp'
            ? 'Subscribed to ALNOOR VIP WhatsApp updates!'
            : 'Subscribed to ALNOOR email lookbook updates!',
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
