import { Navigate, Route, Routes } from 'react-router-dom';
import { AppLayout } from './components/AppLayout';
import { DailyEntryPage } from './pages/DailyEntryPage';
import { FuelRatePage } from './pages/FuelRatePage';
import { NotFoundPage } from './pages/NotFoundPage';
import { PaymentCollectionPage } from './pages/PaymentCollectionPage';
import { PaymentCollectionReportPage } from './pages/PaymentCollectionReportPage';
import { StockReportPage } from './pages/StockReportPage';
import { TankMasterPage } from './pages/TankMasterPage';
import { PAGE_LABELS, useAuth, type Page } from './features/auth/AuthProvider';
import { DataProvider } from './features/data/DataProvider';
import { LoginPage } from './pages/LoginPage';
import { AccountPage } from './pages/AccountPage';
import { UsersPage } from './pages/UsersPage';
import type { ReactNode } from 'react';

function Access({ page, children }: { page: Page; children: ReactNode }) {
  const { can } = useAuth();
  return can(page) ? (
    children
  ) : (
    <section className="panel">
      <h1>Access not allowed</h1>
      <p>Ask your administrator to allow access to this page.</p>
    </section>
  );
}

export default function App() {
  const auth = useAuth();
  if (auth.loading)
    return (
      <main className="auth-shell">
        <p role="status">Checking your session…</p>
      </main>
    );
  if (!auth.user) return <LoginPage />;
  if (auth.user.mustChangePassword)
    return (
      <main className="auth-shell">
        <AccountPage />
        <button className="button" onClick={() => void auth.logout().catch(() => auth.reload())}>
          Sign out
        </button>
      </main>
    );
  const firstPage = Object.keys(PAGE_LABELS).find((page) => auth.can(page as Page));
  return (
    <DataProvider>
      <Routes>
        <Route element={<AppLayout />}>
          <Route
            index
            element={<Navigate to={firstPage ? `/${firstPage}` : '/account'} replace />}
          />
          <Route
            path="tank-master"
            element={
              <Access page="tank-master">
                <TankMasterPage />
              </Access>
            }
          />
          <Route
            path="daily-entry"
            element={
              <Access page="daily-entry">
                <DailyEntryPage />
              </Access>
            }
          />
          <Route
            path="payment-collection"
            element={
              <Access page="payment-collection">
                <PaymentCollectionPage />
              </Access>
            }
          />
          <Route
            path="payment-collection-report"
            element={
              <Access page="payment-collection-report">
                <PaymentCollectionReportPage />
              </Access>
            }
          />
          <Route
            path="stock-report"
            element={
              <Access page="stock-report">
                <StockReportPage />
              </Access>
            }
          />
          <Route
            path="fuel-rate"
            element={
              <Access page="fuel-rate">
                <FuelRatePage />
              </Access>
            }
          />
          <Route path="account" element={<AccountPage />} />
          <Route
            path="users"
            element={auth.user.role === 'admin' ? <UsersPage /> : <Navigate to="/" replace />}
          />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </DataProvider>
  );
}
