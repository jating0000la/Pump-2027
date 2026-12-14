// Isolated local UI verification. Never use this fixture server for real records.
import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { config } from 'dotenv';
import pg from 'pg';
config({
  path: [new URL('../.env.migrations', import.meta.url), new URL('../.env', import.meta.url)],
  quiet: true,
});
const url = new URL(process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL);
const schema = `pump_audit_${randomBytes(8).toString('hex')}`;
const owner = new pg.Pool({ connectionString: url.toString() });
const client = await owner.connect();
await client.query(`CREATE SCHEMA "${schema}"`);
await client.query(`SET search_path TO "${schema}"`);
const journal = JSON.parse(
  await readFile(new URL('../drizzle/meta/_journal.json', import.meta.url), 'utf8'),
);
for (const entry of journal.entries) {
  const sql = await readFile(new URL(`../drizzle/${entry.tag}.sql`, import.meta.url), 'utf8');
  for (const statement of sql.split('--> statement-breakpoint'))
    if (statement.trim()) await client.query(statement.replaceAll('"public".', `"${schema}".`));
}
client.release();
url.searchParams.set('options', `-c search_path=${schema}`);
Object.assign(process.env, {
  DATABASE_URL: url.toString(),
  NODE_ENV: 'test',
  LOG_LEVEL: 'silent',
  CORS_ORIGIN: 'http://127.0.0.1:5175',
  AUTH_SECRET: randomBytes(48).toString('base64url'),
});
const { hashPassword } = await import('../src/modules/auth/password.ts');
const { pool } = await import('../src/db/client.ts');
const { createApp } = await import('../src/app.ts');
await pool.query(
  "INSERT INTO users(username,password_hash,role,permissions,must_change_password) VALUES('ui_admin',$1,'admin','{}',false)",
  [await hashPassword('UI audit password 2027!')],
);
const server = createApp().listen(4001, '127.0.0.1', () =>
  console.log('Isolated UI audit API ready on 127.0.0.1:4001.'),
);
let closing = false;
async function stop() {
  if (closing) return;
  closing = true;
  server.close();
  server.closeAllConnections();
  await pool.end();
  if (!/^pump_audit_[a-f0-9]{16}$/.test(schema)) throw new Error('Invalid cleanup schema');
  await owner.query(`DROP SCHEMA "${schema}" CASCADE`);
  await owner.end();
  process.exit(0);
}
process.on('SIGINT', () => void stop());
process.on('SIGTERM', () => void stop());
