import { NextResponse } from 'next/server';
import { getDb } from '@/db';
import { hashPassword } from '@/lib/auth';
import { ApiError, handleApiError, requireStaff } from '@/lib/rbac';
import { staffCreateSchema } from '@/lib/validators';
import type { SafeStaffUser } from '@/types/domain';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await requireStaff('staff:manage');
    const db = getDb();
    const staff = await db.all<SafeStaffUser>(
      `SELECT id, name, email, role, is_active, last_login_at, created_at
       FROM staff_users
       ORDER BY id ASC`
    );

    return NextResponse.json({ staff });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    await requireStaff('staff:manage');
    const body = await request.json();
    const data = staffCreateSchema.parse(body);

    const db = getDb();
    const conflict = await db.get<{ id: number }>(
      'SELECT id FROM staff_users WHERE LOWER(email) = ?',
      data.email
    );
    if (conflict) {
      throw new ApiError(`Staff email "${data.email}" already exists`, 409, 'DUPLICATE_EMAIL');
    }

    const passwordHash = await hashPassword(data.password);
    const nowIso = new Date().toISOString();

    const res = await db.run(
      `INSERT INTO staff_users (name, email, password_hash, role, is_active, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      data.name,
      data.email,
      passwordHash,
      data.role,
      data.isActive ? 1 : 0,
      nowIso
    );

    const created = await db.get<SafeStaffUser>(
      `SELECT id, name, email, role, is_active, last_login_at, created_at
       FROM staff_users
       WHERE id = ?`,
      Number(res.lastInsertRowid)
    );

    return NextResponse.json({ staff: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
