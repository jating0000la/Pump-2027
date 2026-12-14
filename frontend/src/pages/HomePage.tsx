import { Link } from 'react-router-dom';
import { useHealth } from '../features/health/use-health';
import { getApiBaseUrl } from '../lib/api';

type ApiStatus = 'checking' | 'online' | 'offline' | 'degraded';

const statusLabels: Record<ApiStatus, string> = {
  checking: 'Checking the API…',
  online: 'API is online',
  offline: 'API is offline',
  degraded: 'API is degraded',
};

const stack = [
  {
    index: '01',
    label: 'Frontend',
    detail: 'React 19, TypeScript, React Router, TanStack Query and a typed fetch client.',
  },
  {
    index: '02',
    label: 'Backend',
    detail: 'Express 5 with Zod validation, Pino request logs, request IDs and centralized errors.',
  },
  {
    index: '03',
    label: 'Data',
    detail: 'PostgreSQL with Drizzle ORM, generated SQL migrations and a pooled node-postgres client.',
  },
  {
    index: '04',
    label: 'Delivery',
    detail: 'PM2 process supervision, Caddy automatic TLS, compression, security headers and SPA hosting.',
  },
] as const;

const commands = `npm install
npm run db:migrate
npm run dev

# production
npm run build
pm2 start deploy/ecosystem.config.cjs
caddy run --config deploy/Caddyfile`;

function formatUptime(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m ${seconds}s`;
  return `${seconds}s`;
}

export function HomePage() {
  const health = useHealth();

  const status: ApiStatus = health.isPending
    ? 'checking'
    : health.isError
      ? 'offline'
      : health.data?.status === 'ok'
        ? 'online'
        : 'degraded';

  const checkedAt = health.dataUpdatedAt
    ? new Date(health.dataUpdatedAt).toLocaleTimeString()
    : null;

  const statusDescription = health.isError
    ? (health.error?.message ?? 'The API could not be reached.')
    : checkedAt
      ? `Last checked at ${checkedAt}. Polling every 15 seconds.`
      : 'Waiting for the first response…';

  return (
    <div className="page">
      <section className="hero">
        <p className="eyebrow">Production foundation</p>
        <h1>Pump 2027 starts here.</h1>
        <p className="lede">
          React on the front, Express on the back, PostgreSQL underneath, with PM2 and Caddy in
          front of it all. The wiring is done — the next commit is the first real feature.
        </p>
        <div className="hero-actions">
          <Link className="button button-primary" to="/tank-master">
            Open Tank Master
          </Link>
          <a className="button" href="#commands">
            Build &amp; deploy
          </a>
        </div>
      </section>

      <section className="panel status-panel" aria-live="polite">
        <div className="status-summary">
          <span className={`status-dot status-${status}`} aria-hidden="true" />
          <div>
            <p className="eyebrow">Live API check</p>
            <h2>{statusLabels[status]}</h2>
            <p className="muted">{statusDescription}</p>
          </div>
        </div>

        <dl className="status-details">
          <div>
            <dt>Service</dt>
            <dd>{health.data?.service ?? '—'}</dd>
          </div>
          <div>
            <dt>Version</dt>
            <dd>{health.data?.version ?? '—'}</dd>
          </div>
          <div>
            <dt>Uptime</dt>
            <dd>{health.data ? formatUptime(health.data.uptime) : '—'}</dd>
          </div>
          <div>
            <dt>API base</dt>
            <dd>
              <code>{getApiBaseUrl()}</code>
            </dd>
          </div>
        </dl>
      </section>

      <section>
        <div className="section-heading">
          <h2>What is in the box</h2>
          <p>Small, typed, boring on purpose.</p>
        </div>
        <div className="stack-grid">
          {stack.map((item) => (
            <article className="card" key={item.index}>
              <span className="card-index">{item.index}</span>
              <h3>{item.label}</h3>
              <p>{item.detail}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="commands" id="commands">
        <div>
          <div className="section-heading">
            <h2>Run it</h2>
            <p>From the repository root</p>
          </div>
          <pre className="code-block">
            <code>{commands}</code>
          </pre>
        </div>

        <div className="panel">
          <h3>Already wired</h3>
          <ul className="check-list">
            <li>Typed API client with normalized errors and 204 handling</li>
            <li>Zod validation, central error handler, JSON 404s</li>
            <li>Drizzle schema, migrations and a pooled database client</li>
            <li>Request IDs, structured Pino logs and graceful shutdown</li>
            <li>Readiness probe, SPA fallback, asset caching and TLS</li>
          </ul>
          <p className="note">
            The <code>tasks</code> module is a complete example slice. Copy it for the first real
            domain module, then point <code>DATABASE_URL</code> at your database and generate a
            migration.
          </p>
        </div>
      </section>
    </div>
  );
}
