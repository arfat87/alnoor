import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { cookies } from 'next/headers';
import { getDb, type AlnoorDb } from '@/db';
import type {
  CustomerRow,
  SafeStaffUser,
  SessionSubjectType,
} from '@/types/domain';

export const SESSION_COOKIES = {
  customer: 'alnoor_customer_session',
  admin: 'alnoor_admin_session',
  cart: 'alnoor_cart_token',
  wishlist: 'alnoor_wishlist_token',
} as const;

const DEFAULT_CUSTOMER_TTL_DAYS = 30;
const DEFAULT_ADMIN_TTL_DAYS = 7;
const CART_TTL_DAYS = 30;
const WISHLIST_TTL_DAYS = 90;

const DEV_FALLBACK_SECRET = 'alnoor-local-dev-session-secret-not-for-prod';
const PLACEHOLDER_SECRETS = new Set([
  '',
  'change-me',
  'changeme',
  'dev-secret',
  'alnoor-dev-secret',
  'alnoor-local-dev-secret',
  'replace-me',
  'your-session-secret',
  DEV_FALLBACK_SECRET,
]);

export function isStrictProductionMode(): boolean {
  return (
    process.env.NODE_ENV === 'production' &&
    Boolean(
      process.env.DATABASE_URL?.trim() ||
        process.env.NEXT_PUBLIC_SITE_URL?.startsWith('https://')
    ) &&
    process.env.ALLOW_SANDBOX_MODE !== 'true'
  );
}

function getSessionSecret(): string {
  const configured = process.env.SESSION_SECRET?.trim() || '';
  const isWeakOrMissing =
    !configured ||
    configured.length < 16 ||
    PLACEHOLDER_SECRETS.has(configured.toLowerCase());

  if (
    isStrictProductionMode() &&
    process.env.ALNOOR_ALLOW_DEV_SECRET !== 'true' &&
    isWeakOrMissing
  ) {
    throw new Error(
      'SESSION_SECRET must be configured with at least 16 characters in production.'
    );
  }

  return configured || DEV_FALLBACK_SECRET;
}

export function shouldUseSecureCookie(): boolean {
  if (process.env.COOKIE_SECURE === 'true') return true;
  if (process.env.COOKIE_SECURE === 'false') return false;
  if (process.env.NEXT_PUBLIC_SITE_URL?.startsWith('https://')) return true;
  if (process.env.VERCEL === '1') return true;
  if (isStrictProductionMode()) return true;
  return false;
}

export function hashToken(token: string): string {
  return crypto
    .createHmac('sha256', getSessionSecret())
    .update(`session:${token}`)
    .digest('hex');
}

export function hashOtp(code: string): string {
  return crypto
    .createHmac('sha256', getSessionSecret())
    .update(`otp:${code.trim()}`)
    .digest('hex');
}

