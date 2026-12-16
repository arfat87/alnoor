import crypto from 'node:crypto';
import { getDb, getStoreSettings, type AlnoorDb } from '@/db';
import { hashOtp, isStrictProductionMode, verifyOtpHash } from '@/lib/auth';
import { ApiError } from '@/lib/rbac';
import { normalizeIndianPhone } from '@/lib/validators';
import type {
  OtpCodeRow,
  OtpPurpose,
  OtpSendResult,
  OtpVerifyResult,
} from '@/types/domain';

interface Msg91Credentials {
  authKey: string;
  templateId: string;
}

const OTP_TTL_MS = 5 * 60 * 1000;
const OTP_RESEND_COOLDOWN_MS = 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;

async function getMsg91Credentials(db?: AlnoorDb): Promise<Msg91Credentials> {
  const envAuthKey = process.env.MSG91_AUTH_KEY?.trim() || '';
  const envTemplateId = process.env.MSG91_TEMPLATE_ID?.trim() || '';

  if (envAuthKey && envTemplateId) {
    return { authKey: envAuthKey, templateId: envTemplateId };
  }

  let settings: Record<string, string> = {};
  try {
    settings = await getStoreSettings(db);
  } catch {
    settings = {};
  }

  return {
    authKey: envAuthKey || settings.msg91_auth_key?.trim() || '',
    templateId: envTemplateId || settings.msg91_template_id?.trim() || '',
  };
}

export async function getOtpMode(db?: AlnoorDb): Promise<'live' | 'sandbox'> {
  const { authKey, templateId } = await getMsg91Credentials(db);
  return authKey && templateId ? 'live' : 'sandbox';
}

export async function sendPhoneOtp(
  phone: string,
  purpose: OtpPurpose
): Promise<OtpSendResult> {
  const normalizedPhone = normalizeIndianPhone(phone);
  const db = getDb();

  const { authKey, templateId } = await getMsg91Credentials(db);
  const mode: 'live' | 'sandbox' = authKey && templateId ? 'live' : 'sandbox';

  if (
    mode === 'sandbox' &&
    isStrictProductionMode() &&
    process.env.ALLOW_SANDBOX_AUTH !== 'true'
  ) {
    throw new ApiError(
      'OTP service not configured for production',
      503,
      'OTP_UNAVAILABLE'
    );
  }

  const bypassCooldown =
    !isStrictProductionMode() && process.env.ALNOOR_DISABLE_RATE_LIMIT === 'true';

  if (!bypassCooldown) {
    const recent = await db.get<{ created_at: string }>(
      `SELECT created_at
       FROM otp_codes
       WHERE phone = ? AND purpose = ?
       ORDER BY id DESC
       LIMIT 1`,
      normalizedPhone,
      purpose
    );

    if (recent?.created_at) {
      const elapsedMs = Date.now() - new Date(recent.created_at).getTime();
      if (!Number.isNaN(elapsedMs) && elapsedMs >= 0 && elapsedMs < OTP_RESEND_COOLDOWN_MS) {
        const waitSeconds = Math.ceil((OTP_RESEND_COOLDOWN_MS - elapsedMs) / 1000);
        throw new ApiError(
          `Please wait ${waitSeconds}s before requesting another OTP.`,
          429,
          'OTP_COOLDOWN'
        );
      }
    }
  }

  const code = String(crypto.randomInt(100000, 1000000));
  const codeHash = hashOtp(code);
  const nowIso = new Date().toISOString();
  const expiresAt = new Date(Date.now() + OTP_TTL_MS).toISOString();

  // Invalidate any previous unconsumed OTPs for this (phone, purpose)
  await db.run(
    `UPDATE otp_codes
     SET consumed_at = ?
     WHERE phone = ? AND purpose = ? AND consumed_at IS NULL`,
    nowIso,
    normalizedPhone,
    purpose
  );

  await db.run(
    `INSERT INTO otp_codes (phone, code, purpose, attempts, expires_at, created_at)
     VALUES (?, ?, ?, 0, ?, ?)`,
    normalizedPhone,
    codeHash,
    purpose,
    expiresAt,
    nowIso
  );

  if (mode === 'live') {
    const response = await fetch('https://control.msg91.com/api/v5/otp', {
      method: 'POST',
      headers: {
        authkey: authKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        template_id: templateId,
        mobile: `91${normalizedPhone}`,
        otp: code,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      throw new Error(
        `MSG91 OTP send failed (${response.status}): ${errorText || response.statusText}`
      );
    }

    return {
      sent: true,
      mode: 'live',
      expiresAt,
    };
  }

  return {
    sent: true,
    mode: 'sandbox',
    expiresAt,
    demoOtp: code,
  };
}

export async function verifyPhoneOtp(
  phone: string,
  code: string,
  purpose: OtpPurpose
): Promise<OtpVerifyResult> {
  const normalizedPhone = normalizeIndianPhone(phone);
  const trimmedCode = (code || '').trim();

  if (!/^\d{6}$/.test(trimmedCode)) {
    return { valid: false, error: 'Enter a valid 6-digit OTP' };
  }

  const db = getDb();
  const row = await db.get<OtpCodeRow>(
    `SELECT *
     FROM otp_codes
     WHERE phone = ?
       AND purpose = ?
       AND consumed_at IS NULL
     ORDER BY id DESC
     LIMIT 1`,
    normalizedPhone,
    purpose
  );

  if (!row) {
    return { valid: false, error: 'No active OTP found. Please request a new OTP.' };
  }

  const expiresMs = new Date(row.expires_at).getTime();
  if (Number.isNaN(expiresMs) || expiresMs <= Date.now()) {
    return { valid: false, error: 'OTP has expired. Please request a new OTP.' };
  }

  if (row.attempts >= MAX_OTP_ATTEMPTS) {
    return {
      valid: false,
      error: 'Maximum OTP attempts reached. Please request a new OTP.',
    };
  }

  if (!verifyOtpHash(trimmedCode, row.code)) {
    await db.run(
      `UPDATE otp_codes SET attempts = attempts + 1 WHERE id = ?`,
      row.id
    );
    const remaining = Math.max(0, MAX_OTP_ATTEMPTS - (row.attempts + 1));
    return {
      valid: false,
      error:
        remaining > 0
          ? `Invalid OTP. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`
          : 'Maximum OTP attempts reached. Please request a new OTP.',
    };
  }

  await db.run(
    `UPDATE otp_codes SET consumed_at = ? WHERE id = ?`,
    new Date().toISOString(),
    row.id
  );

  return { valid: true };
}
