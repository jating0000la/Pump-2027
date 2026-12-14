import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool, types } from 'pg';
import { env } from '../config/env.ts';
import { logger } from '../lib/logger.ts';
import * as schema from './schema.ts';

// A shift is a calendar date, never an instant. Avoid timezone shifts at midnight.
types.setTypeParser(1082, (value: string) => value);

export const pool = new Pool({
  connectionString: env.DATABASE_URL,
  max: env.DB_POOL_MAX,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 3_000,
  statement_timeout: 15_000,
  idle_in_transaction_session_timeout: 30_000,
});

pool.on('error', (err) => {
  logger.error({ err }, 'Unexpected PostgreSQL pool error');
});

export const db = drizzle(pool, { schema });

export async function checkDatabase(): Promise<boolean> {
  try {
    await pool.query('select 1');
    return true;
  } catch (err) {
    logger.warn({ err }, 'Database readiness check failed');
    return false;
  }
}

export async function closeDatabase(): Promise<void> {
  await pool.end();
}
