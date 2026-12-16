import { NextResponse } from 'next/server';
import { getDb } from '@/db';
import { getOtpMode } from '@/lib/adapters/otp';
import { getRazorpayMode } from '@/lib/adapters/razorpay';
import { getShiprocketMode } from '@/lib/adapters/shiprocket';
import { isStrictProductionMode } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET(): Promise<NextResponse> {
  try {
    const db = getDb();
    await db.get<{ ok: number }>('SELECT 1 AS ok');

    if (isStrictProductionMode()) {
      return NextResponse.json({ ok: true }, { status: 200 });
    }

    const [razorpay, shiprocket, otp] = await Promise.all([
      getRazorpayMode(db),
      getShiprocketMode(db),
      getOtpMode(db),
    ]);
    const mode: 'live' | 'sandbox' =
      razorpay === 'live' || shiprocket === 'live' || otp === 'live'
        ? 'live'
        : 'sandbox';

    return NextResponse.json(
      {
        ok: true,
        mode,
        adapters: {
          razorpay,
          shiprocket,
          otp,
        },
        db: 'connected',
        timestamp: new Date().toISOString(),
      },
      { status: 200 }
    );
  } catch (err) {
    if (isStrictProductionMode()) {
      return NextResponse.json(
        { ok: false, code: 'HEALTH_CHECK_FAILED' },
        { status: 500 }
      );
    }
    const message = err instanceof Error ? err.message : 'Health check failed';
    return NextResponse.json(
      { ok: false, error: message, code: 'HEALTH_CHECK_FAILED' },
      { status: 500 }
    );
  }
}
