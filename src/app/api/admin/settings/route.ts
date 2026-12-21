import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb, getStoreSettings } from '@/db';
import { handleApiError, requireStaff } from '@/lib/rbac';
import type { StoreSettings } from '@/types/domain';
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

function computeModesFromSettings(settings: StoreSettings): {
  razorpay: 'live' | 'sandbox';
  shiprocket: 'live' | 'sandbox';
  otp: 'live' | 'sandbox';
} {
  const rzpId = process.env.RAZORPAY_KEY_ID?.trim() || settings.razorpay_key_id?.trim() || '';
  const rzpSecret =
    process.env.RAZORPAY_KEY_SECRET?.trim() || settings.razorpay_key_secret?.trim() || '';

  const srToken =
    process.env.SHIPROCKET_API_TOKEN?.trim() || settings.shiprocket_api_token?.trim() || '';
  const srEmail =
    process.env.SHIPROCKET_EMAIL?.trim() || settings.shiprocket_email?.trim() || '';
  const srPass =
    process.env.SHIPROCKET_PASSWORD?.trim() || settings.shiprocket_password?.trim() || '';

  const msgKey = process.env.MSG91_AUTH_KEY?.trim() || settings.msg91_auth_key?.trim() || '';
  const msgTpl =
    process.env.MSG91_TEMPLATE_ID?.trim() || settings.msg91_template_id?.trim() || '';

  return {
    razorpay: rzpId && rzpSecret ? 'live' : 'sandbox',
    shiprocket: srToken || (srEmail && srPass) ? 'live' : 'sandbox',
    otp: msgKey && msgTpl ? 'live' : 'sandbox',
  };
}

export async function GET() {
  try {
    await requireStaff('settings:write');
    const db = getDb();
    const settings = await getStoreSettings(db);

    return NextResponse.json({
      settings: maskSettingsObject(settings),
      modes: computeModesFromSettings(settings),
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
      modes: computeModesFromSettings(updated),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
