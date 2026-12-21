import { getDb, getStoreSettings, type AlnoorDb } from '@/db';
import type {
  NotificationChannel,
  NotificationEventType,
  NotificationStatus,
} from '@/types/domain';

function formatWhatsAppRecipient(phone: string): string {
  const digits = (phone || '').replace(/\D/g, '');
  if (digits.length === 10 && /^[6-9]/.test(digits)) {
    return `91${digits}`;
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return `91${digits.slice(1)}`;
  }
  return digits;
}

function buildEmailContent(
  eventType: NotificationEventType,
  payload: Record<string, unknown>
): { subject: string; html: string } {
  const orderNumber = String(payload.orderNumber || '');
  const total = payload.total != null ? `₹${payload.total}` : '';
  const awb = String(payload.awbNumber || '');

  switch (eventType) {
    case 'order_placed':
      return {
        subject: `ALNOOR Order Confirmed${orderNumber ? ` · ${orderNumber}` : ''}`,
        html: `<p>Thank you for shopping with <strong>ALNOOR</strong>.</p><p>Your order <strong>${orderNumber}</strong>${total ? ` (${total})` : ''} has been received and is being prepared at our Kolkata atelier.</p>`,
      };
    case 'order_shipped':
      return {
        subject: `ALNOOR Order Dispatched${orderNumber ? ` · ${orderNumber}` : ''}`,
        html: `<p>Your ALNOOR order <strong>${orderNumber}</strong> has been dispatched from Kolkata.</p>${awb ? `<p>AWB Number: <strong>${awb}</strong></p>` : ''}`,
      };
    case 'return_update':
      return {
        subject: `ALNOOR Return / Exchange Update${orderNumber ? ` · ${orderNumber}` : ''}`,
        html: `<p>There is an update on your return/exchange request${orderNumber ? ` for order <strong>${orderNumber}</strong>` : ''}.</p><p>Status: <strong>${String(payload.status || 'updated')}</strong></p>`,
      };
    default:
      return {
        subject: `ALNOOR Update${orderNumber ? ` · ${orderNumber}` : ''}`,
        html: `<p>Thank you for choosing <strong>ALNOOR</strong>. Order reference: <strong>${orderNumber || 'N/A'}</strong>.</p>`,
      };
  }
}

function buildWhatsAppMessage(
  eventType: NotificationEventType,
  payload: Record<string, unknown>
): string {
  const orderNumber = String(payload.orderNumber || '');
  const total = payload.total != null ? `₹${payload.total}` : '';
  const awb = String(payload.awbNumber || '');

  switch (eventType) {
    case 'order_placed':
      return `Assalamu Alaikum from ALNOOR! Your order ${orderNumber}${total ? ` (${total})` : ''} has been placed. We will notify you once dispatched from Kolkata.`;
    case 'cod_confirm_prompt':
      return `ALNOOR COD Verification: Please reply YES to confirm your Cash on Delivery order ${orderNumber}${total ? ` (${total})` : ''} for dispatch from Kolkata.`;
    case 'order_shipped':
      return `Your ALNOOR order ${orderNumber} has shipped from Kolkata!${awb ? ` AWB: ${awb}.` : ''}`;
    case 'order_delivered_review':
      return `Your ALNOOR order ${orderNumber} has been delivered! We would love to hear your feedback.`;
    case 'abandoned_cart_reminder':
      return `Your selected ALNOOR ensemble is waiting in your bag! Complete your order with 5% off prepaid UPI/Cards.`;
    case 'return_update':
      return `ALNOOR Return Update${orderNumber ? ` (${orderNumber})` : ''}: Status is now ${String(payload.status || 'updated')}.`;
    default:
      return `ALNOOR update for ${orderNumber || 'your order'}.`;
  }
}

async function dispatchEmail(
  recipient: string,
  eventType: NotificationEventType,
  payload: Record<string, unknown>,
  settings: Record<string, string>
): Promise<{ status: NotificationStatus; detail?: string }> {
  const apiKey =
    process.env.RESEND_API_KEY?.trim() || settings.resend_api_key?.trim() || '';
  if (!apiKey) {
    return { status: 'sent_sandbox' };
  }

  const fromEmail =
    process.env.RESEND_FROM_EMAIL?.trim() ||
    `ALNOOR <${settings.support_email?.trim() || 'orders@alnoorindia.in'}>`;
  const { subject, html } = buildEmailContent(eventType, payload);

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [recipient],
        subject,
        html,
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => res.statusText);
      return { status: 'failed', detail: `Resend ${res.status}: ${errText}` };
    }
    return { status: 'sent_live' };
  } catch (err) {
    return {
      status: 'failed',
      detail: err instanceof Error ? err.message : 'Resend request error',
    };
  }
}

