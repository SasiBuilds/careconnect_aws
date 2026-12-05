import { defineConfig } from 'drizzle-kit';
import * as dotenv from 'dotenv';

dotenv.config();

const useSsl =
  process.env.PGSSL === 'true' ||
  (process.env.NODE_ENV === 'production' && process.env.PGSSL !== 'false');

const sslConfig = useSsl
  ? { rejectUnauthorized: process.env.PGSSL_REJECT_UNAUTHORIZED !== 'false' }
  : false;

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  schemaFilter: ['public'],
  dbCredentials: process.env.DATABASE_URL?.trim()
    ? {
        url: process.env.DATABASE_URL.trim(),
        ssl: sslConfig,
      }
    : {
        host: process.env.PGHOST || '127.0.0.1',
        port: Number(process.env.PGPORT || 5432),
        user: process.env.PGUSER || 'careconnect',
        password: process.env.PGPASSWORD || '',
        database: process.env.PGDATABASE || 'careconnect',
        ssl: sslConfig,
      },
  verbose: true,
  strict: true,
});
