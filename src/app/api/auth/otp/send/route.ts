import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/db';
import { sendPhoneOtp } from '@/lib/adapters/otp';
import { isStrictProductionMode } from '@/lib/auth';
import { enforceRateLimit, getClientIp } from '@/lib/rate-limit';
import { handleApiError } from '@/lib/rbac';
import { otpSendSchema } from '@/lib/validators';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const parsed = otpSendSchema.parse(body);

    const db = getDb();
    const ip = getClientIp(request);
    const strict = isStrictProductionMode();

    await enforceRateLimit(
      db,
      `otp_send:ip:${ip}`,
      strict ? 15 : 30,
      strict ? 600 : 300
    );
    await enforceRateLimit(
      db,
      `otp_send:phone:${parsed.phone}:${parsed.purpose}`,
      strict ? 8 : 15,
      strict ? 600 : 300
    );

    const result = await sendPhoneOtp(parsed.phone, parsed.purpose);

    return NextResponse.json({
      sent: result.sent,
      mode: result.mode,
      expiresAt: result.expiresAt,
      ...(result.demoOtp ? { demoOtp: result.demoOtp } : {}),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