async function dispatchWhatsApp(
  recipientPhone: string,
  eventType: NotificationEventType,
  payload: Record<string, unknown>,
  settings: Record<string, string>
): Promise<{ status: NotificationStatus; detail?: string }> {
  const token =
    process.env.WHATSAPP_CLOUD_TOKEN?.trim() ||
    settings.whatsapp_cloud_token?.trim() ||
    '';
  const phoneNumberId =
    process.env.WHATSAPP_PHONE_NUMBER_ID?.trim() ||
    settings.whatsapp_phone_number_id?.trim() ||
    '';

  if (!token || !phoneNumberId) {
    return { status: 'sent_sandbox' };
  }

  const to = formatWhatsAppRecipient(recipientPhone);
  if (!to) {
    return { status: 'failed', detail: 'Invalid WhatsApp phone number' };
  }

  try {
    const res = await fetch(
      `https://graph.facebook.com/v20.0/${encodeURIComponent(phoneNumberId)}/messages`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to,
          type: 'text',
          text: {
            preview_url: false,
            body: buildWhatsAppMessage(eventType, payload),
          },
        }),
      }
    );

    if (!res.ok) {
      const errText = await res.text().catch(() => res.statusText);
      return { status: 'failed', detail: `WhatsApp ${res.status}: ${errText}` };
    }
    return { status: 'sent_live' };
  } catch (err) {
    return {
      status: 'failed',
      detail: err instanceof Error ? err.message : 'WhatsApp Cloud request error',
    };
  }
}

export async function logNotificationEvent(input: {
  eventType: NotificationEventType;
  channel: NotificationChannel;
  recipient: string;
  orderId?: number | null;
  payload: Record<string, unknown>;
  status?: NotificationStatus;
  db?: AlnoorDb;
}): Promise<void> {
  const db = input.db ?? getDb();
  await db.run(
    `INSERT INTO notification_logs (
       event_type, channel, recipient, order_id, payload_json, status, created_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    input.eventType,
    input.channel,
    input.recipient,
    input.orderId ?? null,
    JSON.stringify(input.payload ?? {}),
    input.status ?? 'logged',
    new Date().toISOString()
  );
}

export async function notifyOrderLifecycle(input: {
  eventType: NotificationEventType;
  recipientPhone: string;
  recipientEmail?: string;
  orderId?: number | null;
  payload: Record<string, unknown>;
  db?: AlnoorDb;
}): Promise<void> {
  const { eventType, recipientPhone, recipientEmail, orderId, payload } = input;
  const db = input.db ?? getDb();
  const email = recipientEmail?.trim() || '';

  let settings: Record<string, string> = {};
  try {
    settings = await getStoreSettings(db);
  } catch {
    settings = {};
  }

  const sendWaAndLog = async () => {
    const result = await dispatchWhatsApp(recipientPhone, eventType, payload, settings);
    await logNotificationEvent({
      eventType,
      channel: 'whatsapp',
      recipient: recipientPhone,
      orderId,
      payload: result.detail ? { ...payload, deliveryError: result.detail } : payload,
      status: result.status,
      db,
    });
  };

  const sendEmailAndLog = async () => {
    if (!email) return;
    const result = await dispatchEmail(email, eventType, payload, settings);
    await logNotificationEvent({
      eventType,
      channel: 'email',
      recipient: email,
      orderId,
      payload: result.detail ? { ...payload, deliveryError: result.detail } : payload,
      status: result.status,
      db,
    });
  };

  switch (eventType) {
    case 'order_placed':
    case 'order_shipped':
    case 'return_update': {
      await sendWaAndLog();
      await sendEmailAndLog();
      break;
    }

    case 'cod_confirm_prompt':
    case 'order_delivered_review':
    case 'abandoned_cart_reminder': {
      await sendWaAndLog();
      break;
    }

    case 'low_stock_alert': {
      await logNotificationEvent({
        eventType,
        channel: 'admin_alert',
        recipient: email || recipientPhone || 'owner@alnoorindia.in',
        orderId,
        payload,
        status: 'logged',
        db,
      });
      break;
    }
  }
}
