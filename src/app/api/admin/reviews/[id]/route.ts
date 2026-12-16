import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getDb } from '@/db';
import { ApiError, handleApiError, requireStaff } from '@/lib/rbac';
import type { ReviewRow } from '@/types/domain';
import { parsePositiveIntId } from '@/app/api/admin/_helpers';

export const dynamic = 'force-dynamic';

const reviewPatchSchema = z.object({
  isApproved: z.boolean().optional(),
  is_approved: z.union([z.boolean(), z.number()]).optional(),
  isFeaturedHome: z.boolean().optional(),
  is_featured_home: z.union([z.boolean(), z.number()]).optional(),
  adminReply: z.string().trim().max(1000).optional(),
  admin_reply: z.string().trim().max(1000).optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireStaff('reviews:moderate');
    const { id } = await context.params;
    const reviewId = parsePositiveIntId(id, 'review ID');

    const db = getDb();
    const existing = await db.get<ReviewRow>('SELECT * FROM reviews WHERE id = ?', reviewId);
    if (!existing) {
      throw new ApiError('Review not found', 404, 'REVIEW_NOT_FOUND');
    }

    const body = await request.json();
    const data = reviewPatchSchema.parse(body);

    const nextApproved =
      data.isApproved !== undefined
        ? data.isApproved
          ? 1
          : 0
        : data.is_approved !== undefined
        ? Boolean(data.is_approved)
          ? 1
          : 0
        : existing.is_approved;

    const nextFeatured =
      data.isFeaturedHome !== undefined
        ? data.isFeaturedHome
          ? 1
          : 0
        : data.is_featured_home !== undefined
        ? Boolean(data.is_featured_home)
          ? 1
          : 0
        : existing.is_featured_home;

    const nextReply = data.adminReply ?? data.admin_reply ?? existing.admin_reply;

    await db.run(
      `UPDATE reviews
       SET is_approved = ?, is_featured_home = ?, admin_reply = ?
       WHERE id = ?`,
      nextApproved,
      nextFeatured,
      nextReply,
      reviewId
    );

    const updated = await db.get<ReviewRow>('SELECT * FROM reviews WHERE id = ?', reviewId);
    return NextResponse.json({ review: updated });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireStaff('reviews:moderate');
    const { id } = await context.params;
    const reviewId = parsePositiveIntId(id, 'review ID');

    const db = getDb();
    const res = await db.run('DELETE FROM reviews WHERE id = ?', reviewId);
    if (res.changes === 0) {
      throw new ApiError('Review not found', 404, 'REVIEW_NOT_FOUND');
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
