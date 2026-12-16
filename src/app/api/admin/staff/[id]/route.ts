import { NextResponse } from 'next/server';
import { getDb } from '@/db';
import { hashPassword, revokeAllStaffSessions } from '@/lib/auth';
import { ApiError, handleApiError, requireStaff } from '@/lib/rbac';
import { staffUpdateSchema } from '@/lib/validators';
import type { SafeStaffUser, StaffUserRow } from '@/types/domain';
import { parsePositiveIntId } from '@/app/api/admin/_helpers';

export const dynamic = 'force-dynamic';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { staff: actingStaff } = await requireStaff('staff:manage');
    const { id } = await context.params;
    const staffId = parsePositiveIntId(id, 'staff ID');

    const db = getDb();
    const existing = await db.get<StaffUserRow>(
      'SELECT * FROM staff_users WHERE id = ?',
      staffId
    );

    if (!existing) {
      throw new ApiError('Staff user not found', 404, 'STAFF_NOT_FOUND');
    }

    const body = await request.json();
    const data = staffUpdateSchema.parse(body);

    const nextRole = data.role ?? existing.role;
    const nextIsActive =
      data.isActive !== undefined ? (data.isActive ? 1 : 0) : existing.is_active;

    if (actingStaff.id === staffId && nextIsActive === 0) {
      throw new ApiError('You cannot deactivate your own account', 400, 'CANNOT_DEACTIVATE_SELF');
    }

    // Ensure at least one active Owner remains
    if (existing.role === 'Owner' && existing.is_active === 1 && (nextRole !== 'Owner' || nextIsActive === 0)) {
      const otherOwnersRow = await db.get<{ c: number }>(
        "SELECT COUNT(*) as c FROM staff_users WHERE role = 'Owner' AND is_active = 1 AND id != ?",
        staffId
      );
      if ((otherOwnersRow?.c ?? 0) === 0) {
        throw new ApiError(
          'At least one active Owner account must remain',
          400,
          'LAST_OWNER_PROTECTED'
        );
      }
    }

    const passwordChanged = Boolean(data.password);
    const roleChanged = nextRole !== existing.role;
    const deactivated = nextIsActive === 0;

    const nextPasswordHash = data.password
      ? await hashPassword(data.password)
      : existing.password_hash;

    await db.transaction(async (tx) => {
      await tx.run(
        `UPDATE staff_users
         SET name = ?, role = ?, is_active = ?, password_hash = ?
         WHERE id = ?`,
        data.name ?? existing.name,
        nextRole,
        nextIsActive,
        nextPasswordHash,
        staffId
      );

      if (passwordChanged || roleChanged || deactivated) {
        await revokeAllStaffSessions(tx, staffId);
      }
    });

    const updated = await db.get<SafeStaffUser>(
      `SELECT id, name, email, role, is_active, last_login_at, created_at
       FROM staff_users
       WHERE id = ?`,
      staffId
    );

    return NextResponse.json({ staff: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
