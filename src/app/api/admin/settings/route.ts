import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb, getStoreSettings } from '@/db';
import { getOtpMode } from '@/lib/adapters/otp';
import { getRazorpayMode } from '@/lib/adapters/razorpay';
import { getShiprocketMode } from '@/lib/adapters/shiprocket';
import { handleApiError, requireStaff } from '@/lib/rbac';
import {
  ALL_SETTING_KEYS,
  maskSettingsObject,
  upsertStoreSettings,
} from '@/app/api/admin/_helpers';

export const dynamic = 'force-dynamic';

const settingsPatchSchema = z.record(
  z.string(),
  z.union([z.string(), z.number(), z.boolean()])
);

export async function GET() {
  try {
    await requireStaff('settings:write');
    const db = getDb();
    const settings = await getStoreSettings(db);

    return NextResponse.json({
      settings: maskSettingsObject(settings),
      modes: {
        razorpay: await getRazorpayMode(db),
        shiprocket: await getShiprocketMode(db),
        otp: await getOtpMode(db),
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    await requireStaff('settings:write');
    const body = await request.json();
    const payload =
      body?.settings && typeof body.settings === 'object' && !Array.isArray(body.settings)
        ? body.settings
        : body;

    const parsed = settingsPatchSchema.parse(payload);
    const db = getDb();
    const updated = await upsertStoreSettings(db, parsed, ALL_SETTING_KEYS);

    return NextResponse.json({
      settings: maskSettingsObject(updated),
      modes: {
        razorpay: await getRazorpayMode(db),
        shiprocket: await getShiprocketMode(db),
        otp: await getOtpMode(db),
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
