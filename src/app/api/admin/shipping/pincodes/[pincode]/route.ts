import { NextResponse } from 'next/server';
import { getDb } from '@/db';
import { ApiError, handleApiError, requireStaff } from '@/lib/rbac';
import { indianPincodeSchema, pincodeRuleSchema } from '@/lib/validators';
import type { PincodeRuleRow } from '@/types/domain';

export const dynamic = 'force-dynamic';

const pincodeRulePatchSchema = pincodeRuleSchema.omit({ pincode: true }).partial();

export async function PATCH(
  request: Request,
  context: { params: Promise<{ pincode: string }> }
) {
  try {
    await requireStaff('shipping:write');
    const { pincode: rawPincode } = await context.params;
    const pincode = indianPincodeSchema.parse(rawPincode);

    const db = getDb();
    const existing = await db.get<PincodeRuleRow>(
      'SELECT * FROM pincode_rules WHERE pincode = ?',
      pincode
    );

    if (!existing) {
      throw new ApiError(`Pincode rule "${pincode}" not found`, 404, 'PINCODE_NOT_FOUND');
    }

    const body = await request.json();
    const data = pincodeRulePatchSchema.parse(body);

    const etaMin = data.etaDaysMin ?? existing.eta_days_min;
    const etaMax = Math.max(etaMin, data.etaDaysMax ?? existing.eta_days_max);

    await db.run(
      `UPDATE pincode_rules
       SET city = ?, state = ?, zone = ?, is_serviceable = ?, cod_available = ?,
           eta_days_min = ?, eta_days_max = ?, extra_shipping_fee = ?, preferred_courier = ?
       WHERE pincode = ?`,
      data.city ?? existing.city,
      data.state ?? existing.state,
      data.zone ?? existing.zone,
      data.isServiceable !== undefined ? (data.isServiceable ? 1 : 0) : existing.is_serviceable,
      data.codAvailable !== undefined ? (data.codAvailable ? 1 : 0) : existing.cod_available,
      etaMin,
      etaMax,
      data.extraShippingFee ?? existing.extra_shipping_fee,
      data.preferredCourier ?? existing.preferred_courier,
      pincode
    );

    const rule = await db.get<PincodeRuleRow>(
      'SELECT * FROM pincode_rules WHERE pincode = ?',
      pincode
    );

    return NextResponse.json({ rule });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ pincode: string }> }
) {
  try {
    await requireStaff('shipping:write');
    const { pincode: rawPincode } = await context.params;
    const pincode = indianPincodeSchema.parse(rawPincode);

    const db = getDb();
    const res = await db.run('DELETE FROM pincode_rules WHERE pincode = ?', pincode);
    if (res.changes === 0) {
      throw new ApiError(`Pincode rule "${pincode}" not found`, 404, 'PINCODE_NOT_FOUND');
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
