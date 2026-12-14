# Production and security audit

Review date: 14 December 2026. Scope: this repository, the local PostgreSQL schema and role, dependency advisories, application integration tests, and the local browser workflow. This is an implementation review and verification report, not an independent penetration-test certification.

## Result

Authentication, administrator-managed accounts, per-user page grants and API authorization are implemented. Operational records are now authoritative in PostgreSQL. The configured local database was absent; it was created and migrated, with separate owner and restricted application roles. Its public business tables remain empty and no production administrator password was chosen or published. Existing browser data was preserved for an explicit admin import.

The application changes pass the checks below. Live deployment is conditional on first-admin setup, a real HTTPS host, protected secrets, firewall rules, monitoring and a verified production backup process. Those cannot be established from a local build alone.

## Findings and remediation

| Finding | Initial severity | Resolution |
| --- | --- | --- |
| No login or server-side access restrictions | Critical | Username/password sessions; no public signup; every business endpoint requires authentication and page permission. |
| Browser-only operational records | High | Shared database APIs; forms await confirmed saves and show server failures; transactional, admin-only import preserves browser copies. |
| Superuser connection and missing configured database | High | Created schema owner and restricted runtime role; owner credentials stored separately from runtime configuration. |
| Untrusted client fuel, tank and machine snapshots | High | Server resolves active nozzle/tank mappings, validates dates and amounts, computes sales and dips, and rejects cross-machine selections. |
| Missing account lifecycle controls | High | Admin creation/reset/disable/page grants, forced temporary password change, session expiry and revocation, offline admin bootstrap/recovery. |
| CSRF and unrestricted origin configuration | High | Exact origins, custom request header, JSON writes, SameSite cookies and session-bound CSRF tokens. Production requires HTTPS origins. |
| Incomplete database integrity rules | High | Foreign keys, case-insensitive unique indexes, quantity/amount checks, tank/nozzle master tables, normalized receipt nozzle links and transaction audit events. |
| Repeated collection submission could duplicate money | High | User-bound idempotency key and canonical payload hash; receipt and nozzle links commit together. |
| Backdated readings left subsequent sales stale | Medium | Recalculate the following reading atomically; reject readings outside adjacent meter values. |
| SQL dates serialized as timestamps | Medium | Preserve PostgreSQL DATE as YYYY-MM-DD, avoiding timezone changes to selected shifts. |
| Current machine mappings changed historical reports | Medium | New nozzle/testing entries retain machine snapshots; legacy entries retain a documented fallback. |
| Development esbuild advisory through Drizzle tooling | Moderate | Targeted override to 0.25.12; clean install, build and Drizzle generation verified. |
| Mobile header hid account/logout controls | Medium | Account and logout remain visible on small screens. |
| Public frontend source maps | Low | Production build source maps disabled. |

## Security design

Passwords use salted scrypt with N=131072, r=8 and p=1, matching an [OWASP-supported scrypt configuration](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html). Passwords are 15–128 characters, are not logged or returned, and nonexistent accounts perform the same derivation work. Per-process derivations are capped at two concurrent operations. PostgreSQL limits login attempts to 10 per username and 30 per client IP in 15 minutes.

Sessions use cryptographically random 256-bit opaque tokens; PostgreSQL stores SHA-256 hashes. Production uses a `__Host-` cookie with HttpOnly, Secure, SameSite=Strict and Path=/, without Domain. Sessions expire after 8 hours or 30 minutes of inactivity by default. Password changes rotate sessions and invalidate other tokens; permission and account changes revoke all target sessions. Session creation rechecks the current password hash and active account under a database lock, preventing a concurrent password reset from issuing a stale session. These measures follow the [OWASP session guidance](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html).

Unsafe requests require an allowed Origin and X-Pump-Request header. Authenticated mutations also require an HMAC token tied to the session; tokens stay in browser memory. JSON-only writes and strict origin validation supplement SameSite cookies, consistent with [OWASP CSRF guidance](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html). React renders text without raw HTML. Caddy supplies frontend CSP and security headers; Express uses Helmet, suppresses its version header and marks API responses no-store.

Business changes and audit inserts share a transaction. Financial updates include before/after snapshots; deletion is a soft delete restricted to administrators. Receipts and audit events are append-only at the runtime database privilege level. A global advisory lock serializes domain writes to prevent concurrent mapping/reading inconsistencies. Parameterized SQL is used for values; dynamic identifiers come from fixed resource maps. Bodies are limited to 1 MB; database and HTTP timeouts are configured.

