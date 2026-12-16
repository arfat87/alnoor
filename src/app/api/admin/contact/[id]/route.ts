import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb } from '@/db';
import { ApiError, handleApiError, requireStaff } from '@/lib/rbac';
import type { ContactMessageRow } from '@/types/domain';
import { parsePositiveIntId } from '@/app/api/admin/_helpers';

export const dynamic = 'force-dynamic';

const contactPatchSchema = z.object({
  status: z.enum(['new', 'in_progress', 'resolved']),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireStaff('support:manage');
    const { id } = await context.params;
    const messageId = parsePositiveIntId(id, 'contact message ID');

    const body = await request.json();
    const { status } = contactPatchSchema.parse(body);

    const db = getDb();
    const res = await db.run(
      'UPDATE contact_messages SET status = ? WHERE id = ?',
      status,
      messageId
    );

    if (res.changes === 0) {
      throw new ApiError('Contact message not found', 404, 'CONTACT_MESSAGE_NOT_FOUND');
    }

    const message = await db.get<ContactMessageRow>(
      'SELECT * FROM contact_messages WHERE id = ?',
      messageId
    );

    return NextResponse.json({ message });
  } catch (err) {
    return handleApiError(err);
  }
}
