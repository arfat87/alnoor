import { NextResponse } from 'next/server';
import { getDb } from '@/db';
import { handleApiError, requireStaff } from '@/lib/rbac';
import type { ContactMessageRow } from '@/types/domain';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    await requireStaff('support:manage');
    const db = getDb();
    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status')?.trim() || '';

    const messages =
      status && status !== 'all'
        ? await db.all<ContactMessageRow>(
            'SELECT * FROM contact_messages WHERE status = ? ORDER BY created_at DESC, id DESC',
            status
          )
        : await db.all<ContactMessageRow>(
            'SELECT * FROM contact_messages ORDER BY created_at DESC, id DESC'
          );

    return NextResponse.json({ messages });
  } catch (err) {
    return handleApiError(err);
  }
}
