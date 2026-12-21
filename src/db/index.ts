import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type Database from 'better-sqlite3';
import postgres from 'postgres';
import type { StoreSettings } from '@/types/domain';

export interface RunResult {
  changes: number;
  lastInsertRowid: number;
}

export interface AlnoorDb {
  readonly dialect: 'postgres' | 'sqlite';
  get<T = Record<string, unknown>>(sql: string, ...params: unknown[]): Promise<T | undefined>;
  all<T = Record<string, unknown>>(sql: string, ...params: unknown[]): Promise<T[]>;
  run(sql: string, ...params: unknown[]): Promise<RunResult>;
  exec(sql: string): Promise<void>;
  transaction<T>(fn: (tx: AlnoorDb) => Promise<T>): Promise<T>;
}

export const PUBLIC_SETTING_KEYS = [
  'store_name',
  'legal_entity_name',
  'support_email',
  'whatsapp_number',
  'dispatch_state',
  'dispatch_city',
  'gstin',
  'free_shipping_threshold',
  'standard_shipping_fee',
  'prepaid_discount_enabled',
  'prepaid_discount_pct',
  'cod_enabled',
  'cod_max_amount',
  'cod_fee',
  'return_window_days',
  'hide_out_of_stock',
  'grievance_officer_name',
  'grievance_officer_designation',
  'grievance_officer_email',
  'grievance_officer_phone',
  'grievance_address',
  'footer_tagline',
  'footer_copyright',
  'footer_payment_note',
] as const;

export const SENSITIVE_SETTING_KEYS = [
  'razorpay_key_secret',
  'shiprocket_api_token',
  'shiprocket_password',
  'msg91_auth_key',
  'razorpay_webhook_secret',
  'resend_api_key',
  'whatsapp_cloud_token',
] as const;

const SENSITIVE_SETTING_KEY_SET = new Set<string>(SENSITIVE_SETTING_KEYS);
const VAULT_SENTINEL = '__vault__';
const ENC_PREFIX = 'enc:v1:';

const TABLES_WITHOUT_ID = new Set([
  'collection_products',
  'store_settings',
  'pincode_rules',
  'content_blocks',
  'rate_limits',
]);

const SINGLE_PK_TABLES: Record<string, string> = {
  store_settings: 'key',
  pincode_rules: 'pincode',
  content_blocks: 'key',
  rate_limits: 'key',
};

type PgSqlClient = postgres.Sql<{ bigint: number }>;
type PgQueryable = Pick<PgSqlClient, 'unsafe'> & {
  begin?: PgSqlClient['begin'];
  savepoint?: <T>(fn: (sql: PgQueryable) => T | Promise<T>) => Promise<T>;
};

declare global {
  var __alnoorSqliteDb: Database.Database | undefined;
  var __alnoorSqlitePath: string | undefined;
  var __alnoorSqliteAdapter: AlnoorDb | undefined;
  var __alnoorSqliteTxQueue: Promise<void> | undefined;
  var __alnoorPgClient: PgSqlClient | undefined;
  var __alnoorPgUrl: string | undefined;
  var __alnoorPgAdapter: AlnoorDb | undefined;
  var __alnoorSchemaInitialized: Record<string, boolean> | undefined;
}

export function isSensitiveSettingKey(key: string): boolean {
  return SENSITIVE_SETTING_KEY_SET.has(key);
}

function getSettingsEncryptionKey(): Buffer {
  const secret =
    process.env.SETTINGS_ENCRYPTION_KEY?.trim() ||
    process.env.SESSION_SECRET?.trim() ||
    'alnoor-local-dev-key';
  return crypto.createHash('sha256').update(secret).digest();
}

