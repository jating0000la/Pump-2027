import type { PoolClient } from 'pg';
import { pool } from '../db/client.ts';

export async function transaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function audit(
  client: PoolClient,
  actorId: string | null,
  action: string,
  entity: string,
  entityId: string | null = null,
  details: unknown = {},
) {
  await client.query(
    'INSERT INTO audit_events(actor_id,action,entity,entity_id,details) VALUES($1,$2,$3,$4,$5)',
    [actorId, action, entity, entityId, JSON.stringify(details)],
  );
}
