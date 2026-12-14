// Exercises pg_dump / pg_restore / psql using ONLY disposable UI audit fixtures.
import { randomBytes } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { config } from 'dotenv';
import pg from 'pg';
config({
  path: [new URL('../.env.migrations', import.meta.url), new URL('../.env', import.meta.url)],
  quiet: true,
});
const url = new URL(process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL);
const pool = new pg.Pool({ connectionString: url.toString() });
const target = `pump_restore_${randomBytes(8).toString('hex')}`;
const directory = fileURLToPath(new URL('../../.audit', import.meta.url));
await mkdir(directory, { recursive: true });
const dump = `${directory}/recovery-fixture.dump`;
const commandEnv = {
  ...process.env,
  PGHOST: url.hostname,
  PGPORT: url.port || '5432',
  PGDATABASE: url.pathname.slice(1),
  PGUSER: decodeURIComponent(url.username),
  PGPASSWORD: decodeURIComponent(url.password),
};
async function run(command, args, input) {
  return await new Promise((resolve, reject) => {
    const child = spawn(command, args, { env: commandEnv, stdio: ['pipe', 'pipe', 'pipe'] });
    let output = '';
    let error = '';
    child.stdout.on('data', (data) => (output += data));
    child.stderr.on('data', (data) => (error += data));
    child.on('error', reject);
    child.on('exit', (code) =>
      code === 0 ? resolve(output) : reject(new Error(`${command} failed: ${error}`)),
    );
    child.stdin.end(input);
  });
}
try {
  const candidates = (
    await pool.query(
      "SELECT schema_name FROM information_schema.schemata WHERE schema_name ~ '^pump_audit_[a-f0-9]{16}$'",
    )
  ).rows;
  const sources = [];
  for (const row of candidates) {
    const name = row.schema_name;
    if (!/^pump_audit_[a-f0-9]{16}$/.test(name)) continue;
    const exists = (await pool.query('SELECT to_regclass($1) AS name', [`${name}.users`])).rows[0]
      .name;
    if (
      exists &&
      (await pool.query(`SELECT 1 FROM "${name}".users WHERE username='ui_admin'`)).rowCount
    )
      sources.push(name);
  }
  if (sources.length !== 1)
    throw new Error('Run one isolated preview-audit server before verifying backup recovery.');
  const source = sources[0];
  await run('pg_dump', ['--format=custom', '--inserts', '--schema', source, '--file', dump]);
  const sql = await run('pg_restore', ['--no-owner', '--no-acl', '--file=-', dump]);
  await run(
    'psql',
    ['-X', '--single-transaction', '--set', 'ON_ERROR_STOP=1', '--quiet'],
    sql.replaceAll(source, target),
  );
  const summary = async (schema) =>
    (
      await pool.query(
        `SELECT (SELECT count(*)::int FROM "${schema}".users) AS users,(SELECT count(*)::int FROM "${schema}".nozzle_entries) AS readings,(SELECT count(*)::int FROM "${schema}".payment_collections) AS receipts,(SELECT sum(amount)::text FROM "${schema}".payment_collections) AS amount`,
      )
    ).rows[0];
  const before = await summary(source);
  const after = await summary(target);
  if (JSON.stringify(before) !== JSON.stringify(after))
    throw new Error('Recovered data does not match source.');
  console.log(JSON.stringify({ backupRestore: 'passed', verified: after }));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  if (/^pump_restore_[a-f0-9]{16}$/.test(target)) await pool.query(`DROP SCHEMA IF EXISTS "${target}" CASCADE`);
  await pool.end();
}
