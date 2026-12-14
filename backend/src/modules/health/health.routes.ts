import { Router } from 'express';
import { SERVICE_NAME, SERVICE_VERSION } from '../../config/constants.ts';
import { checkDatabase } from '../../db/client.ts';

export const healthRouter = Router();

/** Liveness: the process is running and can serve HTTP. */
healthRouter.get('/', (_req, res) => {
  res.json({
    status: 'ok',
    service: SERVICE_NAME,
    version: SERVICE_VERSION,
    uptime: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

/** Readiness: dependencies (currently PostgreSQL) are reachable. */
healthRouter.get('/ready', async (_req, res) => {
  const databaseReady = await checkDatabase();

  res.status(databaseReady ? 200 : 503).json({
    status: databaseReady ? 'ready' : 'degraded',
    checks: {
      database: databaseReady ? 'up' : 'down',
    },
    timestamp: new Date().toISOString(),
  });
});
