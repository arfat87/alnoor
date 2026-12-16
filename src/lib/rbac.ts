import { NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { getCurrentStaff } from '@/lib/auth';
import type { Permission, SafeStaffUser, StaffRole } from '@/types/domain';

export const ALL_PERMISSIONS: readonly Permission[] = [
  'dashboard:read',
  'orders:read',
  'orders:confirm_cod',
  'orders:pack',
  'orders:ship',
  'orders:cancel_rto',
  'returns:manage',
  'products:read',
  'products:write',
  'collections:write',
  'inventory:write',
  'customers:read',
  'customers:write',
  'customers:export',
  'support:manage',
  'discounts:write',
  'shipping:write',
  'payments:write',
  'content:write',
  'reviews:moderate',
  'marketing:write',
  'reports:sales',
  'reports:gst',
  'settings:write',
  'staff:manage',
] as const;

export const ROLE_PERMISSIONS: Record<StaffRole, ReadonlySet<Permission>> = {
  Owner: new Set<Permission>(ALL_PERMISSIONS),
  Manager: new Set<Permission>(
    ALL_PERMISSIONS.filter(
      (p) => p !== 'payments:write' && p !== 'settings:write' && p !== 'staff:manage'
    )
  ),
  'Packing staff': new Set<Permission>([
    'dashboard:read',
    'orders:read',
    'orders:pack',
    'orders:ship',
    'products:read',
  ]),
  Support: new Set<Permission>([
    'dashboard:read',
    'orders:read',
    'orders:confirm_cod',
    'orders:cancel_rto',
    'returns:manage',
    'customers:read',
    'customers:write',
    'support:manage',
    'reviews:moderate',
  ]),
  Marketing: new Set<Permission>([
    'dashboard:read',
    'products:read',
    'collections:write',
    'discounts:write',
    'content:write',
    'reviews:moderate',
    'marketing:write',
    'reports:sales',
  ]),
};

export function hasPermission(role: StaffRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.has(permission) ?? false;
}

export function getPermissionsForRole(role: StaffRole): Permission[] {
  return Array.from(ROLE_PERMISSIONS[role] ?? []);
}

export class AuthError extends Error {
  public readonly status: 401 | 403;
  public readonly code: string;

  constructor(
    message: string,
    status: 401 | 403 = 401,
    code: string = status === 401 ? 'UNAUTHORIZED' : 'FORBIDDEN'
  ) {
    super(message);
    this.name = 'AuthError';
    this.status = status;
    this.code = code;
  }
}

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(message: string, status = 400, code = 'BAD_REQUEST') {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

export async function requireStaffSession(): Promise<{ staff: SafeStaffUser }> {
  const staff = await getCurrentStaff();
  if (!staff) {
    throw new AuthError('Staff authentication required', 401, 'UNAUTHORIZED');
  }
  return { staff };
}

export async function requireStaff(
  permission: Permission
): Promise<{ staff: SafeStaffUser }> {
  const { staff } = await requireStaffSession();
  if (!hasPermission(staff.role, permission)) {
    throw new AuthError(
      `Role "${staff.role}" does not have permission "${permission}"`,
      403,
      'FORBIDDEN'
    );
  }
  return { staff };
}

export async function requireAnyStaffPermission(
  permissions: readonly Permission[]
): Promise<{ staff: SafeStaffUser }> {
  const { staff } = await requireStaffSession();
  const allowed = permissions.some((p) => hasPermission(staff.role, p));
  if (!allowed) {
    throw new AuthError(
      `Role "${staff.role}" lacks required permissions`,
      403,
      'FORBIDDEN'
    );
  }
  return { staff };
}

export function handleApiError(err: unknown): NextResponse {
  if (err instanceof AuthError) {
    return NextResponse.json(
      { error: err.message, code: err.code },
      { status: err.status }
    );
  }
  if (err instanceof ApiError) {
    return NextResponse.json(
      { error: err.message, code: err.code },
      { status: err.status }
    );
  }
  if (err instanceof ZodError) {
    const firstIssue = err.issues[0];
    const message = firstIssue
      ? `${firstIssue.path.join('.') || 'input'}: ${firstIssue.message}`
      : 'Validation failed';
    return NextResponse.json(
      { error: message, code: 'VALIDATION_ERROR', issues: err.issues },
      { status: 400 }
    );
  }
  if (process.env.NODE_ENV === 'production') {
    console.error('[ALNOOR API Error]', err);
    return NextResponse.json(
      { error: 'Internal server error', code: 'INTERNAL_ERROR' },
      { status: 500 }
    );
  }
  const message = err instanceof Error ? err.message : 'Internal server error';
  return NextResponse.json(
    { error: message, code: 'INTERNAL_ERROR' },
    { status: 500 }
  );
}
