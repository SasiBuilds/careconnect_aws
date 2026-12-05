import dotenv from 'dotenv';
import express from 'express';
import path from 'path';
import { createApp } from './server/app';
import { loadServerConfig } from './server/config';
import { PgCareRepository } from './server/repositories/careRepository';
import { createDefaultNotificationProvider } from './server/services/notificationProvider';
import { logEvent } from './server/utils/logger';
import {
  checkDatabaseHealth,
  closePool,
  getPool,
  isDatabaseConfigured,
  runMigrations,
  verifyDatabaseSchema,
} from './src/db/index';

dotenv.config();

async function startServer() {
  const config = loadServerConfig();
  const repo = new PgCareRepository();
  const notificationProvider = createDefaultNotificationProvider(
    config.smsProvider,
    config.isProduction,
    {
      awsRegion: config.awsRegion,
      awsSnsEnabled: config.awsSnsEnabled,
      awsSnsSenderId: config.awsSnsSenderId,
      awsSnsSmsType: config.awsSnsSmsType,
    }
  );

  if (isDatabaseConfigured() && process.env.AUTO_MIGRATE !== 'false') {
    try {
      await runMigrations();
      const verification = await verifyDatabaseSchema();
      logEvent('info', 'postgres_migrations_verified', {
        presentTableCount: verification.presentTables.length,
        schemaReady: verification.schemaReady,
      });
    } catch (err: any) {
      logEvent('error', 'postgres_startup_migration_failed', {
        errorMessage: err?.message || 'Unknown migration error',
      });
    }
  }

  const pgPool =
    config.rateLimitStore === 'postgres' && isDatabaseConfigured() ? getPool() : undefined;

  const app = createApp({
    repo,
    checkDb: checkDatabaseHealth,
    verifySchema: verifyDatabaseSchema,
    notificationProvider,
    config,
    pgPool,
  });

  if (!config.isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const server = app.listen(config.port, '0.0.0.0', () => {
    logEvent('info', 'careconnect_server_started', {
      port: config.port,
      env: config.nodeEnv,
      provider: notificationProvider.providerName,
      rateLimitStore: pgPool ? 'postgres' : 'memory',
      awsRegion: config.awsRegion,
    });
  });

  const shutdown = async () => {
    server.close(async () => {
      await closePool();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

startServer().catch((err) => {
  logEvent('error', 'careconnect_server_startup_error', {
    errorMessage: err?.message || 'Unknown startup error',
  });
  process.exit(1);
});
