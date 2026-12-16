import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb } from '@/db';
import { ApiError, handleApiError, requireStaff } from '@/lib/rbac';
import type { CustomerRow } from '@/types/domain';
import { parsePositiveIntId, safeJsonParse } from '@/app/api/admin/_helpers';

export const dynamic = 'force-dynamic';

const customerPatchSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  email: z.string().trim().email().or(z.literal('')).nullable().optional(),
  tags: z.array(z.string().trim().min(1).max(40)).optional(),
  notes: z.string().trim().max(2000).optional(),
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireStaff('customers:read');
    const { id } = await context.params;
    const customerId = parsePositiveIntId(id, 'customer ID');

    const db = getDb();
    const customer = await db.get<CustomerRow>(
      'SELECT * FROM customers WHERE id = ?',
      customerId
    );

    if (!customer) {
      throw new ApiError('Customer not found', 404, 'CUSTOMER_NOT_FOUND');
    }

    const addresses = await db.all(
      'SELECT * FROM addresses WHERE customer_id = ? ORDER BY is_default DESC, id DESC',
      customerId
    );

    const orders = await db.all(
      `SELECT * FROM orders
       WHERE customer_id = ? OR customer_phone = ?
       ORDER BY created_at DESC, id DESC`,
      customerId,
      customer.phone
    );

    const returns = await db.all(
      `SELECT r.*, o.order_number
       FROM returns r
       JOIN orders o ON o.id = r.order_id
       WHERE o.customer_id = ? OR r.customer_phone = ?
       ORDER BY r.created_at DESC`,
      customerId,
      customer.phone
    );

    return NextResponse.json({
      customer: {
        ...customer,
        tagsList: safeJsonParse<string[]>(customer.tags, []),
      },
      addresses,
      orders,
      returns,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireStaff('customers:write');
    const { id } = await context.params;
    const customerId = parsePositiveIntId(id, 'customer ID');

    const db = getDb();
    const existing = await db.get<CustomerRow>(
      'SELECT * FROM customers WHERE id = ?',
      customerId
    );

    if (!existing) {
      throw new ApiError('Customer not found', 404, 'CUSTOMER_NOT_FOUND');
    }

    const body = await request.json();
    const parsed = customerPatchSchema.parse(body);

    const nextTags =
      parsed.tags !== undefined ? JSON.stringify(parsed.tags) : existing.tags;
    const nextEmail =
      parsed.email !== undefined ? parsed.email || null : existing.email;
    const nowIso = new Date().toISOString();

    await db.run(
      `UPDATE customers
       SET name = ?, email = ?, tags = ?, notes = ?, updated_at = ?
       WHERE id = ?`,
      parsed.name ?? existing.name,
      nextEmail,
      nextTags,
      parsed.notes ?? existing.notes,
      nowIso,
      customerId
    );

    const updated = (await db.get<CustomerRow>(
      'SELECT * FROM customers WHERE id = ?',
      customerId
    ))!;

    return NextResponse.json({
      customer: {
        ...updated,
        tagsList: safeJsonParse<string[]>(updated.tags, []),
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