export function verifyOtpHash(plainCode: string, storedHash: string): boolean {
  if (!plainCode || !storedHash) return false;
  const computed = hashOtp(plainCode);
  const a = Buffer.from(computed, 'utf8');
  const b = Buffer.from(storedHash, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function generateReceiptToken(): string {
  const nonce = crypto.randomBytes(16).toString('hex');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(`receipt:${nonce}`)
    .digest('hex')
    .slice(0, 32);
  return `${nonce}.${sig}`;
}

export function verifyReceiptToken(
  provided: string | null | undefined,
  expected: string | null | undefined
): boolean {
  const aStr = (provided || '').trim();
  const bStr = (expected || '').trim();
  if (!aStr || !bStr) return false;
  const a = Buffer.from(aStr, 'utf8');
  const b = Buffer.from(bStr, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

export async function hashPassword(plainText: string): Promise<string> {
  return bcrypt.hash(plainText, 10);
}

export function hashPasswordSync(plainText: string): string {
  return bcrypt.hashSync(plainText, 10);
}

export async function verifyPassword(
  plainText: string,
  passwordHash: string
): Promise<boolean> {
  return bcrypt.compare(plainText, passwordHash);
}

export async function createSessionRecord(
  subjectType: SessionSubjectType,
  subjectId: number,
  ttlDays?: number
): Promise<{ token: string; expiresAt: string; maxAgeSeconds: number }> {
  const days =
    ttlDays ??
    (subjectType === 'staff'
      ? DEFAULT_ADMIN_TTL_DAYS
      : DEFAULT_CUSTOMER_TTL_DAYS);

  const token = generateSessionToken();
  const tokenHash = hashToken(token);
  const maxAgeSeconds = days * 24 * 60 * 60;
  const expiresAt = new Date(Date.now() + maxAgeSeconds * 1000).toISOString();

  const db = getDb();
  await db.run(
    `INSERT INTO sessions (token_hash, subject_type, subject_id, expires_at, created_at)
     VALUES (?, ?, ?, ?, ?)`,
    tokenHash,
    subjectType,
    subjectId,
    expiresAt,
    new Date().toISOString()
  );

  return { token, expiresAt, maxAgeSeconds };
}

export async function createSession(
  subjectType: SessionSubjectType,
  subjectId: number,
  ttlDays?: number
): Promise<{ token: string; expiresAt: string }> {
  const { token, expiresAt, maxAgeSeconds } = await createSessionRecord(
    subjectType,
    subjectId,
    ttlDays
  );

  const cookieName =
    subjectType === 'staff' ? SESSION_COOKIES.admin : SESSION_COOKIES.customer;
  const cookieStore = await cookies();
  cookieStore.set(cookieName, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: shouldUseSecureCookie(),
    path: '/',
    maxAge: maxAgeSeconds,
  });

  return { token, expiresAt };
}

export async function revokeSession(subjectType: SessionSubjectType): Promise<void> {
  const cookieName =
    subjectType === 'staff' ? SESSION_COOKIES.admin : SESSION_COOKIES.customer;
  const cookieStore = await cookies();
  const token = cookieStore.get(cookieName)?.value;

  if (token) {
    const db = getDb();
    await db.run(
      `DELETE FROM sessions WHERE token_hash = ? AND subject_type = ?`,
      hashToken(token),
      subjectType
    );
  }

  cookieStore.set(cookieName, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: shouldUseSecureCookie(),
    path: '/',
    maxAge: 0,
  });
}

export async function revokeAllStaffSessions(
  db: AlnoorDb,
  staffId: number
): Promise<void> {
  await db.run(
    `DELETE FROM sessions WHERE subject_type = 'staff' AND subject_id = ?`,
    staffId
  );
}

export async function revokeAllCustomerSessions(
  db: AlnoorDb,
  customerId: number
): Promise<void> {
  await db.run(
    `DELETE FROM sessions WHERE subject_type = 'customer' AND subject_id = ?`,
    customerId
  );
}

export async function getCurrentCustomer(): Promise<CustomerRow | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIES.customer)?.value;
  if (!token) return null;

  const db = getDb();
  const nowIso = new Date().toISOString();

  const row = await db.get<CustomerRow>(
    `SELECT c.*
     FROM sessions s
     JOIN customers c ON c.id = s.subject_id
     WHERE s.token_hash = ?
       AND s.subject_type = 'customer'
       AND s.expires_at > ?
     LIMIT 1`,
    hashToken(token),
    nowIso
  );

  return row ?? null;
}

export async function getCurrentStaff(): Promise<SafeStaffUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIES.admin)?.value;
  if (!token) return null;

  const db = getDb();
  const nowIso = new Date().toISOString();

  const row = await db.get<SafeStaffUser>(
    `SELECT u.id, u.name, u.email, u.role, u.is_active, u.last_login_at, u.created_at
     FROM sessions s
     JOIN staff_users u ON u.id = s.subject_id
     WHERE s.token_hash = ?
       AND s.subject_type = 'staff'
       AND s.expires_at > ?
       AND u.is_active = 1
     LIMIT 1`,
    hashToken(token),
    nowIso
  );

  return row ?? null;
}

export async function getCartToken(): Promise<string | null> {
  const cookieStore = await cookies();
  return cookieStore.get(SESSION_COOKIES.cart)?.value ?? null;
}

export async function getOrCreateCartToken(): Promise<string> {
  const cookieStore = await cookies();
  const existing = cookieStore.get(SESSION_COOKIES.cart)?.value;
  if (existing) return existing;

  const token = generateSessionToken();
  cookieStore.set(SESSION_COOKIES.cart, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: shouldUseSecureCookie(),
    path: '/',
    maxAge: CART_TTL_DAYS * 24 * 60 * 60,
  });
  return token;
}

export async function getWishlistToken(): Promise<string | null> {
  const cookieStore = await cookies();
  return cookieStore.get(SESSION_COOKIES.wishlist)?.value ?? null;
}

export async function getOrCreateWishlistToken(): Promise<string> {
  const cookieStore = await cookies();
  const existing = cookieStore.get(SESSION_COOKIES.wishlist)?.value;
  if (existing) return existing;

  const token = generateSessionToken();
  cookieStore.set(SESSION_COOKIES.wishlist, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: shouldUseSecureCookie(),
    path: '/',
    maxAge: WISHLIST_TTL_DAYS * 24 * 60 * 60,
  });
  return token;
}
