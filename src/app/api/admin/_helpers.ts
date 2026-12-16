import { ApiError } from '@/lib/rbac';
import {
  getStoreSettings,
  isSensitiveSettingKey,
  SENSITIVE_SETTING_KEYS,
  setSecretSetting,
  type AlnoorDb,
} from '@/db';
import { ALLOWED_STORE_SETTING_KEYS } from '@/lib/validators';
import type { StoreSettings } from '@/types/domain';

export const SECRET_SETTING_KEYS = SENSITIVE_SETTING_KEYS;

export const ALL_SETTING_KEYS = ALLOWED_STORE_SETTING_KEYS;

export function maskSecret(value: string | undefined | null): string {
  const val = (value ?? '').trim();
  if (!val) return '';
  if (val.length <= 4) return '****';
  return `****${val.slice(-4)}`;
}

export function isMaskedOrEmptySecret(value: unknown): boolean {
  if (typeof value !== 'string') return true;
  const trimmed = value.trim();
  return trimmed === '' || trimmed.startsWith('****');
}

export function maskSettingsObject(settings: StoreSettings): StoreSettings {
  const masked: StoreSettings = { ...settings };
  for (const key of SECRET_SETTING_KEYS) {
    if (key in masked) {
      masked[key] = maskSecret(masked[key]);
    }
  }
  return masked;
}

export async function upsertStoreSettings(
  db: AlnoorDb,
  updates: Record<string, string | number | boolean | undefined | null>,
  allowedKeys: readonly string[]
): Promise<StoreSettings> {
  const nowIso = new Date().toISOString();
  const allowedSet = new Set(allowedKeys);
  const existing = await getStoreSettings(db);

  await db.transaction(async (tx) => {
    for (const [key, rawVal] of Object.entries(updates)) {
      if (!allowedSet.has(key) || rawVal === undefined || rawVal === null) {
        continue;
      }
      const strVal =
        typeof rawVal === 'boolean' ? (rawVal ? 'true' : 'false') : String(rawVal).trim();

      if (isSensitiveSettingKey(key)) {
        if (isMaskedOrEmptySecret(strVal) && existing[key] !== undefined) {
          // Preserve existing DB secret when masked or empty
          continue;
        }
        await setSecretSetting(tx, key, strVal);
        continue;
      }

      await tx.run(
        `INSERT INTO store_settings (key, value, updated_at)
         VALUES (?, ?, ?)
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = EXCLUDED.updated_at`,
        key,
        strVal,
        nowIso
      );
    }
  });

  return getStoreSettings(db);
}

export function parsePositiveIntId(raw: string, label = 'ID'): number {
  const n = Number(raw);
  if (!Number.isInteger(n) || n <= 0) {
    throw new ApiError(`Invalid ${label}: "${raw}"`, 400, 'INVALID_ID');
  }
  return n;
}

export function slugify(input: string): string {
  const slug = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || `item-${Date.now()}`;
}

export function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function csvEscape(value: unknown): string {
  if (value === null || value === undefined) return '';
  let str = String(value);
  const trimmed = str.trimStart();
  if (/^[=+\-@\t\r]/.test(str) || /^[=+\-@\t\r]/.test(trimmed)) {
    str = `'${str}`;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildCsv(headers: string[], rows: Array<Array<unknown>>): string {
  const lines = [
    headers.map(csvEscape).join(','),
    ...rows.map((row) => row.map(csvEscape).join(',')),
  ];
  return `${lines.join('\r\n')}\r\n`;
}

/**
 * RFC 4180 CSV parser supporting quoted cells, escaped quotes (""), CRLF/LF.
 */
export function parseCsv(text: string): { headers: string[]; rows: Array<Record<string, string>> } {
  const cleaned = text.replace(/^\uFEFF/, '');
  const records: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    const next = cleaned[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentField += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentField += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      currentRow.push(currentField);
      currentField = '';
    } else if (ch === '\r' && next === '\n') {
      currentRow.push(currentField);
      records.push(currentRow);
      currentRow = [];
      currentField = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      currentRow.push(currentField);
      records.push(currentRow);
      currentRow = [];
      currentField = '';
    } else {
      currentField += ch;
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField);
    records.push(currentRow);
  }

  const nonEmptyRecords = records.filter((r) => r.some((c) => c.trim() !== ''));
  if (nonEmptyRecords.length === 0) {
    return { headers: [], rows: [] };
  }

  const headers = nonEmptyRecords[0].map((h) => h.trim().toLowerCase());
  const rows: Array<Record<string, string>> = [];

  for (let r = 1; r < nonEmptyRecords.length; r++) {
    const record = nonEmptyRecords[r];
    const obj: Record<string, string> = {};
    for (let c = 0; c < headers.length; c++) {
      const header = headers[c];
      if (!header) continue;
      obj[header] = (record[c] ?? '').trim();
    }
    rows.push(obj);
  }

  return { headers, rows };
}

/**
 * Idempotently restores variant stock for an order when stock_restocked === 0.
 * Should be called inside an active DB transaction.
 */
export async function restoreOrderStockIdempotent(
  db: AlnoorDb,
  orderId: number,
  onlyOrderItemId?: number | null
): Promise<boolean> {
  const order = await db.get<{ id: number; stock_restocked: number }>(
    'SELECT id, stock_restocked FROM orders WHERE id = ?',
    orderId
  );

  if (!order || order.stock_restocked !== 0) {
    return false;
  }

  const items = onlyOrderItemId
    ? await db.all<{ variant_id: number; quantity: number }>(
        'SELECT variant_id, quantity FROM order_items WHERE id = ? AND order_id = ?',
        onlyOrderItemId,
        orderId
      )
    : await db.all<{ variant_id: number; quantity: number }>(
        'SELECT variant_id, quantity FROM order_items WHERE order_id = ?',
        orderId
      );

  for (const item of items) {
    await db.run(
      'UPDATE variants SET stock = stock + ? WHERE id = ?',
      item.quantity,
      item.variant_id
    );
  }

  await db.run(
    'UPDATE orders SET stock_restocked = 1, updated_at = ? WHERE id = ?',
    new Date().toISOString(),
    orderId
  );

  return true;
}
