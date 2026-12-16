import fs from 'node:fs';
import path from 'node:path';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const SAFE_FILENAME_REGEX = /^[a-zA-Z0-9._-]+$/;

const EXT_TO_CONTENT_TYPE: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
};

export async function GET(
  _request: Request,
  context: { params: Promise<{ filename: string }> }
) {
  const { filename } = await context.params;

  if (
    typeof filename !== 'string' ||
    !filename ||
    filename.includes('..') ||
    filename.includes('/') ||
    filename.includes('\\')
  ) {
    return NextResponse.json({ error: 'Invalid filename' }, { status: 400 });
  }

  const safeName = path.basename(filename);
  if (safeName !== filename || !SAFE_FILENAME_REGEX.test(safeName)) {
    return NextResponse.json({ error: 'Invalid filename' }, { status: 400 });
  }

  const ext = path.extname(safeName).toLowerCase();
  const contentType = EXT_TO_CONTENT_TYPE[ext];
  if (!contentType) {
    return NextResponse.json({ error: 'Unsupported file type' }, { status: 400 });
  }

  const uploadsDir = path.resolve(process.cwd(), 'data', 'uploads');
  const filePath = path.resolve(uploadsDir, safeName);

  // Double-check resolved path stays strictly inside uploadsDir
  if (!filePath.startsWith(`${uploadsDir}${path.sep}`)) {
    return NextResponse.json({ error: 'Invalid file path' }, { status: 400 });
  }

  try {
    const fileBuffer = await fs.promises.readFile(filePath);
    return new NextResponse(new Uint8Array(fileBuffer), {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Content-Length': String(fileBuffer.byteLength),
        'Cache-Control': 'public, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === 'ENOENT') {
      const supabaseUrl = (
        process.env.NEXT_PUBLIC_SUPABASE_URL ||
        process.env.SUPABASE_URL ||
        ''
      )
        .trim()
        .replace(/\/+$/, '');
      if (supabaseUrl) {
        return NextResponse.redirect(
          `${supabaseUrl}/storage/v1/object/public/alnoor-media/uploads/${encodeURIComponent(safeName)}`,
          301
        );
      }
      return NextResponse.json({ error: 'Image not found' }, { status: 404 });
    }
    return NextResponse.json({ error: 'Failed to read uploaded image' }, { status: 500 });
  }
}
