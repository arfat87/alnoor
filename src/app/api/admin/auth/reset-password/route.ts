import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb } from '@/db';
import { hashPassword, verifyOtpHash } from '@/lib/auth';
import { enforceRateLimit, getClientIp } from '@/lib/rate-limit';
import { handleApiError } from '@/lib/rbac';
import type { OtpCodeRow, StaffUserRow } from '@/types/domain';

export const dynamic = 'force-dynamic';

const resetPasswordSchema = z.object({
  email: z
    .string()
    .trim()
    .email('Valid staff email is required')
    .transform((v) => v.toLowerCase()),
  code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit reset code'),
  newPassword: z
    .string()
    .min(8, 'New password must be at least 8 characters long')
    .max(128, 'Password is too long'),
});

export async function POST(request: Request) {
  try {
    const db = getDb();
    const ip = getClientIp(request);
    await enforceRateLimit(db, `admin_reset:${ip}`, 12, 300);

    const body = await request.json();
    const { email, code, newPassword } = resetPasswordSchema.parse(body);

    const user = await db.get<StaffUserRow>(
      'SELECT * FROM staff_users WHERE LOWER(email) = ? AND is_active = 1 LIMIT 1',
      email
    );

    if (!user) {
      return NextResponse.json(
        { error: 'Invalid or expired reset code', code: 'INVALID_RESET_CODE' },
        { status: 400 }
      );
    }

    const key = `admin_reset:${email}`;
    const otpRow = await db.get<OtpCodeRow>(
      `SELECT * FROM otp_codes
       WHERE phone = ? AND purpose = 'login' AND consumed_at IS NULL
       ORDER BY id DESC LIMIT 1`,
      key
    );

    if (!otpRow) {
      return NextResponse.json(
        { error: 'Invalid or expired reset code. Request a new code.', code: 'INVALID_RESET_CODE' },
        { status: 400 }
      );
    }

    if (new Date(otpRow.expires_at).getTime() < Date.now()) {
      return NextResponse.json(
        { error: 'Reset code has expired. Please request a new code.', code: 'EXPIRED_RESET_CODE' },
        { status: 400 }
      );
    }

    if (otpRow.attempts >= 5) {
      return NextResponse.json(
        { error: 'Too many incorrect attempts. Please request a new code.', code: 'TOO_MANY_ATTEMPTS' },
        { status: 429 }
      );
    }

    const valid = verifyOtpHash(code, otpRow.code);
    if (!valid) {
      await db.run('UPDATE otp_codes SET attempts = attempts + 1 WHERE id = ?', otpRow.id);
      return NextResponse.json(
        { error: 'Incorrect reset code. Please try again.', code: 'INVALID_RESET_CODE' },
        { status: 400 }
      );
    }

    const nowIso = new Date().toISOString();
    const passwordHash = await hashPassword(newPassword);

    await db.transaction(async (tx) => {
      await tx.run('UPDATE otp_codes SET consumed_at = ? WHERE id = ?', nowIso, otpRow.id);
      await tx.run(
        'UPDATE staff_users SET password_hash = ? WHERE id = ?',
        passwordHash,
        user.id
      );
      await tx.run(
        "DELETE FROM sessions WHERE subject_type = 'staff' AND subject_id = ?",
        user.id
      );
    });

    return NextResponse.json({
      ok: true,
      message: 'Password updated successfully. You can now sign in with your new password.',
    });
  } catch (err) {
    return handleApiError(err);
  }
}
