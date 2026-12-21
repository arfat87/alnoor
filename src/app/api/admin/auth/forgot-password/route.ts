import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb, getStoreSettings } from '@/db';
import { hashOtp, isStrictProductionMode } from '@/lib/auth';
import { enforceRateLimit, getClientIp } from '@/lib/rate-limit';
import { handleApiError } from '@/lib/rbac';
import type { StaffUserRow } from '@/types/domain';

export const dynamic = 'force-dynamic';

const forgotPasswordSchema = z.object({
  email: z
    .string()
    .trim()
    .email('Please enter a valid staff email')
    .transform((v) => v.toLowerCase()),
});

export async function POST(request: Request) {
  try {
    const db = getDb();
    const ip = getClientIp(request);
    await enforceRateLimit(db, `admin_forgot:${ip}`, 8, 300);

    const body = await request.json();
    const { email } = forgotPasswordSchema.parse(body);

    const user = await db.get<StaffUserRow>(
      'SELECT * FROM staff_users WHERE LOWER(email) = ? AND is_active = 1 LIMIT 1',
      email
    );

    const genericMessage =
      'If an active staff account exists for this email, a 6-digit password reset code has been sent.';

    if (!user) {
      return NextResponse.json({
        ok: true,
        delivery: 'none',
        message: genericMessage,
      });
    }

    const code = String(crypto.randomInt(100000, 1000000));
    const codeHash = hashOtp(code);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 10 * 60 * 1000).toISOString();
    const key = `admin_reset:${email}`;

    // Invalidate any previous unused reset codes for this staff email
    await db.run(
      'UPDATE otp_codes SET consumed_at = ? WHERE phone = ? AND purpose = ? AND consumed_at IS NULL',
      now.toISOString(),
      key,
      'login'
    );

    await db.run(
      `INSERT INTO otp_codes (phone, code, purpose, attempts, expires_at, created_at)
       VALUES (?, ?, 'login', 0, ?, ?)`,
      key,
      codeHash,
      expiresAt,
      now.toISOString()
    );

    const settings = await getStoreSettings();
    const resendKey =
      process.env.RESEND_API_KEY?.trim() || settings.resend_api_key?.trim() || '';

    if (resendKey) {
      const fromEmail =
        process.env.RESEND_FROM_EMAIL?.trim() ||
        `ALNOOR Admin <${settings.support_email?.trim() || 'care@alnoorindia.in'}>`;

      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [user.email],
          subject: 'ALNOOR Admin Password Reset Code',
          html: `<div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:24px;border:1px solid #e6d7c3;border-radius:10px;background:#faf4ea;color:#2b1a1e;">
            <h2 style="color:#5B1A2B;letter-spacing:0.15em;margin-top:0;">ALNOOR</h2>
            <p>Hi ${user.name},</p>
            <p>Use the 6-digit code below to reset your ALNOOR Admin password. This code expires in 10 minutes.</p>
            <div style="font-size:28px;font-weight:700;letter-spacing:0.25em;color:#5B1A2B;padding:14px 20px;background:#ffffff;border:1px solid #d9c5b2;border-radius:8px;text-align:center;margin:18px 0;">${code}</div>
            <p style="font-size:12px;color:#6b555a;">If you did not request this password reset, you can safely ignore this email.</p>
          </div>`,
        }),
      });

      if (res.ok) {
        return NextResponse.json({
          ok: true,
          delivery: 'email',
          message: 'A 6-digit reset code has been sent to your staff email.',
        });
      }
    }

    if (isStrictProductionMode()) {
      return NextResponse.json(
        {
          error:
            'Email delivery (Resend API key) is not configured yet. Please contact the store owner to reset your password.',
          code: 'EMAIL_NOT_CONFIGURED',
        },
        { status: 503 }
      );
    }

    return NextResponse.json({
      ok: true,
      delivery: 'sandbox',
      sandboxCode: code,
      message:
        'Email provider is in sandbox mode — use the 6-digit verification code below to reset your password (expires in 10 min).',
    });
  } catch (err) {
    return handleApiError(err);
  }
}
