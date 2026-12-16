import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/db';
import { getCurrentCustomer } from '@/lib/auth';
import { ApiError, AuthError, handleApiError } from '@/lib/rbac';
import { addressSchema } from '@/lib/validators';
import type { AddressRow } from '@/types/domain';

export const dynamic = 'force-dynamic';

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const customer = await getCurrentCustomer();
    if (!customer) {
      throw new AuthError('Customer authentication required', 401, 'UNAUTHORIZED');
    }

    const { id } = await context.params;
    const addressId = Number(id);
    if (!Number.isInteger(addressId) || addressId <= 0) {
      throw new ApiError('Invalid address ID', 400, 'INVALID_ADDRESS_ID');
    }

    const db = getDb();
    const existing = await db.get<AddressRow>(
      'SELECT * FROM addresses WHERE id = ? AND customer_id = ? LIMIT 1',
      addressId,
      customer.id
    );

    if (!existing) {
      throw new ApiError('Address not found', 404, 'ADDRESS_NOT_FOUND');
    }

    const body = await request.json().catch(() => ({}));
    const parsed = addressSchema.partial().parse(body);

    const updated = await db.transaction(async (tx) => {
      if (parsed.isDefault) {
        await tx.run(
          'UPDATE addresses SET is_default = 0 WHERE customer_id = ?',
          customer.id
        );
      }

      await tx.run(
        `UPDATE addresses
         SET name = ?,
             phone = ?,
             line1 = ?,
             line2 = ?,
             city = ?,
             state = ?,
             pincode = ?,
             is_default = ?
         WHERE id = ? AND customer_id = ?`,
        parsed.name ?? existing.name,
        parsed.phone ?? existing.phone,
        parsed.line1 ?? existing.line1,
        parsed.line2 ?? existing.line2,
        parsed.city ?? existing.city,
        parsed.state ?? existing.state,
        parsed.pincode ?? existing.pincode,
        parsed.isDefault !== undefined ? (parsed.isDefault ? 1 : 0) : existing.is_default,
        addressId,
        customer.id
      );

      return tx.get<AddressRow>(
        'SELECT * FROM addresses WHERE id = ?',
        addressId
      );
    });

    return NextResponse.json({ address: updated });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const customer = await getCurrentCustomer();
    if (!customer) {
      throw new AuthError('Customer authentication required', 401, 'UNAUTHORIZED');
    }

    const { id } = await context.params;
    const addressId = Number(id);
    if (!Number.isInteger(addressId) || addressId <= 0) {
      throw new ApiError('Invalid address ID', 400, 'INVALID_ADDRESS_ID');
    }

    const db = getDb();
    const existing = await db.get<AddressRow>(
      'SELECT * FROM addresses WHERE id = ? AND customer_id = ? LIMIT 1',
      addressId,
      customer.id
    );

    if (!existing) {
      throw new ApiError('Address not found', 404, 'ADDRESS_NOT_FOUND');
    }

    await db.run(
      'DELETE FROM addresses WHERE id = ? AND customer_id = ?',
      addressId,
      customer.id
    );

    if (existing.is_default === 1) {
      const nextDefault = await db.get<{ id: number }>(
        'SELECT id FROM addresses WHERE customer_id = ? ORDER BY id DESC LIMIT 1',
        customer.id
      );
      if (nextDefault) {
        await db.run(
          'UPDATE addresses SET is_default = 1 WHERE id = ?',
          nextDefault.id
        );
      }
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
