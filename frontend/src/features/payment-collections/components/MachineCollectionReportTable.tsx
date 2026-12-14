import { formatQty } from '../../daily-entry/daily-entry-utils';
import { formatRate } from '../../fuel-rates/fuel-rate-utils';
import type { MachineCollectionReport } from '../payment-collection-report';
import { formatCollectionAmount } from '../payment-collection-utils';
import { PAYMENT_METHODS } from '../types';

function amount(value: number | null) {
  return value === null ? '—' : formatCollectionAmount(value);
}

function pendingClass(value: number | null) {
  return value === null || value === 0 ? '' : value > 0 ? ' report-short' : ' report-excess';
}

export function MachineCollectionReportTable({ report }: { report: MachineCollectionReport }) {
  if (!report.rows.length)
    return (
      <div className="empty-state empty-state-compact">
        <h3>No machines to report</h3>
        <p>Add machine and nozzle mappings in Tank Master to start the collection report.</p>
      </div>
    );

  return (
    <div className="table-wrap">
      <table className="data-table machine-collection-report-table">
        <caption className="sr-only">
          Machine-wise total sales, testing, actual sales, fuel rates, gross amount, collected
          amount, and pending balance for the selected shift date
        </caption>
        <thead>
          <tr>
            <th scope="col">Machine</th>
            <th scope="col" className="numeric">
              Total sales qty (L)
            </th>
            <th scope="col" className="numeric">
              Testing qty (L)
            </th>
            <th scope="col" className="numeric">
              Actual sales qty (L)
            </th>
            <th scope="col">Fuel rate (/L)</th>
            <th scope="col" className="numeric">
              Gross amount
            </th>
            <th scope="col" className="numeric">
              Collected amount
            </th>
            {PAYMENT_METHODS.map((method) => (
              <th scope="col" className="numeric" key={method}>
                {method}
              </th>
            ))}
            <th scope="col" className="numeric">
              Pending balance
            </th>
          </tr>
        </thead>
        <tbody>
          {report.rows.map((row) => (
            <tr key={row.machine === null ? 'unmapped' : `machine-${row.machine}`}>
              <td>
                <div className="cell-stack">
                  <strong>{row.machine ?? 'Unmapped nozzles'}</strong>
                  <span className="cell-sub machine-report-nozzles">{row.nozzles.join(', ')}</span>
                  {row.missingRateFuels.length > 0 && (
                    <span className="field-error">
                      Missing rate: {row.missingRateFuels.join(', ')}
                    </span>
                  )}
                </div>
              </td>
              <td className="numeric">{formatQty(row.salesQty)}</td>
              <td className="numeric">{formatQty(row.testingQty)}</td>
              <td className="numeric">{formatQty(row.actualSales)}</td>
              <td className="machine-report-rates">
                <div className="cell-stack">
                  {row.fuelRates.length
                    ? row.fuelRates.map((rate) => (
                        <span className="machine-report-rate" key={rate.fuel}>
                          <span>{rate.fuel}</span>
                          <span className="numeric">
                            {rate.ratePerLiter === null ? '—' : formatRate(rate.ratePerLiter)}
                          </span>
                        </span>
                      ))
                    : '—'}
                </div>
              </td>
              <td className="numeric">{amount(row.grossAmount)}</td>
              <td className="numeric">{amount(row.totalCollected)}</td>
              {PAYMENT_METHODS.map((method) => (
                <td className="numeric" key={method}>
                  {amount(row.byMethod[method])}
                </td>
              ))}
              <td className={`numeric${pendingClass(row.pendingBalance)}`}>
                {amount(row.pendingBalance)}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">Total</th>
            <td className="numeric">{formatQty(report.totals.salesQty)}</td>
            <td className="numeric">{formatQty(report.totals.testingQty)}</td>
            <td className="numeric">{formatQty(report.totals.actualSales)}</td>
            <td className="report-empty">—</td>
            <td className="numeric">{amount(report.totals.grossAmount)}</td>
            <td className="numeric">{amount(report.totals.totalCollected)}</td>
            {PAYMENT_METHODS.map((method) => (
              <td className="numeric" key={method}>
                {amount(report.totals.byMethod[method])}
              </td>
            ))}
            <td className={`numeric${pendingClass(report.totals.pendingBalance)}`}>
              {amount(report.totals.pendingBalance)}
            </td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
