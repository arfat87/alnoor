import { NextResponse } from 'next/server';
import { getDb } from '@/db';
import { handleApiError, requireStaff } from '@/lib/rbac';
import { pincodeRuleSchema } from '@/lib/validators';
import type { PincodeRuleRow } from '@/types/domain';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    await requireStaff('shipping:write');
    const db = getDb();
    const { searchParams } = new URL(request.url);
    const q = searchParams.get('q')?.trim() || '';

    const rules = q
      ? await db.all<PincodeRuleRow>(
          `SELECT * FROM pincode_rules
           WHERE pincode LIKE ? OR city LIKE ? OR state LIKE ?
           ORDER BY pincode ASC`,
          `%${q}%`,
          `%${q}%`,
          `%${q}%`
        )
      : await db.all<PincodeRuleRow>('SELECT * FROM pincode_rules ORDER BY pincode ASC');

    return NextResponse.json({ pincodeRules: rules });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    await requireStaff('shipping:write');
    const body = await request.json();
    const data = pincodeRuleSchema.parse(body);

    const db = getDb();
    await db.run(
      `INSERT INTO pincode_rules (
         pincode, city, state, zone, is_serviceable, cod_available,
         eta_days_min, eta_days_max, extra_shipping_fee, preferred_courier
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (pincode) DO UPDATE SET
         city = EXCLUDED.city,
         state = EXCLUDED.state,
         zone = EXCLUDED.zone,
         is_serviceable = EXCLUDED.is_serviceable,
         cod_available = EXCLUDED.cod_available,
         eta_days_min = EXCLUDED.eta_days_min,
         eta_days_max = EXCLUDED.eta_days_max,
         extra_shipping_fee = EXCLUDED.extra_shipping_fee,
         preferred_courier = EXCLUDED.preferred_courier`,
      data.pincode,
      data.city,
      data.state,
      data.zone,
      data.isServiceable ? 1 : 0,
      data.codAvailable ? 1 : 0,
      data.etaDaysMin,
      Math.max(data.etaDaysMin, data.etaDaysMax),
      data.extraShippingFee,
      data.preferredCourier
    );

    const rule = await db.get<PincodeRuleRow>(
      'SELECT * FROM pincode_rules WHERE pincode = ?',
      data.pincode
    );

    return NextResponse.json({ rule }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
