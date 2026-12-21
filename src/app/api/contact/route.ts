import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/db';
import { getCurrentCustomer } from '@/lib/auth';
import { enforceRateLimit, getClientIp } from '@/lib/rate-limit';
import { handleApiError } from '@/lib/rbac';
import { contactMessageSchema } from '@/lib/validators';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const db = getDb();
    const ip = getClientIp(request);
    await enforceRateLimit(db, `contact:${ip}`, 15, 300);

    const body = await request.json().catch(() => ({}));
    const parsed = contactMessageSchema.parse(body);

    const customer = await getCurrentCustomer();
    const nowIso = new Date().toISOString();

    const res = await db.run(
      `INSERT INTO contact_messages (name, phone, email, subject, message, status, created_at)
       VALUES (?, ?, ?, ?, ?, 'new', ?)`,
      parsed.name,
      parsed.phone,
      parsed.email,
      parsed.subject,
      parsed.message,
      nowIso
    );

    await db.run(
      `INSERT INTO consents (
         customer_id, contact, purpose, policy_version, granted, ip_address, consented_at
       ) VALUES (?, ?, 'contact_grievance', '2026-12', 1, ?, ?)`,
      customer?.id ?? null,
      parsed.phone,
      ip,
      nowIso
    );

    return NextResponse.json(
      {
        ok: true,
        id: Number(res.lastInsertRowid),
        message: 'Thank you for contacting ALNOOR. Our Kolkata team will reply shortly.',
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
