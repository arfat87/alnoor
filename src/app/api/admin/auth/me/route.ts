import { NextResponse } from 'next/server';
import { getPermissionsForRole, handleApiError, requireStaffSession } from '@/lib/rbac';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const { staff } = await requireStaffSession();
    return NextResponse.json({
      staff,
      permissions: getPermissionsForRole(staff.role),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
