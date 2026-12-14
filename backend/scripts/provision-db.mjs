import { readFile, writeFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { config } from 'dotenv';
import pg from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';

const root = fileURLToPath(new URL('../', import.meta.url));
const envPath = new URL('../.env', import.meta.url);
config({ path: envPath, quiet: true });
const source = new URL(process.env.DATABASE_URL);
const database = source.pathname.slice(1);
if (!/^[a-z][a-z0-9_]{2,35}$/.test(database))
  throw new Error('Use a simple lowercase database name (3–36 characters).');
const owner = `${database}_owner`;
const runtime = `${database}_app`;
const maintenance = new URL(source);
maintenance.pathname = '/postgres';
const admin = new pg.Pool({
  connectionString: maintenance.toString(),
  connectionTimeoutMillis: 3000,
});
let migrationPool;
try {
  if ((await admin.query('SELECT 1 FROM pg_database WHERE datname=$1', [database])).rowCount)
    throw new Error(
      'Database already exists. Provisioning stopped without changes. Use documented migration and grant steps for an existing database.',
    );
  if (
    (await admin.query('SELECT 1 FROM pg_roles WHERE rolname=ANY($1)', [[owner, runtime]])).rowCount
  )
    throw new Error(
      'One of the intended roles already exists. Provisioning stopped without changes.',
    );
  const ownerPassword = randomBytes(36).toString('base64url');
  const runtimePassword = randomBytes(36).toString('base64url');
  // Names are allowlisted above; generated passwords contain only base64url characters.
  await admin.query(
    `CREATE ROLE "${owner}" LOGIN PASSWORD '${ownerPassword}' NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION`,
  );
  await admin.query(
    `CREATE ROLE "${runtime}" LOGIN PASSWORD '${runtimePassword}' NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION`,
  );
  await admin.query(`CREATE DATABASE "${database}" OWNER "${owner}"`);
  await admin.query(`REVOKE ALL ON DATABASE "${database}" FROM PUBLIC`);
  await admin.query(`GRANT CONNECT ON DATABASE "${database}" TO "${runtime}"`);
  const migrationUrl = new URL(source);
  migrationUrl.username = owner;
  migrationUrl.password = ownerPassword;
  const runtimeUrl = new URL(source);
  runtimeUrl.username = runtime;
  runtimeUrl.password = runtimePassword;
  // Save generated credentials before migrations, allowing recovery if a migration fails.
  let contents = (await readFile(envPath, 'utf8')).replace(/^MIGRATION_DATABASE_URL=.*\r?\n?/m,'');
  const updates = {
    DATABASE_URL: runtimeUrl.toString(),
    AUTH_SECRET: randomBytes(48).toString('base64url'),
    HOST: '127.0.0.1',
  };
  await writeFile(
    new URL('../.env.migrations', import.meta.url),
    `MIGRATION_DATABASE_URL=${migrationUrl.toString()}\n`,
    { mode: 0o600 },
  );
  for (const [key, value] of Object.entries(updates)) {
    const pattern = new RegExp(`^${key}=.*$`, 'm');
    contents = pattern.test(contents)
      ? contents.replace(pattern, `${key}=${value}`)
      : `${contents.trimEnd()}\n${key}=${value}\n`;
  }
  await writeFile(envPath, contents, { mode: 0o600 });
  migrationPool = new pg.Pool({ connectionString: migrationUrl.toString() });
  await migrate(drizzle(migrationPool), { migrationsFolder: `${root}/drizzle` });
  await migrationPool.query('REVOKE CREATE ON SCHEMA public FROM PUBLIC');
  await migrationPool.query(`GRANT USAGE ON SCHEMA public TO "${runtime}"`);
  await migrationPool.query(
    `GRANT SELECT,INSERT,UPDATE ON users,tanks,tank_nozzles,fuel_rates,nozzle_entries,fuel_in_entries,dip_tests,opening_stocks TO "${runtime}"`,
  );
  await migrationPool.query(
    `GRANT SELECT,INSERT ON audit_events,payment_collections,payment_collection_nozzles TO "${runtime}"`,
  );
  await migrationPool.query(
    `GRANT SELECT,INSERT,UPDATE,DELETE ON sessions,auth_rate_limits TO "${runtime}"`,
  );
  console.log(
    'Database created and migrated. Runtime credentials saved to backend/.env; owner credentials saved separately to backend/.env.migrations.',
  );
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Database provisioning failed.');
  process.exitCode = 1;
} finally {
  await migrationPool?.end();
  await admin.end();
}
