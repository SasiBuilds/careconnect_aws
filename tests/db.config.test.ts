import assert from 'node:assert/strict';
import test from 'node:test';
import { loadServerConfig } from '../server/config';
import { buildPoolConfig, checkDatabaseHealth, isDatabaseConfigured } from '../src/db/index';

function withEnv(vars: Record<string, string | undefined>, fn: () => Promise<void> | void) {
  const previous: Record<string, string | undefined> = {};
  for (const key of Object.keys(vars)) {
    previous[key] = process.env[key];
    if (vars[key] === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = vars[key];
    }
  }

  return Promise.resolve(fn()).finally(() => {
    for (const key of Object.keys(previous)) {
      if (previous[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = previous[key];
      }
    }
  });
}

test('Database config prefers DATABASE_URL over individual PG* variables', async () => {
  await withEnv(
    {
      DATABASE_URL: 'postgresql://preferred_user:local_only@localhost:5432/preferred_db',
      PGHOST: 'fallback-host',
      PGPORT: '5433',
      PGUSER: 'fallback_user',
      PGPASSWORD: 'fallback_password',
      PGDATABASE: 'fallback_db',
      PGSSL: 'false',
      NODE_ENV: 'development',
    },
    () => {
      assert.equal(isDatabaseConfigured(), true);
      const poolConfig = buildPoolConfig();
      assert.equal(
        poolConfig.connectionString,
        'postgresql://preferred_user:local_only@localhost:5432/preferred_db'
      );
      assert.equal(poolConfig.host, undefined);
      assert.equal(poolConfig.ssl, undefined);
    }
  );
});

test('Database config supports individual PG* variables when DATABASE_URL is absent', async () => {
  await withEnv(
    {
      DATABASE_URL: undefined,
      PGHOST: '127.0.0.1',
      PGPORT: '5439',
      PGUSER: 'careconnect',
      PGPASSWORD: 'careconnect_dev_only',
      PGDATABASE: 'careconnect',
      PGSSL: 'false',
      NODE_ENV: 'development',
    },
    () => {
      assert.equal(isDatabaseConfigured(), true);
      const poolConfig = buildPoolConfig();
      assert.equal(poolConfig.connectionString, undefined);
      assert.equal(poolConfig.host, '127.0.0.1');
      assert.equal(poolConfig.port, 5439);
      assert.equal(poolConfig.user, 'careconnect');
      assert.equal(poolConfig.database, 'careconnect');
    }
  );
});

test('App and health check work cleanly without AWS credentials or a database configured', async () => {
  await withEnv(
    {
      DATABASE_URL: undefined,
      PGHOST: undefined,
      PGPORT: undefined,
      PGUSER: undefined,
      PGPASSWORD: undefined,
      PGDATABASE: undefined,
      AWS_ACCESS_KEY_ID: undefined,
      AWS_SECRET_ACCESS_KEY: undefined,
      AWS_REGION: undefined,
      SESSION_SECRET: undefined,
      NODE_ENV: 'development',
    },
    async () => {
      assert.equal(isDatabaseConfigured(), false);
      const health = await checkDatabaseHealth();
      assert.equal(health.status, 'unconfigured');
      assert.throws(() => buildPoolConfig(), /PostgreSQL database is not configured/);

      const config = loadServerConfig();
      assert.equal(config.isProduction, false);
      assert.equal(config.smsProvider, 'mock');
      assert.ok(config.sessionSecret.length >= 32);
    }
  );
});

test('PGSSL=false explicitly disables SSL even when NODE_ENV=production', async () => {
  await withEnv(
    {
      DATABASE_URL: 'postgresql://careconnect:local@localhost:5432/careconnect',
      NODE_ENV: 'production',
      PGSSL: 'false',
    },
    () => {
      const poolConfig = buildPoolConfig();
      assert.equal(poolConfig.ssl, undefined);
    }
  );
});

test('Production config throws when SESSION_SECRET is missing or too short', async () => {
  await withEnv(
    {
      NODE_ENV: 'production',
      SESSION_SECRET: undefined,
      REQUIRE_SESSION_SECRET: undefined,
    },
    () => {
      assert.throws(() => loadServerConfig(), /SESSION_SECRET/);
    }
  );

  await withEnv(
    {
      NODE_ENV: 'production',
      SESSION_SECRET: 'too-short-secret',
    },
    () => {
      assert.throws(() => loadServerConfig(), /SESSION_SECRET/);
    }
  );

  await withEnv(
    {
      NODE_ENV: 'production',
      SESSION_SECRET: 'a-strong-production-session-secret-with-32-plus-chars',
    },
    () => {
      const cfg = loadServerConfig();
      assert.equal(cfg.isProduction, true);
      assert.equal(cfg.sessionSecret, 'a-strong-production-session-secret-with-32-plus-chars');
    }
  );
});
