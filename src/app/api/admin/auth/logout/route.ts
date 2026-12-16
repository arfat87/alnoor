import { NextResponse } from 'next/server';
import { revokeSession } from '@/lib/auth';
import { handleApiError } from '@/lib/rbac';

export const dynamic = 'force-dynamic';

export async function POST() {
  try {
    await revokeSession('staff');
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
