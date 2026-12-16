import { NextResponse } from 'next/server';
import { checkPincode } from '@/lib/adapters/shiprocket';
import { indianPincodeSchema } from '@/lib/validators';

export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  const { searchParams } = new URL(request.url);
  const rawPincode = searchParams.get('pincode') ?? '';
  const parsed = indianPincodeSchema.safeParse(rawPincode);

  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message || 'Enter a valid 6-digit Indian pincode',
        code: 'INVALID_PINCODE',
      },
      { status: 400 }
    );
  }

  const result = await checkPincode(parsed.data);
  return NextResponse.json(result, { status: 200 });
}
