# Pump 2027

Fuel stock, daily meter readings and machine-wise payment reconciliation, using React, Express and PostgreSQL. Business records are shared in PostgreSQL; browsers do not hold login tokens or authoritative records.

## Accounts and page access

There is no public signup. Create the first administrator in a private terminal:

```powershell
npm run admin:create -w backend
```

The command prompts for a username and a masked password of 15–128 characters. There are no default production credentials. An existing administrator creates other accounts in **Users & Access**, selects allowed pages and can disable accounts or reset passwords. New and reset passwords must be changed on first sign-in. Permission changes, disabling an account and password resets revoke its sessions. Administrators always have full access and cannot remove their own administrator access.

| Page | Administrator | Collector with that page allowed |
| --- | --- | --- |
| Tank Master | Manage tanks and mappings | Read only |
| Fuel Rate | Manage rates | Read only |
| Daily Entry | Record, correct and remove entries | Record and update daily entries |
| Payment Collection | Record handovers | Record handovers |
| Stock Report | View | View |
| Collection Report | View | View |
| Users & Access / audit log | Manage / view | No access |

API permissions are checked independently of navigation. Reports receive the source records needed for their calculations. A user allowed to record collections can see collection history; page grants do not restrict individual machines or individual salespeople.

## Local setup

Use Node.js 24 LTS and PostgreSQL 17. Install dependencies with `npm ci`. Copy `backend/.env.example` to `backend/.env` and configure the database and exact browser origin.

For a **new, nonexistent database**, temporarily set `DATABASE_URL` to a local PostgreSQL provisioning account and the intended database name, then run:

```powershell
npm run db:provision -w backend
```

The script refuses to overwrite an existing database or roles. It creates a separate schema owner and restricted runtime login, applies migrations and writes random credentials to ignored local files. Runtime settings go in `backend/.env`; owner credentials go in `backend/.env.migrations`. Protect both files with operating-system permissions. On a deployment host the API service account must not be able to read `.env.migrations`.

For an existing database, take a backup first, configure `MIGRATION_DATABASE_URL` in `.env.migrations`, review SQL under `backend/drizzle`, and run `npm run db:migrate`. Never use `db:push` on production. Apply [runtime grants](deploy/runtime-grants.sql) as the schema owner. The grants file uses the default role name; edit it if your role differs. Migrations fail rather than discard invalid or case-colliding historical records. Existing API rows retain nullable legacy relationship fields; reconcile their tank/nozzle links before operational use. New API writes always resolve canonical foreign keys.

After provisioning, create the administrator, then run `npm run dev`. Vite serves the app on `http://localhost:5173` and proxies `/api` to `127.0.0.1:4000`. For another preview port, include its exact origin in `CORS_ORIGIN`. Keep browser API requests on the same origin.

Offline administrator recovery is available to an operator with database access:

```powershell
npm run admin:reset -w backend
```

It prompts privately and revokes previous sessions. Ordinary user resets belong in Users & Access.

## Previous browser data

On the original browser and origin, sign in as admin and open Users & Access. Export the browser backup before importing. Import is allowed only while all server business tables are empty. It validates every record in one transaction, rejects inconsistent readings or mappings and retains original receipt timestamps and dip geometry. Browser copies remain untouched. Review totals before retiring browser copies on shared computers. Imports larger than the 1 MB request limit require a reviewed offline migration; do not split them into repeated imports.

## Calculations

- Nozzle sales = current reading − previous reading. A backdated correction also recalculates the following reading.
- Actual sales = nozzle sales − testing.
- Closing stock = opening + received + testing − nozzle sales.
- Next-day opening carries the prior closing balance. The earliest manual opening entry establishes each tank's baseline.
- Machine gross amount = sum of each fuel's actual sales litres × its effective rate. Different fuels on the four nozzles are priced separately.
- Pending balance = machine gross amount − Cash − UPI − Fleet − Bank Transfer − Other. Each collection is counted once regardless of selected nozzle count. Negative balances indicate excess collection; missing rates leave the affected amount unavailable.

Nozzle and testing records retain their machine at entry time. Avoid changing machine mappings partway through a shift; one daily totaliser reading cannot split a nozzle's sales between two machines. Historical rate corrections recalculate affected reports and are audited. Collection receipts are append-only; there is no receipt void/refund screen in this version.

## Verification

```powershell
npm run typecheck
npm run lint
npm run test:integration -w backend
npm run test -w frontend
npm run build
npm audit --audit-level=moderate
```

Integration tests apply every migration to a random `pump_audit_*` schema, exercise real PostgreSQL transactions and remove only that schema afterward. They do not alter business tables in `public`. The schema owner needs permission to create schemas. GitHub Actions runs the same checks with an ephemeral PostgreSQL service. An explicit esbuild override patches a development-only transitive advisory in Drizzle's legacy loader; migration generation and a clean install were verified with it.

For a disposable browser check, run `node --import tsx backend/scripts/preview-audit.mjs` and point the Vite preview proxy at `http://127.0.0.1:4001` on port 5175. This script creates fixture credentials and must never serve production records. Stop it with Ctrl+C to remove its schema. `node backend/scripts/verify-backup.mjs` exercises backup recovery of those fixtures using PostgreSQL client tools.

## Production deployment

1. Build and run checks before deployment. Migrate using the owner account, then apply runtime grants. Keep PostgreSQL private, and use a verified TLS connection if it is remote.
2. Set `NODE_ENV=production`, a stable random `AUTH_SECRET` of at least 43 characters, and `CORS_ORIGIN=https://your-real-host`. Generate a secret with `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`. All workers need the same secret. Placeholder secrets and HTTP production origins are rejected.
3. Serve `frontend/dist` through the provided Caddyfile, with `DOMAIN`, `WEB_ROOT` and `API_UPSTREAM` configured. Start the API with PM2. The API binds to loopback; expose only HTTPS through Caddy. Production cookies require HTTPS. Run as a dedicated OS account and restrict environment files, logs and database credentials.
4. Validate Caddy configuration and test the real hostname, TLS certificate, forwarded client IP, session cookie, allowed/denied pages and login throttling. Check `/api/health` for liveness and `/api/health/ready` for database readiness. Configure monitoring, log rotation and disk-space alerts.
5. Schedule encrypted off-host backups, choose a retention policy and perform a restore drill before live use. The local audit does not establish a production recovery objective or validate a remote host.

Use an operator-only PostgreSQL passfile or secret manager for backups; keep passwords out of command arguments and logs:

```text
pg_dump --host DB_HOST --username BACKUP_ROLE --dbname pump2027 --format=custom --file BACKUP_PATH
pg_restore --list BACKUP_PATH
pg_restore --host RESTORE_HOST --username RESTORE_ROLE --dbname EMPTY_RESTORE_DATABASE --no-owner --no-acl --exit-on-error BACKUP_PATH
```

Restore into a separate empty database, compare counts and reconciliation totals, apply runtime grants, and revoke restored sessions before reconnecting users. Never overwrite the live database as a test. Backups contain personal/account data and password hashes; encrypt and restrict them. Rate limiting is shared in PostgreSQL; use a reverse-proxy or network limit as additional protection on an internet-facing installation.

See the [final audit](docs/production-audit.md) for findings, evidence and remaining deployment requirements.
