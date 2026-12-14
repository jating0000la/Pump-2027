import { Link, NavLink, Outlet } from 'react-router-dom';

export function AppLayout() {
  return (
    <div className="app-shell">
      <a className="skip-link" href="#main">
        Skip to content
      </a>

      <header className="site-header">
        <div className="site-header-inner">
          <Link className="brand" to="/" aria-label="Pump 2027 home">
            <span className="brand-mark" aria-hidden="true">
              P
            </span>
            <span className="brand-name">
              Pump <strong>2027</strong>
            </span>
          </Link>

          <nav className="site-nav" aria-label="Primary">
            <NavLink to="/" end>
              Overview
            </NavLink>
            <NavLink to="/tank-master">Tank Master</NavLink>
            <NavLink to="/daily-entry">Daily Entry</NavLink>
            <NavLink to="/payment-collection">Payment Collection</NavLink>
            <NavLink to="/stock-report">Stock Report</NavLink>
            <NavLink to="/fuel-rate">Fuel Rate</NavLink>
          </nav>

          <div className="header-meta">
            <span className="badge">foundation v0.1.0</span>
            <a className="header-link" href="/api/health" target="_blank" rel="noreferrer">
              API health
            </a>
          </div>
        </div>
      </header>

      <main className="site-main" id="main">
        <Outlet />
      </main>

      <footer className="site-footer">
        <span>React · Express · PostgreSQL · Drizzle · PM2 · Caddy</span>
        <span>Pump 2027</span>
      </footer>
    </div>
  );
}
