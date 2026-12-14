import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { config } from 'dotenv';
import pg from 'pg';
const root = fileURLToPath(new URL('../', import.meta.url));
config({
  path: [new URL('../.env.migrations', import.meta.url), new URL('../.env', import.meta.url)],
  quiet: true,
});
const url = new URL(process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL);
const schema = `pump_audit_${randomBytes(8).toString('hex')}`;
const pool = new pg.Pool({ connectionString: url.toString(), connectionTimeoutMillis: 3000 });
const client = await pool.connect();
try {
  await client.query(`CREATE SCHEMA "${schema}"`);
  await client.query(`SET search_path TO "${schema}"`);
  const journal = JSON.parse(
    await readFile(new URL('../drizzle/meta/_journal.json', import.meta.url), 'utf8'),
  );
  await client.query('BEGIN');
  for (const entry of journal.entries) {
    const sql = await readFile(new URL(`../drizzle/${entry.tag}.sql`, import.meta.url), 'utf8');
    for (const statement of sql.split('--> statement-breakpoint'))
      if (statement.trim()) await client.query(statement.replaceAll('"public".', `"${schema}".`));
  }
  await client.query('COMMIT');
  url.searchParams.set('options', `-c search_path=${schema}`);
  const code = await new Promise((resolve, reject) => {
    const child = spawn(
      process.execPath,
      [fileURLToPath(new URL('../../node_modules/vitest/vitest.mjs', import.meta.url)), 'run'],
      {
        cwd: root,
        stdio: 'inherit',
        env: { ...process.env, TEST_DATABASE_URL: url.toString(), RUN_DB_TESTS: '1' },
      },
    );
    child.on('error', reject);
    child.on('exit', resolve);
  });
  process.exitCode = Number(code) || 0;
} catch (error) {
  await client.query('ROLLBACK').catch(() => {});
  console.error('Integration check failed:', error.message);
  process.exitCode = 1;
} finally {
  // This generated, validated identifier belongs exclusively to this test run.
  if (/^pump_audit_[a-f0-9]{16}$/.test(schema)) await client.query(`DROP SCHEMA "${schema}" CASCADE`);
  client.release();
  await pool.end();
}
