import fs from 'fs';
import path from 'path';
import { drizzle, NodePgDatabase } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool, PoolConfig } from 'pg';
import * as schema from './schema';

declare global {
  var _careConnectPgPool: Pool | undefined;
}

export const EXPECTED_SCHEMA_TABLES = [
  'care_links',
  'check_ins',
  'emergency_contacts',
  'family_posts',
  'invite_codes',
  'medication_logs',
  'medicines',
  'notifications',
  'sos_alerts',
  'sos_notifications',
  'user_sessions',
  'users',
  'volunteer_tasks',
] as const;

export function isDatabaseConfigured(): boolean {
  return Boolean(
    process.env.DATABASE_URL?.trim() ||
      (process.env.PGHOST?.trim() && process.env.PGDATABASE?.trim() && process.env.PGUSER?.trim())
  );
}

function connectionStringRequiresSsl(connectionString?: string): boolean {
  if (!connectionString) return false;
  try {
    const parsed = new URL(connectionString);
    const sslMode = (parsed.searchParams.get('sslmode') || '').toLowerCase();
    if (sslMode === 'disable') return false;
    if (
      sslMode === 'require' ||
      sslMode === 'verify-ca' ||
      sslMode === 'verify-full' ||
      parsed.hostname.endsWith('.neon.tech') ||
      parsed.hostname.endsWith('.rds.amazonaws.com')
    ) {
      return true;
    }
  } catch {
    if (
      connectionString.includes('neon.tech') ||
      connectionString.includes('.rds.amazonaws.com') ||
      connectionString.includes('sslmode=require')
    ) {
      return true;
    }
  }
  return false;
}

export function resolveSslConfig(connectionString?: string): PoolConfig['ssl'] {
  if (process.env.PGSSL === 'false') {
    return undefined;
  }

  const useSsl =
    process.env.PGSSL === 'true' ||
    process.env.NODE_ENV === 'production' ||
    connectionStringRequiresSsl(connectionString);

  if (!useSsl) return undefined;

  const caPath = process.env.PGSSL_CA_PATH?.trim();
  const caCert = caPath && fs.existsSync(caPath) ? fs.readFileSync(caPath, 'utf8') : undefined;

  return {
    rejectUnauthorized: process.env.PGSSL_REJECT_UNAUTHORIZED !== 'false',
    ...(caCert ? { ca: caCert } : {}),
  };
}

export function buildPoolConfig(): PoolConfig {
  const max = Number(process.env.PG_POOL_MAX || 10);

  // Preferred: single DATABASE_URL connection string
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (databaseUrl) {
    return {
      connectionString: databaseUrl,
      ssl: resolveSslConfig(databaseUrl),
      max,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000,
    };
  }

  // Alternative: individual PG* variables
  if (process.env.PGHOST?.trim() && process.env.PGDATABASE?.trim() && process.env.PGUSER?.trim()) {
    return {
      host: process.env.PGHOST.trim(),
      port: Number(process.env.PGPORT || 5432),
      user: process.env.PGUSER.trim(),
      password: process.env.PGPASSWORD ?? '',
      database: process.env.PGDATABASE.trim(),
      ssl: resolveSslConfig(),
      max,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000,
    };
  }

  throw new Error(
    'PostgreSQL database is not configured. Set DATABASE_URL (preferred) or PGHOST, PGDATABASE, and PGUSER.'
  );
}

export function getPool(): Pool {
  if (!global._careConnectPgPool) {
    global._careConnectPgPool = new Pool(buildPoolConfig());
    global._careConnectPgPool.on('error', (err) => {
      console.error('Unexpected PostgreSQL pool error:', err.message);
    });
  }
  return global._careConnectPgPool;
}

export type AppDatabase = NodePgDatabase<typeof schema>;

let _db: AppDatabase | null = null;

export function getDb(): AppDatabase {
  if (!_db) {
    _db = drizzle(getPool(), { schema });
  }
  return _db;
}

export async function listPublicTables(): Promise<string[]> {
  const result = await getPool().query<{ table_name: string }>(
    `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name ASC`
  );
  return result.rows.map((r) => r.table_name);
}

export async function verifyDatabaseSchema(): Promise<{
  schemaReady: boolean;
  presentTables: string[];
  missingTables: string[];
}> {
  const presentTables = await listPublicTables();
  const presentSet = new Set(presentTables);
  const missingTables = EXPECTED_SCHEMA_TABLES.filter((t) => !presentSet.has(t));
  return {
    schemaReady: missingTables.length === 0,
    presentTables,
    missingTables,
  };
}

export async function checkDatabaseHealth(): Promise<{
  status: 'connected' | 'disconnected' | 'unconfigured';
  latencyMs?: number;
  error?: string;
}> {
  if (!isDatabaseConfigured()) {
    return {
      status: 'unconfigured',
      error: 'Set DATABASE_URL (preferred) or PGHOST, PGDATABASE, and PGUSER.',
    };
  }

  const startedAt = Date.now();
  try {
    await getPool().query('SELECT 1');
    return {
      status: 'connected',
      latencyMs: Date.now() - startedAt,
    };
  } catch (err: any) {
    return {
      status: 'disconnected',
      latencyMs: Date.now() - startedAt,
      error: err?.message || 'Database connection failed',
    };
  }
}

export async function runMigrations(): Promise<void> {
  if (!isDatabaseConfigured()) {
    throw new Error(
      'Cannot run migrations: set DATABASE_URL (preferred) or PGHOST, PGDATABASE, and PGUSER.'
    );
  }
  const migrationsFolder = path.resolve(process.cwd(), 'drizzle');
  await migrate(getDb(), { migrationsFolder });
}

export async function closePool(): Promise<void> {
  if (global._careConnectPgPool) {
    await global._careConnectPgPool.end();
    global._careConnectPgPool = undefined;
    _db = null;
  }
}
