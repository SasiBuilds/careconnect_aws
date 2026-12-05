import 'dotenv/config';
import { closePool, runMigrations } from './index';

async function main() {
  console.log('Running PostgreSQL migrations from ./drizzle...');
  await runMigrations();
  console.log('Migrations applied successfully.');
  await closePool();
}

main().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
