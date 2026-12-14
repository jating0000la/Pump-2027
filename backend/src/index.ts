import type { Server } from 'node:http';
import { createApp } from './app.ts';
import { SHUTDOWN_TIMEOUT_MS } from './config/constants.ts';
import { env } from './config/env.ts';
import { closeDatabase } from './db/client.ts';
import { logger } from './lib/logger.ts';

const app = createApp();

const server: Server = app.listen(env.PORT, env.HOST, () => {
  logger.info(
    { host: env.HOST, port: env.PORT, environment: env.NODE_ENV },
    'Pump API is listening',
  );
});
server.requestTimeout = 30_000;
server.headersTimeout = 15_000;
server.keepAliveTimeout = 5_000;

server.on('error', (err) => {
  logger.fatal({ err, port: env.PORT }, 'HTTP server failed to start');
  process.exit(1);
});

let shuttingDown = false;

async function shutdown(signal: string, exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;

  logger.info({ signal }, 'Shutting down gracefully');

  const forceTimer = setTimeout(() => {
    logger.error({ timeoutMs: SHUTDOWN_TIMEOUT_MS }, 'Graceful shutdown timed out; forcing exit');
    process.exit(1);
  }, SHUTDOWN_TIMEOUT_MS);
  forceTimer.unref();

  server.closeIdleConnections();

  server.close(async (closeError) => {
    if (closeError) {
      logger.error({ err: closeError }, 'Error while closing HTTP server');
      process.exitCode = 1;
    }

    try {
      await closeDatabase();
    } catch (err) {
      logger.error({ err }, 'Error while closing the database pool');
      process.exitCode = 1;
    }

    clearTimeout(forceTimer);
    logger.info('Shutdown complete');
    process.exit(process.exitCode ?? exitCode);
  });
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));

process.on('unhandledRejection', (reason) => {
  logger.fatal({ err: reason }, 'Unhandled promise rejection');
  void shutdown('unhandledRejection', 1);
});

process.on('uncaughtException', (err) => {
  logger.fatal({ err }, 'Uncaught exception');
  void shutdown('uncaughtException', 1);
});
