# Safe Neon-to-RDS PostgreSQL Migration Plan (Singapore / `ap-southeast-1`)

This procedure migrates CareConnect's 13 production tables and data from the current **Neon PostgreSQL (Singapore)** database to **Amazon RDS PostgreSQL 16 (`ap-southeast-1`)** **without modifying or deleting the source Neon database**.

## 1. Safety Rules
- **Read-only source access**: Only `pg_dump` (read-only snapshot dump) runs against Neon. Never run `DROP`, `TRUNCATE`, `DELETE`, or schema migrations on Neon during cutover.
- **No public RDS access**: RDS resides in private DB subnets (`publicly_accessible = false`) with `rds.force_ssl = 1`. Run migration commands from a temporary AWS bastion/SSM Session Manager host or an ECS one-off task inside the VPC.
- **Pre-cutover freeze window**: Schedule a brief maintenance window (5–10 minutes) so no new writes land in Neon after the snapshot dump.

## 2. Tables Preserved (All 13 Core Tables + Drizzle Migration History)
1. `users`
2. `user_sessions`
3. `care_links`
4. `invite_codes`
5. `emergency_contacts`
6. `medicines`
7. `medication_logs`
8. `check_ins`
9. `sos_alerts`
10. `sos_notifications`
11. `family_posts`
12. `volunteer_tasks`
13. `notifications`
- Plus `drizzle.__drizzle_migrations` (or initialize schema cleanly via `node dist-server/migrate.mjs` and copy data).
- Note: When `RATE_LIMIT_STORE=postgres` is enabled on ECS, the backend also creates `auth_rate_limits` idempotently on RDS (`CREATE TABLE IF NOT EXISTS auth_rate_limits ...`) so Neon remains completely untouched.

## 3. Recommended Migration Procedure (Schema-First + Data-Only Dump)

Using Drizzle's schema migration on the fresh RDS instance first, followed by a `--data-only` dump from Neon, guarantees all constraints, indexes, foreign keys, and `drizzle.__drizzle_migrations` match your Git-tracked schema cleanly.

### Step A — Apply Drizzle Schema to Empty Amazon RDS
From inside the VPC (e.g., ECS one-off task or SSM bastion with RDS CA bundle):

```bash
export DATABASE_URL="postgresql://<DB_USER>:<RDS_PASSWORD>@<RDS_ENDPOINT>:5432/careconnect?sslmode=require"
export PGSSL="true"
export PGSSL_CA_PATH="/etc/ssl/certs/rds-global-bundle.pem"

# Verify empty target connectivity first (does not modify Neon)
psql "$DATABASE_URL" -c "SELECT version(), current_database();"

# Create all 13 tables, foreign keys, and indexes from ./drizzle/
node dist-server/migrate.mjs
```

### Step B — Read-Only Data Export from Neon
Run from a host with TLS access to Neon (never prints credentials in logs):

```bash
# Set NEON_DATABASE_URL in your shell securely (not saved to git or scripts)
pg_dump "$NEON_DATABASE_URL" \
  --data-only \
  --no-owner \
  --no-privileges \
  --disable-triggers \
  --format=custom \
  --file=careconnect_neon_data.dump
```

*Why `--disable-triggers`?* It allows foreign-keyed rows across `users`, `medicines`, `medication_logs`, `sos_alerts`, and `sos_notifications` to load cleanly in any table order while preserving all UUID primary keys.

### Step C — Restore Data into Amazon RDS
```bash
pg_restore \
  --dbname="$DATABASE_URL" \
  --data-only \
  --no-owner \
  --no-privileges \
  --disable-triggers \
  --single-transaction \
  --exit-on-error \
  careconnect_neon_data.dump
```

### Step D — Verify Tables, Row Counts, Indexes & Foreign Keys
Run on **both** Neon (read-only) and RDS and compare counts:

```sql
-- 1. Confirm all 13 tables exist
SELECT table_name
FROM information_schema.tables
WHERE table_schema = 'public'
ORDER BY table_name;

-- 2. Compare row counts across all 13 tables
SELECT 'users' AS tbl, COUNT(*) FROM users
UNION ALL SELECT 'user_sessions', COUNT(*) FROM user_sessions
UNION ALL SELECT 'care_links', COUNT(*) FROM care_links
UNION ALL SELECT 'invite_codes', COUNT(*) FROM invite_codes
UNION ALL SELECT 'emergency_contacts', COUNT(*) FROM emergency_contacts
UNION ALL SELECT 'medicines', COUNT(*) FROM medicines
UNION ALL SELECT 'medication_logs', COUNT(*) FROM medication_logs
UNION ALL SELECT 'check_ins', COUNT(*) FROM check_ins
UNION ALL SELECT 'sos_alerts', COUNT(*) FROM sos_alerts
UNION ALL SELECT 'sos_notifications', COUNT(*) FROM sos_notifications
UNION ALL SELECT 'family_posts', COUNT(*) FROM family_posts
UNION ALL SELECT 'volunteer_tasks', COUNT(*) FROM volunteer_tasks
UNION ALL SELECT 'notifications', COUNT(*) FROM notifications
ORDER BY tbl;

-- 3. Verify all foreign key constraints are valid and present
SELECT conname, conrelid::regclass AS table_name, confrelid::regclass AS referenced_table, convalidated
FROM pg_constraint
WHERE contype = 'f' AND connamespace = 'public'::regnamespace
ORDER BY table_name, conname;

-- 4. Verify all indexes (expected >= 17 unique/btree indexes + primary keys)
SELECT tablename, indexname
FROM pg_indexes
WHERE schemaname = 'public'
ORDER BY tablename, indexname;
```

### Step E — Application Smoke Test Against RDS
Once ECS tasks are pointed at RDS (`careconnect/prod/database-url` in AWS Secrets Manager):
1. Check `https://api.<your-domain>/api/health?verifySchema=true`.
2. Confirm `"database": "connected"` and `"schemaReady": true` with `"missingTables": []`.
3. Clean up the local dump file securely: `rm -f careconnect_neon_data.dump`.

## 4. Rollback Strategy
Because the existing Neon PostgreSQL database is **never modified or deleted**:
1. Update the `careconnect/prod/database-url` secret in AWS Secrets Manager back to the original Neon connection string (keep `RATE_LIMIT_STORE=memory` temporarily if Neon does not have `auth_rate_limits`).
2. Force a new ECS service deployment (`aws ecs update-service --force-new-deployment`) or roll back to the previous ECS task definition revision.
3. Verify `/api/health?verifySchema=true` reports `"database": "connected"`.
4. Leave the RDS instance paused/retained until root-cause investigation completes.
