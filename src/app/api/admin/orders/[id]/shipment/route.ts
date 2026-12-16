import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb } from '@/db';
import { createShipmentAwb } from '@/lib/adapters/shiprocket';
import { buildOrderTrackingWhatsAppLink } from '@/lib/adapters/whatsapp';
import { notifyOrderLifecycle } from '@/lib/notifications';
import { ApiError, handleApiError, requireStaff } from '@/lib/rbac';
import { courierNameSchema } from '@/lib/validators';
import type { CourierName, OrderRow, ShipmentRow } from '@/types/domain';
import { parsePositiveIntId } from '@/app/api/admin/_helpers';

export const dynamic = 'force-dynamic';

const createShipmentSchema = z.object({
  courier: courierNameSchema.optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireStaff('orders:ship');
    const { id } = await context.params;
    const orderId = parsePositiveIntId(id, 'order ID');

    let courier: CourierName | undefined;
    const contentLength = request.headers.get('content-length');
    if (contentLength !== '0') {
      try {
        const raw = await request.text();
        if (raw.trim()) {
          const parsed = createShipmentSchema.parse(JSON.parse(raw));
          courier = parsed.courier;
        }
      } catch (e) {
        if (e instanceof SyntaxError) {
          throw new ApiError('Invalid JSON payload', 400, 'INVALID_JSON');
        }
        throw e;
      }
    }

    const db = getDb();
    const order = await db.get<OrderRow>('SELECT * FROM orders WHERE id = ?', orderId);

    if (!order) {
      throw new ApiError('Order not found', 404, 'ORDER_NOT_FOUND');
    }

    if (order.status === 'Shipped' || order.status === 'Out for Delivery' || order.status === 'Delivered') {
      throw new ApiError(`Order is already ${order.status}`, 409, 'ALREADY_SHIPPED');
    }

    if (order.status !== 'Packed' && order.status !== 'Confirmed') {
      throw new ApiError(
        `Cannot create shipment while order status is "${order.status}". Order must be Confirmed or Packed first.`,
        400,
        'ORDER_NOT_READY_FOR_SHIPMENT'
      );
    }

    if (!courier) {
      const rule = await db.get<{ preferred_courier: CourierName }>(
        'SELECT preferred_courier FROM pincode_rules WHERE pincode = ?',
        order.shipping_pincode
      );
      courier = rule?.preferred_courier ?? 'Delhivery';
    }

    const awb = await createShipmentAwb({
      orderId: order.id,
      orderNumber: order.order_number,
      courier,
    });

    const nowIso = new Date().toISOString();

    const shipmentId = await db.transaction(async (tx) => {
      const res = await tx.run(
        `INSERT INTO shipments (
           order_id, courier, awb_number, tracking_url, status,
           label_url, estimated_delivery, shipped_at, created_at, updated_at
         ) VALUES (?, ?, ?, ?, 'picked_up', ?, ?, ?, ?, ?)`,
        order.id,
        awb.courier,
        awb.awbNumber,
        awb.trackingUrl,
        awb.labelUrl,
        awb.estimatedDelivery,
        nowIso,
        nowIso,
        nowIso
      );

      await tx.run(
        'UPDATE orders SET status = ?, updated_at = ? WHERE id = ?',
        'Shipped',
        nowIso,
        order.id
      );

      return Number(res.lastInsertRowid);
    });

    const shipment = await db.get<ShipmentRow>(
      'SELECT * FROM shipments WHERE id = ?',
      shipmentId
    );
    const updatedOrder = await db.get<OrderRow>(
      'SELECT * FROM orders WHERE id = ?',
      order.id
    );

    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';
    const fullTrackingUrl = awb.trackingUrl.startsWith('http')
      ? awb.trackingUrl
      : `${siteUrl}${awb.trackingUrl}`;

    const whatsappTrackingUrl = buildOrderTrackingWhatsAppLink({
      customerPhone: order.customer_phone,
      orderNumber: order.order_number,
      awbNumber: awb.awbNumber,
      trackingUrl: fullTrackingUrl,
    });

    await notifyOrderLifecycle({
      eventType: 'order_shipped',
      recipientPhone: order.customer_phone,
      recipientEmail: order.customer_email || undefined,
      orderId: order.id,
      payload: {
        orderNumber: order.order_number,
        courier: awb.courier,
        awbNumber: awb.awbNumber,
        trackingUrl: fullTrackingUrl,
        estimatedDelivery: awb.estimatedDelivery,
        mode: awb.mode,
      },
      db,
    });

    return NextResponse.json(
      {
        shipment,
        order: updatedOrder,
        whatsappTrackingUrl,
        mode: awb.mode,
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
