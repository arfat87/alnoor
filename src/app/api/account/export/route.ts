import { NextResponse } from 'next/server';
import { getDb } from '@/db';
import { getCurrentCustomer } from '@/lib/auth';
import { AuthError, handleApiError } from '@/lib/rbac';
import type {
  AddressRow,
  ConsentRow,
  OrderItemRow,
  OrderRow,
  ReturnRow,
} from '@/types/domain';

export const dynamic = 'force-dynamic';

type SafeReturnRow = Omit<ReturnRow, 'admin_notes'>;

export async function GET() {
  try {
    const customer = await getCurrentCustomer();
    if (!customer) {
      throw new AuthError('Customer authentication required', 401, 'UNAUTHORIZED');
    }

    const db = getDb();
    const customerEmail = customer.email?.trim() || null;

    const profile = {
      id: customer.id,
      name: customer.name,
      phone: customer.phone,
      email: customer.email,
      created_at: customer.created_at,
      updated_at: customer.updated_at,
    };

    const addresses = await db.all<AddressRow>(
      `SELECT * FROM addresses
       WHERE customer_id = ?
       ORDER BY is_default DESC, id DESC`,
      customer.id
    );

    const orders = await db.all<OrderRow>(
      `SELECT * FROM orders
       WHERE customer_id = ? OR customer_phone = ?
       ORDER BY created_at DESC, id DESC`,
      customer.id,
      customer.phone
    );

    let itemsByOrder = new Map<number, OrderItemRow[]>();
    if (orders.length > 0) {
      const orderIds = orders.map((o) => o.id);
      const placeholders = orderIds.map(() => '?').join(',');
      const items = await db.all<OrderItemRow>(
        `SELECT * FROM order_items
         WHERE order_id IN (${placeholders})
         ORDER BY id ASC`,
        ...orderIds
      );
      itemsByOrder = new Map<number, OrderItemRow[]>();
      for (const item of items) {
        const list = itemsByOrder.get(item.order_id) ?? [];
        list.push(item);
        itemsByOrder.set(item.order_id, list);
      }
    }

    const enrichedOrders = orders.map((o) => ({
      ...o,
      items: itemsByOrder.get(o.id) ?? [],
    }));

    const returns = await db.all<SafeReturnRow & { order_number: string }>(
      `SELECT r.id,
              r.order_id,
              o.order_number,
              r.order_item_id,
              r.customer_phone,
              r.type,
              r.requested_size,
              r.reason,
              r.qc_status,
              r.status,
              r.refund_amount,
              r.refund_reference,
              r.created_at,
              r.updated_at
       FROM returns r
       JOIN orders o ON o.id = r.order_id
       WHERE o.customer_id = ? OR r.customer_phone = ?
       ORDER BY r.id DESC`,
      customer.id,
      customer.phone
    );

    const consents = customerEmail
      ? await db.all<Omit<ConsentRow, 'ip_address'>>(
          `SELECT id, customer_id, contact, purpose, policy_version, granted, consented_at, withdrawn_at
           FROM consents
           WHERE customer_id = ? OR contact = ? OR LOWER(contact) = LOWER(?)
           ORDER BY consented_at DESC, id DESC`,
          customer.id,
          customer.phone,
          customerEmail
        )
      : await db.all<Omit<ConsentRow, 'ip_address'>>(
          `SELECT id, customer_id, contact, purpose, policy_version, granted, consented_at, withdrawn_at
           FROM consents
           WHERE customer_id = ? OR contact = ?
           ORDER BY consented_at DESC, id DESC`,
          customer.id,
          customer.phone
        );

    const payload = {
      exportedAt: new Date().toISOString(),
      policy: 'DPDP Act 2023 Data Portability Export',
      profile,
      addresses,
      orders: enrichedOrders,
      returns,
      consents,
    };

    return new NextResponse(JSON.stringify(payload, null, 2), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': 'attachment; filename="alnoor-my-data.json"',
        'Cache-Control': 'no-store, private',
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
