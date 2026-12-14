import { Link, NavLink, Outlet } from 'react-router-dom';
import { PAGE_LABELS, useAuth, type Page } from '../features/auth/AuthProvider';
import { useState } from 'react';

export function AppLayout() {
  const auth = useAuth();
  const [error, setError] = useState('');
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
            {Object.entries(PAGE_LABELS)
              .filter(([page]) => auth.can(page as Page))
              .map(([page, label]) => (
                <NavLink key={page} to={`/${page}`}>
                  {label}
                </NavLink>
              ))}
            {auth.user?.role === 'admin' && <NavLink to="/users">Users &amp; Access</NavLink>}
          </nav>

          <div className="header-meta">
            <Link className="header-link" to="/account">
              {auth.user?.username}
            </Link>
            <button
              className="button button-small"
              onClick={() => void auth.logout().catch((err) => setError(err.message))}
            >
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="site-main" id="main">
        {error && <p role="alert">{error}</p>}
        <Outlet />
      </main>

      <footer className="site-footer">
        <span>Fuel operations &amp; collections</span>
        <span>Pump 2027</span>
      </footer>
    </div>
  );
}
