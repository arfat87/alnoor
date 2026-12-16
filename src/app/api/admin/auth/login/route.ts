import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb } from '@/db';
import { createSession, verifyPassword } from '@/lib/auth';
import { enforceRateLimit, getClientIp } from '@/lib/rate-limit';
import { AuthError, getPermissionsForRole, handleApiError } from '@/lib/rbac';
import type { SafeStaffUser, StaffUserRow } from '@/types/domain';

export const dynamic = 'force-dynamic';

// Constant cost-10 bcrypt hash used for uniform timing when email does not exist or is inactive
const DUMMY_BCRYPT_HASH =
  '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy';

const adminLoginSchema = z.object({
  email: z.string().trim().email('Valid email is required').transform((v) => v.toLowerCase()),
  password: z.string().min(1, 'Password is required'),
});

export async function POST(request: Request) {
  try {
    const db = getDb();
    const ip = getClientIp(request);
    await enforceRateLimit(db, `admin_login:${ip}`, 20, 300);

    const body = await request.json();
    const { email, password } = adminLoginSchema.parse(body);

    const user = await db.get<StaffUserRow>(
      'SELECT * FROM staff_users WHERE LOWER(email) = ? LIMIT 1',
      email
    );

    const hashToCompare =
      user && user.is_active === 1 ? user.password_hash : DUMMY_BCRYPT_HASH;
    const passwordValid = await verifyPassword(password, hashToCompare);

    if (!user || user.is_active !== 1 || !passwordValid) {
      throw new AuthError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
    }

    const nowIso = new Date().toISOString();
    await db.run('UPDATE staff_users SET last_login_at = ? WHERE id = ?', nowIso, user.id);

    await createSession('staff', user.id);

    const safeStaff: SafeStaffUser = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      is_active: user.is_active,
      last_login_at: nowIso,
      created_at: user.created_at,
    };

    return NextResponse.json({
      staff: safeStaff,
      permissions: getPermissionsForRole(user.role),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
