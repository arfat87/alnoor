import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb } from '@/db';
import {
  getCurrentCustomer,
  revokeAllCustomerSessions,
  revokeSession,
} from '@/lib/auth';
import { AuthError, handleApiError } from '@/lib/rbac';
import type { AddressRow, CustomerRow } from '@/types/domain';

export const dynamic = 'force-dynamic';

const accountPatchSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120).optional(),
  email: z
    .string()
    .trim()
    .email('Enter a valid email address')
    .or(z.literal(''))
    .optional(),
});

function toSafeCustomer(customer: CustomerRow) {
  return {
    id: customer.id,
    name: customer.name,
    phone: customer.phone,
    email: customer.email,
    created_at: customer.created_at,
    updated_at: customer.updated_at,
  };
}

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

    const orderStats = await db.get<{ count: number }>(
      `SELECT COUNT(*) AS count
       FROM orders
       WHERE customer_id = ? OR customer_phone = ?`,
      customer.id,
      customer.phone
    );

    return NextResponse.json({
      customer: toSafeCustomer(customer),
      addresses,
      ordersCount: Number(orderStats?.count ?? 0),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const customer = await getCurrentCustomer();
    if (!customer) {
      throw new AuthError('Customer authentication required', 401, 'UNAUTHORIZED');
    }

    const body = await request.json().catch(() => ({}));
    const parsed = accountPatchSchema.parse(body);

    const db = getDb();
    const nowIso = new Date().toISOString();

    const nextName = parsed.name !== undefined ? parsed.name : customer.name;
    const nextEmail =
      parsed.email !== undefined ? (parsed.email === '' ? null : parsed.email) : customer.email;

    await db.run(
      `UPDATE customers
       SET name = ?, email = ?, updated_at = ?
       WHERE id = ?`,
      nextName,
      nextEmail,
      nowIso,
      customer.id
    );

    const updated = await db.get<CustomerRow>(
      'SELECT * FROM customers WHERE id = ?',
      customer.id
    );

    return NextResponse.json({
      customer: toSafeCustomer(updated ?? { ...customer, name: nextName, email: nextEmail, updated_at: nowIso }),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE() {
  try {
    const customer = await getCurrentCustomer();
    if (!customer) {
      throw new AuthError('Customer authentication required', 401, 'UNAUTHORIZED');
    }

    const db = getDb();
    const nowIso = new Date().toISOString();
    const customerEmail = customer.email?.trim() || null;

    await db.transaction(async (tx) => {
      // 1. Delete saved addresses & wishlist items
      await tx.run('DELETE FROM addresses WHERE customer_id = ?', customer.id);
      await tx.run('DELETE FROM wishlist_items WHERE customer_id = ?', customer.id);
      await tx.run('UPDATE carts SET customer_id = NULL, updated_at = ? WHERE customer_id = ?', nowIso, customer.id);

      // 2. Revoke all active customer sessions
      await revokeAllCustomerSessions(tx, customer.id);

      // 3. Deactivate marketing subscriptions
      if (customerEmail) {
        await tx.run(
          `UPDATE subscribers
           SET is_active = 0
           WHERE contact = ? OR LOWER(contact) = LOWER(?)`,
          customer.phone,
          customerEmail
        );
      } else {
        await tx.run(
          'UPDATE subscribers SET is_active = 0 WHERE contact = ?',
          customer.phone
        );
      }

      // 4. Deactivate and scrub open abandoned checkouts
      if (customerEmail) {
        await tx.run(
          `UPDATE abandoned_checkouts
           SET status = 'expired',
               customer_name = 'Deleted User',
               phone = '',
               email = '',
               shipping_json = '{}',
               updated_at = ?
           WHERE phone = ? OR LOWER(email) = LOWER(?)`,
          nowIso,
          customer.phone,
          customerEmail
        );
      } else {
        await tx.run(
          `UPDATE abandoned_checkouts
           SET status = 'expired',
               customer_name = 'Deleted User',
               phone = '',
               email = '',
               shipping_json = '{}',
               updated_at = ?
           WHERE phone = ?`,
          nowIso,
          customer.phone
        );
      }

      // 5. Mark active DPDP consents withdrawn
      if (customerEmail) {
        await tx.run(
          `UPDATE consents
           SET withdrawn_at = ?, granted = 0
           WHERE (customer_id = ? OR contact = ? OR LOWER(contact) = LOWER(?))
             AND withdrawn_at IS NULL`,
          nowIso,
          customer.id,
          customer.phone,
          customerEmail
        );
      } else {
        await tx.run(
          `UPDATE consents
           SET withdrawn_at = ?, granted = 0
           WHERE (customer_id = ? OR contact = ?)
             AND withdrawn_at IS NULL`,
          nowIso,
          customer.id,
          customer.phone
        );
      }

      // 6. Anonymize customer profile while retaining GST invoice records in orders as required by law
      await tx.run(
        `UPDATE customers
         SET name = 'Deleted User',
             email = NULL,
             notes = '',
             tags = '[]',
             updated_at = ?
         WHERE id = ?`,
        nowIso,
        customer.id
      );
    });

    // Clear customer session cookie
    await revokeSession('customer');

    return NextResponse.json({
      ok: true,
      deleted: true,
      message:
        'Your account profile, addresses, wishlist, and sessions have been erased. Tax invoice records are retained as legally required under Indian GST law.',
    });
  } catch (err) {
    return handleApiError(err);
  }
}
