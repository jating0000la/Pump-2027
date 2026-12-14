import { Route, Routes } from 'react-router-dom';
import { AppLayout } from './components/AppLayout';
import { DailyEntryPage } from './pages/DailyEntryPage';
import { FuelRatePage } from './pages/FuelRatePage';
import { HomePage } from './pages/HomePage';
import { NotFoundPage } from './pages/NotFoundPage';
import { PaymentCollectionPage } from './pages/PaymentCollectionPage';
import { StockReportPage } from './pages/StockReportPage';
import { TankMasterPage } from './pages/TankMasterPage';

export default function App() {
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route index element={<HomePage />} />
        <Route path="tank-master" element={<TankMasterPage />} />
        <Route path="daily-entry" element={<DailyEntryPage />} />
        <Route path="payment-collection" element={<PaymentCollectionPage />} />
        <Route path="stock-report" element={<StockReportPage />} />
        <Route path="fuel-rate" element={<FuelRatePage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
