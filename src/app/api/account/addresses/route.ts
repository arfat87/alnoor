import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/db';
import { getCurrentCustomer } from '@/lib/auth';
import { AuthError, handleApiError } from '@/lib/rbac';
import { addressSchema } from '@/lib/validators';
import type { AddressRow } from '@/types/domain';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const customer = await getCurrentCustomer();
    if (!customer) {
      throw new AuthError('Customer authentication required', 401, 'UNAUTHORIZED');
    }

    const db = getDb();
    const addresses = await db.all<AddressRow>(
      `SELECT * FROM addresses
       WHERE customer_id = ?
       ORDER BY is_default DESC, id DESC`,
      customer.id
    );

    return NextResponse.json({ addresses });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const customer = await getCurrentCustomer();
    if (!customer) {
      throw new AuthError('Customer authentication required', 401, 'UNAUTHORIZED');
    }

    const body = await request.json().catch(() => ({}));
    const parsed = addressSchema.parse(body);

    const db = getDb();
    const nowIso = new Date().toISOString();

    const address = await db.transaction(async (tx) => {
      const countRow = await tx.get<{ count: number }>(
        'SELECT COUNT(*) AS count FROM addresses WHERE customer_id = ?',
        customer.id
      );

      const makeDefault = parsed.isDefault || Number(countRow?.count ?? 0) === 0;
      if (makeDefault) {
        await tx.run(
          'UPDATE addresses SET is_default = 0 WHERE customer_id = ?',
          customer.id
        );
      }

      const res = await tx.run(
        `INSERT INTO addresses (
           customer_id, name, phone, line1, line2, city, state, pincode, is_default, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        customer.id,
        parsed.name,
        parsed.phone,
        parsed.line1,
        parsed.line2,
        parsed.city,
        parsed.state,
        parsed.pincode,
        makeDefault ? 1 : 0,
        nowIso
      );

      return tx.get<AddressRow>(
        'SELECT * FROM addresses WHERE id = ?',
        Number(res.lastInsertRowid)
      );
    });

    return NextResponse.json({ address }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