## Database review

Tables added: users, sessions, auth_rate_limits, audit_events, tanks, tank_nozzles, payment_collections and payment_collection_nozzles. Existing rates, daily readings, fuel movements, dips and opening stocks gain actor/relationship fields and soft-delete metadata. New APIs always populate canonical relationships. Nullable relationship fields permit older database records to survive schema upgrades; existing installations need a reconciliation of those legacy links before use. Migration constraints deliberately reject invalid existing quantities, meter differences and case-colliding keys instead of silently rewriting data.

The actual local runtime role was checked: superuser=false, CREATEDB=false, CREATEROLE=false, schema CREATE=false, audit UPDATE=false, receipt UPDATE=false and receipt DELETE=false. It has only the SELECT/INSERT/UPDATE permissions required for operational tables and cleanup privileges on sessions/rate limits. Schema ownership remains with a different account. OS-level separation of owner credentials must also be applied on deployment hosts.

Receipts count once regardless of selected nozzle count. Foreign keys link selected nozzles to the receipt and master data. Snapshots preserve recorded fuel/tank information. Shift dates are validated in the configured station timezone; future daily entries and collections are rejected at the API even if browser validation is bypassed.

## Verification evidence

| Check | Result |
| --- | --- |
| Backend typecheck, frontend typecheck, lint | Passed |
| Production backend and frontend builds | Passed |
| PostgreSQL-backed suite plus backend unit tests | 47 passed |
| Frontend report/calculation/storage regression tests | 53 passed |
| Fresh dependency install from lockfile | Passed in an isolated folder |
| npm audit, all dependencies and production subset | 0 known advisories at review time |
| Drizzle generation after applying all migrations | No schema drift |
| Production-mode cookie/header check | Secure, HttpOnly, __Host-, SameSite=Strict, Path=/, no Domain; no-store and no Express fingerprint |
| Real runtime-role permissions | Confirmed least privileges listed above |
| Backup and restore drill | Recovered 3 fixture users, 4 readings, 3 receipts and 11123.45 collected amount into a separate disposable schema |

Database tests cover unauthenticated access to every resource, role/page denial, temporary password enforcement, generic credential failures, CSRF/origin/content-type rejection, permission revocation, disabled users, idle/absolute expiry, logout, case-insensitive uniqueness, future/invalid dates, canonical mappings, backdated reading repair, server dip calculation, opening capacity, mixed-fuel collections, idempotency, immutable receipts, database check constraints, audit redaction, atomic import rollback, and preservation of imported timestamps/dip dimensions.

Browser verification used disposable users and a separate schema. Admin sign-in and page checkboxes rendered correctly; a collection-only user saw only its granted navigation and was denied a direct report URL. A mixed-fuel handover saved, updated totals and survived reload. Temporary-password login displayed only the required password-change screen. Logout returned to login. The four-nozzle report showed 260 L sales, 5 L testing, 255 L actual sales, Diesel at 90/L and Petrol at 100/L, gross 24450, collections 11000 and pending 13450 before the additional test handover.

## Deployment requirements and limits

- Create the initial administrator privately with `npm run admin:create -w backend`; no default account exists in the real database.
- Set the real HTTPS hostname, exact CORS origin, shared random AUTH_SECRET, trusted proxy topology and protected runtime credentials. Caddy was not installed here, so the real Caddy/TLS deployment was not exercised.
- Restrict PostgreSQL and the API to private/loopback access, protect owner credentials from the service OS user, rotate operator credentials when deploying, and test actual forwarded client IPs for throttling.
- Establish encrypted off-host backups, retention, restore objectives, monitoring and log rotation. The successful local restore drill is not a test of remote infrastructure or scheduled backups.
- Import/reconcile earlier browser data before entering server records, and review legacy database relationship fields if upgrading another installation. Large imports require a reviewed offline migration.
- This version serves the complete permitted history to calculate carry-forward stock correctly. Benchmark larger histories and introduce server-side aggregation/pagination before substantial growth. There was no production-scale load or denial-of-service test.
- Page grants are station-wide. There is no per-machine ownership model, MFA, public password recovery, receipt void/refund screen, or automated shift-close approval workflow. These are separate product capabilities, not implied by page-level access. Keep machine reconfiguration outside active shifts.
- GitHub validation workflow is included but has not executed on GitHub until these changes are pushed. No remote deployment or external penetration test was performed.

No unresolved critical/high issue was identified within the reviewed local implementation. This statement applies to the tested scope and does not remove the deployment prerequisites above.
