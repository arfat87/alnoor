import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb, getStoreSettings } from '@/db';
import { getShiprocketMode } from '@/lib/adapters/shiprocket';
import { handleApiError, requireStaff } from '@/lib/rbac';
import type { PincodeRuleRow } from '@/types/domain';
import { maskSecret, upsertStoreSettings } from '@/app/api/admin/_helpers';

export const dynamic = 'force-dynamic';

const SHIPPING_SETTING_KEYS = [
  'free_shipping_threshold',
  'standard_shipping_fee',
  'cod_enabled',
  'cod_max_amount',
  'cod_fee',
  'dispatch_city',
  'dispatch_state',
  'shiprocket_email',
  'shiprocket_password',
] as const;

const shippingPatchSchema = z.object({
  free_shipping_threshold: z.coerce.number().min(0).max(100000).optional(),
  standard_shipping_fee: z.coerce.number().min(0).max(5000).optional(),
  cod_enabled: z.union([z.boolean(), z.enum(['true', 'false'])]).optional(),
  cod_max_amount: z.coerce.number().min(0).max(100000).optional(),
  cod_fee: z.coerce.number().min(0).max(2000).optional(),
  dispatch_city: z.string().trim().min(2).max(100).optional(),
  dispatch_state: z.string().trim().min(2).max(100).optional(),
  shiprocket_email: z.string().trim().max(160).optional(),
  shiprocket_password: z.string().trim().max(200).optional(),
});

function buildShippingResponse(
  settings: Record<string, string>,
  pincodeRules: PincodeRuleRow[],
  shiprocketMode: 'live' | 'sandbox'
) {
  return {
    settings: {
      free_shipping_threshold: settings.free_shipping_threshold ?? '1499',
      standard_shipping_fee: settings.standard_shipping_fee ?? '99',
      cod_enabled: settings.cod_enabled ?? 'true',
      cod_max_amount: settings.cod_max_amount ?? '5000',
      cod_fee: settings.cod_fee ?? '0',
      dispatch_city: settings.dispatch_city ?? 'Kolkata',
      dispatch_state: settings.dispatch_state ?? 'West Bengal',
      shiprocket_email: settings.shiprocket_email ?? '',
      shiprocket_password: maskSecret(settings.shiprocket_password),
    },
    shiprocketMode,
    pincodeRules,
  };
}

export async function GET() {
  try {
    await requireStaff('shipping:write');
    const db = getDb();
    const settings = await getStoreSettings(db);
    const pincodeRules = await db.all<PincodeRuleRow>(
      'SELECT * FROM pincode_rules ORDER BY pincode ASC'
    );
    const shiprocketMode = await getShiprocketMode(db);

    return NextResponse.json(buildShippingResponse(settings, pincodeRules, shiprocketMode));
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    await requireStaff('shipping:write');
    const body = await request.json();
    const payload = body?.settings && typeof body.settings === 'object' ? body.settings : body;
    const parsed = shippingPatchSchema.parse(payload);

    const db = getDb();
    const updated = await upsertStoreSettings(db, parsed, SHIPPING_SETTING_KEYS);
    const pincodeRules = await db.all<PincodeRuleRow>(
      'SELECT * FROM pincode_rules ORDER BY pincode ASC'
    );
    const shiprocketMode = await getShiprocketMode(db);

    return NextResponse.json(buildShippingResponse(updated, pincodeRules, shiprocketMode));
  } catch (err) {
    return handleApiError(err);
  }
}
