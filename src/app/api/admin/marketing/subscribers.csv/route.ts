import { NextResponse } from 'next/server';
import { getDb } from '@/db';
import { handleApiError, requireStaff } from '@/lib/rbac';
import type { SubscriberRow } from '@/types/domain';
import { buildCsv } from '@/app/api/admin/_helpers';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await requireStaff('marketing:write');
    const db = getDb();

    const subscribers = await db.all<SubscriberRow>(
      'SELECT * FROM subscribers ORDER BY created_at DESC, id ASC'
    );

    const csv = buildCsv(
      ['id', 'channel', 'contact', 'source', 'is_active', 'created_at'],
      subscribers.map((s) => [s.id, s.channel, s.contact, s.source, s.is_active, s.created_at])
    );

    return new NextResponse(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="alnoor-subscribers.csv"',
        'Cache-Control': 'no-store, private',
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
