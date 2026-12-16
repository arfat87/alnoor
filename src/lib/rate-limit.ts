import type { AlnoorDb } from '@/db';
import { ApiError } from '@/lib/rbac';

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

function isRateLimitDisabled(): boolean {
  const isStrictProduction =
    process.env.NODE_ENV === 'production' &&
    Boolean(
      process.env.DATABASE_URL?.trim() ||
        process.env.NEXT_PUBLIC_SITE_URL?.startsWith('https://')
    ) &&
    process.env.ALLOW_SANDBOX_MODE !== 'true';

  if (isStrictProduction) {
    return false;
  }
  return process.env.ALNOOR_DISABLE_RATE_LIMIT === 'true';
}

export function getClientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  const realIp = request.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp;
  const cfIp = request.headers.get('cf-connecting-ip')?.trim();
  if (cfIp) return cfIp;
  return '127.0.0.1';
}

export async function checkRateLimit(
  db: AlnoorDb,
  key: string,
  maxRequests: number,
  windowSeconds: number
): Promise<RateLimitResult> {
  if (isRateLimitDisabled()) {
    return {
      allowed: true,
      remaining: maxRequests,
      retryAfterSeconds: 0,
    };
  }

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const expiresAtIso = new Date(nowMs + windowSeconds * 1000).toISOString();

  // Atomically reset expired window or increment active window
  await db.run(
    `INSERT INTO rate_limits (key, count, window_start, expires_at)
     VALUES (?, 1, ?, ?)
     ON CONFLICT (key) DO UPDATE SET
       count = CASE
         WHEN rate_limits.expires_at <= EXCLUDED.window_start THEN 1
         ELSE rate_limits.count + 1
       END,
       window_start = CASE
         WHEN rate_limits.expires_at <= EXCLUDED.window_start THEN EXCLUDED.window_start
         ELSE rate_limits.window_start
       END,
       expires_at = CASE
         WHEN rate_limits.expires_at <= EXCLUDED.window_start THEN EXCLUDED.expires_at
         ELSE rate_limits.expires_at
       END`,
    key,
    nowIso,
    expiresAtIso
  );

  const row = await db.get<{
    count: number;
    window_start: string;
    expires_at: string;
  }>('SELECT count, window_start, expires_at FROM rate_limits WHERE key = ?', key);

  const count = row?.count ?? 1;
  const expiresMs = row?.expires_at
    ? new Date(row.expires_at).getTime()
    : nowMs + windowSeconds * 1000;
  const retryAfterSeconds = Math.max(1, Math.ceil((expiresMs - nowMs) / 1000));
  const allowed = count <= maxRequests;
  const remaining = Math.max(0, maxRequests - count);

  return {
    allowed,
    remaining,
    retryAfterSeconds: allowed ? 0 : retryAfterSeconds,
  };
}

export async function enforceRateLimit(
  db: AlnoorDb,
  key: string,
  maxRequests: number,
  windowSeconds: number
): Promise<RateLimitResult> {
  const result = await checkRateLimit(db, key, maxRequests, windowSeconds);
  if (!result.allowed) {
    throw new ApiError(
      'Too many requests. Please try again shortly.',
      429,
      'RATE_LIMITED'
    );
  }
  return result;
}
