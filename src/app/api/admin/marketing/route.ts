import { NextResponse } from 'next/server';
import { getDb } from '@/db';
import { handleApiError, hasPermission, requireStaff } from '@/lib/rbac';
import type { NotificationLogRow, SubscriberRow } from '@/types/domain';

export const dynamic = 'force-dynamic';

function maskRecipientContact(recipient: string): string {
  const trimmed = (recipient || '').trim();
  if (!trimmed) return '';
  if (trimmed.includes('@')) {
    const [local, domain] = trimmed.split('@');
    const prefix = local.slice(0, 2);
    return `${prefix}***@${domain || ''}`;
  }
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length >= 4) {
    return `******${digits.slice(-4)}`;
  }
  return '****';
}

export async function GET() {
  try {
    const { staff } = await requireStaff('marketing:write');
    const db = getDb();

    const subscribers = await db.all<SubscriberRow>(
      'SELECT * FROM subscribers ORDER BY created_at DESC, id DESC'
    );

    const whatsappCount = subscribers.filter((s) => s.channel === 'whatsapp' && s.is_active === 1).length;
    const emailCount = subscribers.filter((s) => s.channel === 'email' && s.is_active === 1).length;

    const canReadOrders = hasPermission(staff.role, 'orders:read');

    // M1: Marketing without orders:read only sees non-order broadcast/marketing logs with masked recipients
    const rawLogs = canReadOrders
      ? await db.all<NotificationLogRow>(
          'SELECT * FROM notification_logs ORDER BY created_at DESC, id DESC LIMIT 100'
        )
      : await db.all<NotificationLogRow>(
          `SELECT * FROM notification_logs
           WHERE order_id IS NULL
           ORDER BY created_at DESC, id DESC
           LIMIT 100`
        );

    const notificationLogs = canReadOrders
      ? rawLogs
      : rawLogs.map((log) => ({
          ...log,
          recipient: maskRecipientContact(log.recipient),
        }));

    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || '';

    return NextResponse.json({
      subscribers,
      stats: {
        totalSubscribers: subscribers.length,
        whatsappCount,
        emailCount,
      },
      feeds: {
        metaCsv: `${siteUrl}/api/feeds/catalogue.csv`,
        googleXml: `${siteUrl}/api/feeds/catalogue.xml`,
      },
      notificationLogs,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
