import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { FuelInTable } from '../features/daily-entry/components/FuelInTable';
import { NozzleEntryTable } from '../features/daily-entry/components/NozzleEntryTable';
import {
  formatQty,
  formatShiftDate,
  todayIsoDate,
} from '../features/daily-entry/daily-entry-utils';
import { useDailyEntry } from '../features/daily-entry/use-daily-entry';
import { useFuelRates } from '../features/fuel-rates/use-fuel-rates';
import { TankWiseStockTable } from '../features/stock-report/components/TankWiseStockTable';
import { buildStockReport } from '../features/stock-report/stock-report';
import { formatNumber } from '../features/tanks/tank-math';
import { loadTanks } from '../features/tanks/tank-storage';

export function StockReportPage() {
  const { nozzleEntries, fuelInEntries, dipTests, openingStocks } = useDailyEntry();
  const { rates } = useFuelRates();
  const [tanks] = useState(loadTanks);
  const [shiftDate, setShiftDate] = useState(todayIsoDate);

  const report = useMemo(
    () =>
      buildStockReport({
        shiftDate,
        tanks,
        nozzleEntries,
        fuelInEntries,
        dipTests,
        openingStocks,
        fuelRates: rates,
      }),
    [shiftDate, tanks, nozzleEntries, fuelInEntries, dipTests, openingStocks, rates],
  );

  const dayNozzleEntries = useMemo(
    () => nozzleEntries.filter((entry) => entry.shiftDate === shiftDate),
    [nozzleEntries, shiftDate],
  );
  const dayFuelInEntries = useMemo(
    () => fuelInEntries.filter((entry) => entry.shiftDate === shiftDate),
    [fuelInEntries, shiftDate],
  );

  const hasDate = shiftDate.trim() !== '';

  return (
    <div className="page stock-report-page">
      <header className="master-header">
        <div>
          <p className="eyebrow">Daily operations</p>
          <h1>Stock Report</h1>
          <p className="lede">
            Tank-wise reconciliation of opening stock, receipts, testing, nozzle sales, and the
            latest dip. Compare book closing stock with measured litres to see the difference.
          </p>
        </div>

        <div className="master-summary">
          <div>
            <span>Opening</span>
            <strong>
              {formatQty(report.totals.openingStock)} <small>L</small>
            </strong>
          </div>
          <div>
            <span>Received</span>
            <strong>
              {formatQty(report.totals.receivedQty)} <small>L</small>
            </strong>
          </div>
          <div>
            <span>Testing</span>
            <strong>
              {formatQty(report.totals.testingQty)} <small>L</small>
            </strong>
          </div>
          <div>
            <span>Sales</span>
            <strong>
              {formatQty(report.totals.salesQty)} <small>L</small>
            </strong>
          </div>
          <div>
            <span>Actual sales</span>
            <strong>
              {formatQty(report.totals.actualSales)} <small>L</small>
            </strong>
          </div>
          <div>
            <span>Gross amount</span>
            <strong>{formatNumber(report.totals.grossAmount, 2)}</strong>
          </div>
        </div>
      </header>

      <section className="panel report-toolbar" aria-labelledby="stock-report-date-heading">
        <div className="report-toolbar-copy">
          <p className="eyebrow">Shift</p>
          <h2 id="stock-report-date-heading">Report date</h2>
          <p className="muted">
            Every tank in Tank Master is listed. Tanks with no movement on the date retain
            their carried stock balance.
          </p>
        </div>

        <label className="field" htmlFor="stock-report-date">
          <span className="field-label">Shift date</span>
          <input
            id="stock-report-date"
            type="date"
            value={shiftDate}
            onChange={(event) => setShiftDate(event.target.value)}
          />
          <span className="field-hint">Pick the shift to reconcile.</span>
        </label>

        <div className="report-toolbar-actions">
          <Link className="button" to="/daily-entry">
            Open Daily Entry
          </Link>
        </div>
      </section>

      <section className="panel" aria-labelledby="stock-report-heading">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">Reconciliation</p>
            <h2 id="stock-report-heading">
              Tank-wise stock{' '}
              <span className="count-badge">{report.totals.tankCount}</span>
            </h2>
            <p className="muted">
              Closing stock = (opening + received + testing) − sales. Actual sales =
              sales − testing.
            </p>
          </div>
          {hasDate && (
            <span className="badge badge-accent">{formatShiftDate(shiftDate)}</span>
          )}
        </div>

        <p className="table-scroll-hint">Scroll horizontally to see every report column.</p>

        {hasDate ? (
          <TankWiseStockTable report={report} />
        ) : (
          <div className="empty-state empty-state-compact">
            <h3>Choose a shift date</h3>
            <p>Pick a date above to build the tank-wise stock report.</p>
          </div>
        )}

        <p className="storage-note">
          Opening stock is calculated from the previous day's closing stock. Each tank's
          earliest opening stock entry sets its starting balance.{' '}
          Actual sales = sales − testing. Difference = closing stock −
          dip litres, so a positive value means book stock is higher than the measured dip. Gross
          amount = actual sales × the latest fuel rate effective on the shift date, in the pump's
          currency. Missing dips or rates show as —. {report.totals.dipCount} of{' '}
          {report.totals.tankCount}{' '}
          {report.totals.tankCount === 1 ? 'tank has' : 'tanks have'} a dip on this date.
        </p>
      </section>

      <section className="panel" aria-labelledby="report-nozzle-heading">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">Readings</p>
            <h2 id="report-nozzle-heading">
              Nozzle readings{' '}
              <span className="count-badge">{dayNozzleEntries.length}</span>
            </h2>
            <p className="muted">
              Nozzle readings for {hasDate ? formatShiftDate(shiftDate) : 'the selected date'}.
            </p>
          </div>
        </div>

        <NozzleEntryTable entries={dayNozzleEntries} />

        <p className="storage-note">
          Read-only view of the Daily Entry nozzle log for this shift date.
        </p>
      </section>

      <section className="panel" aria-labelledby="report-fuel-in-heading">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">Stock log</p>
            <h2 id="report-fuel-in-heading">
              Fuel in entries{' '}
              <span className="count-badge">{dayFuelInEntries.length}</span>
            </h2>
            <p className="muted">
              Purchases and testing draws for{' '}
              {hasDate ? formatShiftDate(shiftDate) : 'the selected date'}.
            </p>
          </div>
        </div>

        <FuelInTable entries={dayFuelInEntries} />

        <p className="storage-note">
          Read-only view of the Daily Entry fuel-in log for this shift date.
        </p>
      </section>
    </div>
  );
}
