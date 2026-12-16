import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { NextResponse } from 'next/server';
import { ApiError, handleApiError, requireAnyStaffPermission } from '@/lib/rbac';
import { isSupabaseStorageConfigured, uploadMediaToSupabase } from '@/lib/supabase';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const MAX_FILE_SIZE_BYTES = 8 * 1024 * 1024; // 8 MB per file
const MAX_TOTAL_REQUEST_BYTES = 25 * 1024 * 1024; // 25 MB total per request
const MAX_FILES_PER_REQUEST = 20;

interface DetectedImageType {
  mime: 'image/png' | 'image/jpeg' | 'image/webp' | 'image/gif' | 'image/avif';
  ext: 'png' | 'jpg' | 'webp' | 'gif' | 'avif';
}

const ALLOWED_MIMES = new Set<string>([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
  'image/avif',
]);

function normalizeDeclaredMime(rawMime: string): string {
  const lower = rawMime.trim().toLowerCase().split(';')[0] ?? '';
  if (lower === 'image/jpg') return 'image/jpeg';
  return lower;
}

function detectImageByMagicBytes(buf: Buffer): DetectedImageType | null {
  if (buf.length < 12) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { mime: 'image/png', ext: 'png' };
  }

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { mime: 'image/jpeg', ext: 'jpg' };
  }

  // WebP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { mime: 'image/webp', ext: 'webp' };
  }

  // GIF: GIF87a or GIF89a
  const gifHeader = buf.subarray(0, 6).toString('ascii');
  if (gifHeader === 'GIF87a' || gifHeader === 'GIF89a') {
    return { mime: 'image/gif', ext: 'gif' };
  }

  // AVIF: ISO BMFF box with 'ftyp' at bytes 4..8 and 'avif' or 'avis' brand
  if (buf.subarray(4, 8).toString('ascii') === 'ftyp') {
    const brandWindow = buf.subarray(8, Math.min(buf.length, 32)).toString('ascii');
    if (brandWindow.includes('avif') || brandWindow.includes('avis')) {
      return { mime: 'image/avif', ext: 'avif' };
    }
  }

  return null;
}

export async function POST(request: Request) {
  try {
    // Owner, Manager, and Marketing roles can all upload media for products, collections, or CMS content
    await requireAnyStaffPermission(['products:write', 'collections:write', 'content:write']);

    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      throw new ApiError('Expected multipart/form-data upload payload', 400, 'INVALID_MULTIPART');
    }

    const rawEntries = [...formData.getAll('files'), ...formData.getAll('file')];
    const files = rawEntries.filter((entry): entry is File => entry instanceof File);

    if (files.length === 0) {
      throw new ApiError('Please select at least one image file to upload', 400, 'NO_FILE');
    }

    if (files.length > MAX_FILES_PER_REQUEST) {
      throw new ApiError(
        `You can upload at most ${MAX_FILES_PER_REQUEST} images at once`,
        400,
        'TOO_MANY_FILES'
      );
    }

    const prepared: Array<{ filename: string; url: string; mime: string; size: number; buffer: Buffer }> = [];
    let totalBytes = 0;

    for (const file of files) {
      if (file.size <= 0) {
        throw new ApiError(`File "${file.name || 'image'}" is empty`, 400, 'EMPTY_FILE');
      }

      if (file.size > MAX_FILE_SIZE_BYTES) {
        throw new ApiError(
          `File "${file.name || 'image'}" exceeds the 8 MB maximum size limit`,
          400,
          'FILE_TOO_LARGE'
        );
      }

      totalBytes += file.size;
      if (totalBytes > MAX_TOTAL_REQUEST_BYTES) {
        throw new ApiError(
          'Total upload size exceeds the 25 MB maximum request limit',
          400,
          'PAYLOAD_TOO_LARGE'
        );
      }

      const declaredMime = normalizeDeclaredMime(file.type || '');
      if (declaredMime && !ALLOWED_MIMES.has(declaredMime)) {
        throw new ApiError(
          `Unsupported file type "${file.type}". Allowed: PNG, JPEG, WebP, GIF, AVIF.`,
          400,
          'UNSUPPORTED_MIME'
        );
      }

      const arrayBuffer = await file.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);

      if (buffer.byteLength > MAX_FILE_SIZE_BYTES) {
        throw new ApiError(
          `File "${file.name || 'image'}" exceeds the 8 MB maximum size limit`,
          400,
          'FILE_TOO_LARGE'
        );
      }

      const detected = detectImageByMagicBytes(buffer);
      if (!detected) {
        throw new ApiError(
          `File "${file.name || 'image'}" is not a valid PNG, JPEG, WebP, GIF, or AVIF image`,
          400,
          'INVALID_IMAGE_SIGNATURE'
        );
      }

      if (declaredMime) {
        if (detected.mime !== declaredMime) {
          throw new ApiError(
            `File "${file.name || 'image'}" content (${detected.mime}) does not match declared type (${declaredMime})`,
            400,
            'MIME_MISMATCH'
          );
        }
      } else {
        // If browser omitted MIME (e.g. Windows .avif/.webp), require matching safe extension
        const rawExt = path.extname(file.name || '').toLowerCase();
        const extMatches =
          (detected.ext === 'jpg' && (rawExt === '.jpg' || rawExt === '.jpeg')) ||
          rawExt === `.${detected.ext}`;
        if (!extMatches) {
          throw new ApiError(
            `Unsupported or missing file type for "${file.name || 'image'}". Allowed: PNG, JPEG, WebP, GIF, AVIF.`,
            400,
            'UNSUPPORTED_MIME'
          );
        }
      }

      const filename = `${Date.now()}-${randomBytes(6).toString('hex')}.${detected.ext}`;
      prepared.push({
        filename,
        url: `/api/uploads/${filename}`,
        mime: detected.mime,
        size: buffer.byteLength,
        buffer,
      });
    }

    const actualTotalBytes = prepared.reduce((acc, item) => acc + item.size, 0);
    if (actualTotalBytes > MAX_TOTAL_REQUEST_BYTES) {
      throw new ApiError(
        'Total upload size exceeds the 25 MB maximum request limit',
        400,
        'PAYLOAD_TOO_LARGE'
      );
    }

    if (isSupabaseStorageConfigured()) {
      await Promise.all(
        prepared.map(async (item) => {
          item.url = await uploadMediaToSupabase(item.buffer, item.filename, item.mime);
        })
      );
    } else {
      const uploadsDir = path.join(process.cwd(), 'data', 'uploads');
      fs.mkdirSync(uploadsDir, { recursive: true });
      await Promise.all(
        prepared.map((item) =>
          fs.promises.writeFile(path.join(uploadsDir, item.filename), item.buffer)
        )
      );
    }

    const urls = prepared.map((item) => item.url);

    return NextResponse.json(
      {
        url: prepared[0].url,
        urls,
        filename: prepared[0].filename,
        files: prepared.map(({ filename, url, mime, size }) => ({
          filename,
          url,
          mime,
          size,
        })),
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