export function encryptSettingValue(plain: string): string {
  if (!plain) return '';
  const key = getSettingsEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${ENC_PREFIX}${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptSettingValue(stored: string): string {
  if (!stored) return '';
  if (!stored.startsWith(ENC_PREFIX)) {
    return stored;
  }
  try {
    const rest = stored.slice(ENC_PREFIX.length);
    const parts = rest.split(':');
    if (parts.length !== 3) return '';
    const [ivHex, tagHex, cipherHex] = parts;
    const key = getSettingsEncryptionKey();
    const iv = Buffer.from(ivHex, 'hex');
    const tag = Buffer.from(tagHex, 'hex');
    const ciphertext = Buffer.from(cipherHex, 'hex');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return decrypted.toString('utf8');
  } catch {
    return '';
  }
}

export function getResolvedDbPath(): string {
  const configured = process.env.ALNOOR_DB_PATH?.trim() || 'data/alnoor.db';
  if (configured === ':memory:') {
    return ':memory:';
  }
  return path.isAbsolute(configured)
    ? configured
    : path.resolve(process.cwd(), configured);
}

function resolveSchemaSqlPath(): string {
  const cwdCandidate = path.resolve(process.cwd(), 'src', 'db', 'schema.sql');
  if (fs.existsSync(cwdCandidate)) {
    return cwdCandidate;
  }
  const localCandidate = path.resolve(__dirname, 'schema.sql');
  if (fs.existsSync(localCandidate)) {
    return localCandidate;
  }
  throw new Error(`Could not locate schema.sql at ${cwdCandidate} or ${localCandidate}`);
}

export function isSchemaInitialized(dbPath?: string): boolean {
  if (process.env.DATABASE_URL?.trim()) {
    return true;
  }
  const key = dbPath ?? getResolvedDbPath();
  return Boolean(globalThis.__alnoorSchemaInitialized?.[key]);
}

// ---------------------------------------------------------------------------
// SQL Translator: SQLite-compatible SQL -> PostgreSQL
// ---------------------------------------------------------------------------

interface SqlSegment {
  type: 'code' | 'literal';
  text: string;
}

function splitSqlSegments(sql: string): SqlSegment[] {
  const segments: SqlSegment[] = [];
  let i = 0;
  let codeStart = 0;

  const flushCode = (end: number) => {
    if (end > codeStart) {
      segments.push({ type: 'code', text: sql.slice(codeStart, end) });
    }
  };

  while (i < sql.length) {
    const ch = sql[i];
    const next = sql[i + 1];

    // Single-quoted string literal (handles '' escapes)
    if (ch === "'") {
      flushCode(i);
      const start = i;
      i += 1;
      while (i < sql.length) {
        if (sql[i] === "'" && sql[i + 1] === "'") {
          i += 2;
        } else if (sql[i] === "'") {
          i += 1;
          break;
        } else {
          i += 1;
        }
      }
      segments.push({ type: 'literal', text: sql.slice(start, i) });
      codeStart = i;
      continue;
    }

    // Line comment -- ... \n
    if (ch === '-' && next === '-') {
      flushCode(i);
      const start = i;
      i += 2;
      while (i < sql.length && sql[i] !== '\n') {
        i += 1;
      }
      segments.push({ type: 'literal', text: sql.slice(start, i) });
      codeStart = i;
      continue;
    }

    // Block comment /* ... */
    if (ch === '/' && next === '*') {
      flushCode(i);
      const start = i;
      i += 2;
      while (i < sql.length && !(sql[i] === '*' && sql[i + 1] === '/')) {
        i += 1;
      }
      if (i < sql.length) i += 2;
      segments.push({ type: 'literal', text: sql.slice(start, i) });
      codeStart = i;
      continue;
    }

    i += 1;
  }

  flushCode(sql.length);
  return segments;
}

const PG_UTC_NOW_EXPR = `to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`;

export function translateSqlToPostgres(sql: string): string {
  // First replace datetime('now') outside string literals by walking segments
  let segments = splitSqlSegments(sql);

  // Combine adjacent datetime( + 'now' + ) patterns across segment boundaries
  const normalizedSegments: SqlSegment[] = [];
  for (let i = 0; i < segments.length; i++) {
    const cur = segments[i];
    const next = segments[i + 1];
    const after = segments[i + 2];
    if (
      cur.type === 'code' &&
      next?.type === 'literal' &&
      next.text.toLowerCase() === "'now'" &&
      after?.type === 'code' &&
      /\bdatetime\s*\(\s*$/i.test(cur.text) &&
      /^\s*\)/.test(after.text)
    ) {
      const beforeText = cur.text.replace(/\bdatetime\s*\(\s*$/i, '');
      const afterText = after.text.replace(/^\s*\)/, '');
      if (beforeText) {
        normalizedSegments.push({ type: 'code', text: beforeText });
      }
      normalizedSegments.push({ type: 'literal', text: PG_UTC_NOW_EXPR });
      // Mutate `after` replacement by pushing remaining code onto segments stream
      segments[i + 2] = { type: 'code', text: afterText };
      i += 1; // skip next ('now'), loop will advance to modified after
      continue;
    }
    normalizedSegments.push(cur);
  }
  segments = normalizedSegments;

  let paramIndex = 0;
  let needsOnConflictDoNothing = false;
  let replaceConflictClause = '';

  const fullCodeOnly = segments
    .filter((s) => s.type === 'code')
    .map((s) => s.text)
    .join(' ');

  const hasExistingOnConflict = /\bON\s+CONFLICT\b/i.test(fullCodeOnly);

  // Detect INSERT OR REPLACE INTO <table> (<cols>) ...
  const replaceMatch = fullCodeOnly.match(
    /\bINSERT\s+OR\s+REPLACE\s+INTO\s+(?:public\.)?"?([a-zA-Z0-9_]+)"?\s*\(([^)]+)\)/i
  );
  if (replaceMatch) {
    const tableName = replaceMatch[1].toLowerCase();
    const pkCol = SINGLE_PK_TABLES[tableName];
    if (pkCol) {
      const cols = replaceMatch[2]
        .split(',')
        .map((c) => c.trim().replace(/^"|"$/g, ''))
        .filter(Boolean);
      const updateCols = cols.filter((c) => c.toLowerCase() !== pkCol.toLowerCase());
      if (updateCols.length > 0) {
        const setClause = updateCols.map((c) => `${c} = EXCLUDED.${c}`).join(', ');
        replaceConflictClause = ` ON CONFLICT (${pkCol}) DO UPDATE SET ${setClause}`;
      } else {
        replaceConflictClause = ` ON CONFLICT (${pkCol}) DO NOTHING`;
      }
    }
  }

  const transformed = segments
    .map((seg) => {
      if (seg.type !== 'code') return seg.text;

      let text = seg.text;

      if (/\bINSERT\s+OR\s+IGNORE\s+INTO\b/i.test(text)) {
        needsOnConflictDoNothing = true;
        text = text.replace(/\bINSERT\s+OR\s+IGNORE\s+INTO\b/gi, 'INSERT INTO');
      }

      if (/\bINSERT\s+OR\s+REPLACE\s+INTO\b/i.test(text)) {
        text = text.replace(/\bINSERT\s+OR\s+REPLACE\s+INTO\b/gi, 'INSERT INTO');
      }

      // Case-insensitive LIKE -> ILIKE (without touching existing ILIKE)
      text = text.replace(/(?<![A-Za-z0-9_])LIKE(?![A-Za-z0-9_])/gi, 'ILIKE');

      // Positional ? -> $1, $2, ...
      text = text.replace(/\?/g, () => `$${++paramIndex}`);

      return text;
    })
    .join('');

  let result = transformed.trim();
  const hasTrailingSemi = result.endsWith(';');
  if (hasTrailingSemi) {
    result = result.slice(0, -1).trimEnd();
  }

  if (replaceConflictClause && !hasExistingOnConflict) {
    result = appendBeforeReturning(result, replaceConflictClause);
  } else if (needsOnConflictDoNothing && !hasExistingOnConflict) {
    result = appendBeforeReturning(result, ' ON CONFLICT DO NOTHING');
  }

  return hasTrailingSemi ? `${result};` : result;
}

function appendBeforeReturning(sql: string, clause: string): string {
  const retIdx = sql.search(/\bRETURNING\b/i);
  if (retIdx >= 0) {
    return `${sql.slice(0, retIdx).trimEnd()}${clause} ${sql.slice(retIdx)}`;
  }
  return `${sql}${clause}`;
}

function maybeAppendReturningId(sql: string): { sql: string; expectsId: boolean } {
  const trimmed = sql.trim();
  const insertMatch = trimmed.match(
    /^INSERT\s+INTO\s+(?:public\.)?"?([a-zA-Z0-9_]+)"?/i
  );
  if (!insertMatch) {
    return { sql: trimmed, expectsId: false };
  }
  if (/\bRETURNING\b/i.test(trimmed)) {
    return { sql: trimmed, expectsId: true };
  }
  const tableName = insertMatch[1].toLowerCase();
  if (TABLES_WITHOUT_ID.has(tableName)) {
    return { sql: trimmed, expectsId: false };
  }
  const withoutSemi = trimmed.endsWith(';') ? trimmed.slice(0, -1).trimEnd() : trimmed;
  return { sql: `${withoutSemi} RETURNING id`, expectsId: true };
}

function normalizeParams(params: unknown[]): postgres.ParameterOrJSON<number>[] {
  return params.map((p) => (p === undefined ? null : p)) as postgres.ParameterOrJSON<number>[];
}

// ---------------------------------------------------------------------------
// PostgreSQL Adapter (Supabase / postgres.js)
// ---------------------------------------------------------------------------

function wrapPgClient(client: PgQueryable, rootClient: PgSqlClient): AlnoorDb {
  const adapter: AlnoorDb = {
    dialect: 'postgres',

    async get<T = Record<string, unknown>>(
      sql: string,
      ...params: unknown[]
    ): Promise<T | undefined> {
      const pgSql = translateSqlToPostgres(sql);
      const rows =
        params.length > 0
          ? await client.unsafe(pgSql, normalizeParams(params))
          : await client.unsafe(pgSql);
      return rows[0] as T | undefined;
    },

    async all<T = Record<string, unknown>>(
      sql: string,
      ...params: unknown[]
    ): Promise<T[]> {
      const pgSql = translateSqlToPostgres(sql);
      const rows =
        params.length > 0
          ? await client.unsafe(pgSql, normalizeParams(params))
          : await client.unsafe(pgSql);
      return Array.from(rows) as T[];
    },

    async run(sql: string, ...params: unknown[]): Promise<RunResult> {
      const translated = translateSqlToPostgres(sql);
      const { sql: finalSql, expectsId } = maybeAppendReturningId(translated);
      const rows =
        params.length > 0
          ? await client.unsafe(finalSql, normalizeParams(params))
          : await client.unsafe(finalSql);

      const changes =
        typeof rows.count === 'number' ? rows.count : rows.length;
      const lastRow = expectsId && rows.length > 0 ? rows[rows.length - 1] : undefined;
      const lastInsertRowid =
        lastRow && typeof lastRow.id === 'number'
          ? lastRow.id
          : lastRow && lastRow.id != null
          ? Number(lastRow.id)
          : 0;

      return {
        changes,
        lastInsertRowid: Number.isFinite(lastInsertRowid) ? lastInsertRowid : 0,
      };
    },

    async exec(sql: string): Promise<void> {
      const pgSql = translateSqlToPostgres(sql);
      await client.unsafe(pgSql);
    },

    async transaction<T>(fn: (tx: AlnoorDb) => Promise<T>): Promise<T> {
      if (typeof client.savepoint === 'function') {
        return client.savepoint(async (spSql) =>
          fn(wrapPgClient(spSql, rootClient))
        );
      }
      return rootClient.begin(async (txSql) =>
        fn(wrapPgClient(txSql as unknown as PgQueryable, rootClient))
      ) as Promise<T>;
    },
  };

  return adapter;
}

function getPostgresAdapter(databaseUrl: string): AlnoorDb {
  if (globalThis.__alnoorPgAdapter && globalThis.__alnoorPgUrl === databaseUrl) {
    return globalThis.__alnoorPgAdapter;
  }

  if (globalThis.__alnoorPgClient && globalThis.__alnoorPgUrl !== databaseUrl) {
    void globalThis.__alnoorPgClient.end({ timeout: 2 }).catch(() => {});
    globalThis.__alnoorPgClient = undefined;
    globalThis.__alnoorPgAdapter = undefined;
    globalThis.__alnoorPgUrl = undefined;
  }

  const isLocal =
    databaseUrl.includes('localhost') || databaseUrl.includes('127.0.0.1');

  const pgClient = postgres(databaseUrl, {
    ssl: isLocal ? false : 'require',
    prepare: false,
    max: 10,
    idle_timeout: 20,
    types: {
      bigint: {
        to: 20,
        from: [20],
        parse: (x: string) => Number(x),
        serialize: (x: number) => String(x),
      },
    },
  });

  const adapter = wrapPgClient(pgClient as unknown as PgQueryable, pgClient);
  globalThis.__alnoorPgClient = pgClient;
  globalThis.__alnoorPgUrl = databaseUrl;
  globalThis.__alnoorPgAdapter = adapter;
  return adapter;
}

// ---------------------------------------------------------------------------
// Local SQLite Adapter (offline dev & verification tests only)
// ---------------------------------------------------------------------------

function initializeSqliteSchema(db: Database.Database, dbPathKey: string): void {
  if (!globalThis.__alnoorSchemaInitialized) {
    globalThis.__alnoorSchemaInitialized = {};
  }
  if (globalThis.__alnoorSchemaInitialized[dbPathKey]) {
    return;
  }

  const schemaSql = fs.readFileSync(resolveSchemaSqlPath(), 'utf8');
  db.exec(schemaSql);

  // Lightweight additive migrations for existing local SQLite databases
  const additiveMigrations = [
    `ALTER TABLE orders ADD COLUMN receipt_token TEXT NOT NULL DEFAULT ''`,
    `ALTER TABLE returns ADD COLUMN refund_reference TEXT NOT NULL DEFAULT ''`,
  ];
  for (const stmt of additiveMigrations) {
    try {
      db.exec(stmt);
    } catch {
      // Column already exists
    }
  }

  globalThis.__alnoorSchemaInitialized[dbPathKey] = true;
}

let sqliteSavepointSeq = 0;

function wrapSqliteClient(rawDb: Database.Database, inTransaction = false): AlnoorDb {
  const adapter: AlnoorDb = {
    dialect: 'sqlite',

    async get<T = Record<string, unknown>>(
      sql: string,
      ...params: unknown[]
    ): Promise<T | undefined> {
      const normalized = params.map((p) => (p === undefined ? null : p));
      return rawDb.prepare(sql).get(...normalized) as T | undefined;
    },

    async all<T = Record<string, unknown>>(
      sql: string,
      ...params: unknown[]
    ): Promise<T[]> {
      const normalized = params.map((p) => (p === undefined ? null : p));
      return rawDb.prepare(sql).all(...normalized) as T[];
    },

    async run(sql: string, ...params: unknown[]): Promise<RunResult> {
      const normalized = params.map((p) => (p === undefined ? null : p));
      const res = rawDb.prepare(sql).run(...normalized);
      return {
        changes: Number(res.changes ?? 0),
        lastInsertRowid: Number(res.lastInsertRowid ?? 0),
      };
    },

    async exec(sql: string): Promise<void> {
      rawDb.exec(sql);
    },

    async transaction<T>(fn: (tx: AlnoorDb) => Promise<T>): Promise<T> {
      if (inTransaction) {
        const spName = `alnoor_sp_${++sqliteSavepointSeq}`;
        rawDb.exec(`SAVEPOINT ${spName}`);
        try {
          const result = await fn(wrapSqliteClient(rawDb, true));
          rawDb.exec(`RELEASE SAVEPOINT ${spName}`);
          return result;
        } catch (err) {
          try {
            rawDb.exec(`ROLLBACK TO SAVEPOINT ${spName}`);
            rawDb.exec(`RELEASE SAVEPOINT ${spName}`);
          } catch {
            // ignore rollback error
          }
          throw err;
        }
      }

      const prevQueue = globalThis.__alnoorSqliteTxQueue ?? Promise.resolve();
      let releaseQueue!: () => void;
      const nextQueue = new Promise<void>((resolve) => {
        releaseQueue = resolve;
      });
      globalThis.__alnoorSqliteTxQueue = prevQueue.then(() => nextQueue);

      await prevQueue;
      try {
        rawDb.exec('BEGIN IMMEDIATE');
        try {
          const result = await fn(wrapSqliteClient(rawDb, true));
          rawDb.exec('COMMIT');
          return result;
        } catch (err) {
          try {
            rawDb.exec('ROLLBACK');
          } catch {
            // ignore rollback error
          }
          throw err;
        }
      } finally {
        releaseQueue();
      }
    },
  };

  return adapter;
}

function getSqliteAdapter(): AlnoorDb {
  const resolvedPath = getResolvedDbPath();

  if (
    globalThis.__alnoorSqliteAdapter &&
    globalThis.__alnoorSqliteDb &&
    globalThis.__alnoorSqlitePath === resolvedPath
  ) {
    if (!globalThis.__alnoorSchemaInitialized?.[resolvedPath]) {
      initializeSqliteSchema(globalThis.__alnoorSqliteDb, resolvedPath);
    }
    return globalThis.__alnoorSqliteAdapter;
  }

  if (globalThis.__alnoorSqliteDb && globalThis.__alnoorSqlitePath !== resolvedPath) {
    try {
      globalThis.__alnoorSqliteDb.close();
    } catch {
      // Ignore close error when switching DB path
    }
    globalThis.__alnoorSqliteDb = undefined;
    globalThis.__alnoorSqlitePath = undefined;
    globalThis.__alnoorSqliteAdapter = undefined;
  }

  if (resolvedPath !== ':memory:') {
    const dir = path.dirname(resolvedPath);
    fs.mkdirSync(dir, { recursive: true });
  }

  // Dynamically load better-sqlite3 ONLY in the SQLite branch so serverless
  // deployments with DATABASE_URL never load native SQLite bindings.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const BetterSqlite3 = require('better-sqlite3') as typeof Database;
  const rawDb = new BetterSqlite3(resolvedPath);
  rawDb.pragma('journal_mode = WAL');
  rawDb.pragma('foreign_keys = ON');
  rawDb.pragma('busy_timeout = 5000');

  initializeSqliteSchema(rawDb, resolvedPath);

  const adapter = wrapSqliteClient(rawDb, false);
  globalThis.__alnoorSqliteDb = rawDb;
  globalThis.__alnoorSqlitePath = resolvedPath;
  globalThis.__alnoorSqliteAdapter = adapter;

  return adapter;
}

// ---------------------------------------------------------------------------
// Public Entry Points
// ---------------------------------------------------------------------------

export function getDb(): AlnoorDb {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (databaseUrl) {
    return getPostgresAdapter(databaseUrl);
  }
  return getSqliteAdapter();
}

export async function ensureDbReady(): Promise<AlnoorDb> {
  const db = getDb();
  if (db.dialect === 'postgres') {
    await db.get('SELECT 1 AS ok');
  }
  return db;
}

export async function closeDb(): Promise<void> {
  if (globalThis.__alnoorPgClient) {
    try {
      await globalThis.__alnoorPgClient.end({ timeout: 5 });
    } catch {
      // Ignore close error
    }
    globalThis.__alnoorPgClient = undefined;
    globalThis.__alnoorPgUrl = undefined;
    globalThis.__alnoorPgAdapter = undefined;
  }

  if (globalThis.__alnoorSqliteDb) {
    const currentPath = globalThis.__alnoorSqlitePath;
    try {
      globalThis.__alnoorSqliteDb.close();
    } catch {
      // Ignore close error
    }
    globalThis.__alnoorSqliteDb = undefined;
    globalThis.__alnoorSqlitePath = undefined;
    globalThis.__alnoorSqliteAdapter = undefined;
    if (currentPath && globalThis.__alnoorSchemaInitialized) {
      delete globalThis.__alnoorSchemaInitialized[currentPath];
    }
  }
}

// ---------------------------------------------------------------------------
// Store Settings & Encrypted / Vault Secret Helpers
// ---------------------------------------------------------------------------

export async function setSecretSetting(
  db: AlnoorDb,
  key: string,
  value: string
): Promise<void> {
  const nowIso = new Date().toISOString();
  const trimmed = value ?? '';

  if (db.dialect === 'postgres') {
    await db.get(
      'SELECT public.private_set_secret(?, ?)',
      `alnoor_${key}`,
      trimmed
    );
    const sentinel = trimmed ? VAULT_SENTINEL : '';
    await db.run(
      `INSERT INTO store_settings (key, value, updated_at)
       VALUES (?, ?, ?)
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = EXCLUDED.updated_at`,
      key,
      sentinel,
      nowIso
    );
    return;
  }

  const storedValue = trimmed ? encryptSettingValue(trimmed) : '';
  await db.run(
    `INSERT INTO store_settings (key, value, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = EXCLUDED.updated_at`,
    key,
    storedValue,
    nowIso
  );
}

export async function getStoreSettings(db?: AlnoorDb): Promise<StoreSettings> {
  const conn = db ?? getDb();
  const rows = await conn.all<{ key: string; value: string }>(
    'SELECT key, value FROM store_settings'
  );

  const settings: StoreSettings = {};
  let hasVaultSecrets = false;

  for (const row of rows) {
    if (conn.dialect === 'postgres' && row.value === VAULT_SENTINEL) {
      hasVaultSecrets = true;
      settings[row.key] = '';
    } else if (row.value.startsWith(ENC_PREFIX)) {
      settings[row.key] = decryptSettingValue(row.value);
    } else {
      settings[row.key] = row.value;
    }
  }

  if (conn.dialect === 'postgres' && hasVaultSecrets) {
    const vaultRows = await conn.all<{ key: string; secret_val: string | null }>(
      `SELECT key, public.private_get_secret('alnoor_' || key) AS secret_val
       FROM store_settings
       WHERE value = ?`,
      VAULT_SENTINEL
    );
    for (const vRow of vaultRows) {
      settings[vRow.key] = vRow.secret_val ?? '';
    }
  }

  return settings;
}

export async function getPublicStoreSettings(db?: AlnoorDb): Promise<StoreSettings> {
  const conn = db ?? getDb();
  const placeholders = PUBLIC_SETTING_KEYS.map(() => '?').join(', ');
  const rows = await conn.all<{ key: string; value: string }>(
    `SELECT key, value FROM store_settings WHERE key IN (${placeholders})`,
    ...PUBLIC_SETTING_KEYS
  );
  const pub: StoreSettings = {};
  for (const row of rows) {
    pub[row.key] = row.value;
  }
  return pub;
}
