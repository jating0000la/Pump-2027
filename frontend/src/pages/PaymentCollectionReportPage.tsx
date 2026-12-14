import { useData } from '../features/data/DataProvider';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PageLink as Link } from '../components/PageLink';
import {
  formatShiftDate,
  isValidShiftDate,
  todayIsoDate,
} from '../features/daily-entry/daily-entry-utils';
import { MachineCollectionReportTable } from '../features/payment-collections/components/MachineCollectionReportTable';
import { buildMachineCollectionReport } from '../features/payment-collections/payment-collection-report';
import { formatCollectionAmount } from '../features/payment-collections/payment-collection-utils';
import { usePaymentCollections } from '../features/payment-collections/use-payment-collections';

export function PaymentCollectionReportPage() {
  const [searchParams] = useSearchParams();
  const [shiftDate, setShiftDate] = useState(() => {
    const date = searchParams.get('shiftDate') ?? '';
    return isValidShiftDate(date) && date <= todayIsoDate() ? date : todayIsoDate();
  });
  const { tanks, nozzleEntries, fuelInEntries, rates } = useData();
  const source = useMemo(
    () => ({ tanks, nozzleEntries, fuelInEntries, fuelRates: rates }),
    [tanks, nozzleEntries, fuelInEntries, rates],
  );
  const { collections, error } = usePaymentCollections();
  const report = useMemo(
    () => buildMachineCollectionReport({ ...source, shiftDate, collections }),
    [source, shiftDate, collections],
  );
  const hasDate = isValidShiftDate(shiftDate);
  const missingFuels = [...new Set(report.rows.flatMap((row) => row.missingRateFuels))];
  const amount = (value: number | null) =>
    !hasDate || error || value === null ? '—' : formatCollectionAmount(value);

  return (
    <div className="page collection-report-page">
      <header className="master-header">
        <div>
          <p className="eyebrow">Payment reconciliation</p>
          <h1>Payment Collection Report</h1>
          <p className="lede">
            One row per machine, combining all its nozzles and fuel types. Compare actual sales and
            gross amount with the payments collected for the shift.
          </p>
        </div>
        <div className="master-summary">
          <div>
            <span>Gross amount</span>
            <strong>{amount(report.totals.grossAmount)}</strong>
          </div>
          <div>
            <span>Collected amount</span>
            <strong>{amount(report.totals.totalCollected)}</strong>
          </div>
          <div>
            <span>Pending balance</span>
            <strong>{amount(report.totals.pendingBalance)}</strong>
          </div>
        </div>
      </header>

      <section className="panel report-toolbar" aria-labelledby="collection-report-date-heading">
        <div className="report-toolbar-copy">
          <p className="eyebrow">Shift</p>
          <h2 id="collection-report-date-heading">Report date</h2>
          <p className="muted">
            All machine sales and collections below belong to this shift date.
          </p>
        </div>
        <label className="field" htmlFor="collection-report-shift-date">
          <span className="field-label">Shift date</span>
          <input
            id="collection-report-shift-date"
            type="date"
            max={todayIsoDate()}
            value={shiftDate}
            onChange={(event) => setShiftDate(event.target.value)}
          />
        </label>
        <div className="report-toolbar-actions">
          <Link className="button" to={`/payment-collection?shiftDate=${shiftDate}`}>
            Record collection
          </Link>
        </div>
      </section>

      {error ? (
        <p className="form-notice collection-save-error" role="alert">
          {error} The report cannot calculate collections or pending balances until history is
          available.
        </p>
      ) : !hasDate ? (
        <div className="panel empty-state empty-state-compact">
          <h2>Choose a shift date</h2>
          <p>Select a date above to view the report.</p>
        </div>
      ) : (
        <section className="panel" aria-labelledby="machine-collection-report-heading">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">Machine reconciliation</p>
              <h2 id="machine-collection-report-heading">
                Machine-wise collections{' '}
                <span className="count-badge">
                  {report.rows.filter((row) => row.machine !== null).length}
                </span>
              </h2>
              <p className="muted">
                {formatShiftDate(shiftDate)} · All nozzles combined per machine. Pending balance =
                gross amount − collected amount.
              </p>
            </div>
          </div>

          {missingFuels.length > 0 && (
            <p className="form-notice machine-report-notice" role="status">
              Missing fuel rates: {missingFuels.join(', ')}. Add a rate effective on or before this
              shift date in <Link to="/fuel-rate">Fuel Rate</Link> to calculate the affected gross
              amounts and pending balances.
            </p>
          )}
          {report.rows.some((row) => row.machine === null) && (
            <p className="form-notice machine-report-notice" role="status">
              Some nozzles have no unique machine mapping. Their sales appear under Unmapped
              nozzles. Check the mappings in <Link to="/tank-master">Tank Master</Link>.
            </p>
          )}

          <p className="machine-report-scroll-hint">
            Scroll horizontally to see all quantities and payment methods.
          </p>
          <MachineCollectionReportTable report={report} />
          <p className="storage-note">
            Total sales qty = all nozzle sales for the machine. Actual sales qty = total sales qty −
            testing qty. Fuel rate shows each fuel's rate per litre effective on the selected shift
            date. Gross amount = sum of each fuel's actual sales litres × its applicable rate.
            Collected amount = Cash + UPI + Fleet + Bank Transfer + Other for the machine. Each
            handover is counted once, including payments covering multiple nozzles. Pending balance
            = gross amount − collected amount; negative values show excess collections. Sales retain
            the machine mapping recorded at entry time. Data is read from the shared database.
          </p>
        </section>
      )}
    </div>
  );
}
