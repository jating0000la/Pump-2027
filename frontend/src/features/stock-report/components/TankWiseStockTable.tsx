import {
  formatDipCm,
  formatQty,
  formatShiftDate,
} from '../../daily-entry/daily-entry-utils';
import { formatRate } from '../../fuel-rates/fuel-rate-utils';
import { formatNumber, fuelClassName } from '../../tanks/tank-math';
import type { StockReport, StockReportRow } from '../stock-report';

type TankWiseStockTableProps = {
  report: StockReport;
};

function dash(value: number | null): string {
  return value === null ? '—' : formatQty(value);
}

function differenceClass(value: number | null): string {
  if (value === null || value === 0) {
    return '';
  }

  return value > 0 ? ' report-short' : ' report-excess';
}

function DipCell({ row }: { row: StockReportRow }) {
  if (row.lastDipCm === null) {
    return <span className="report-empty">—</span>;
  }

  return <span>{formatDipCm(row.lastDipCm)}</span>;
}

export function TankWiseStockTable({ report }: TankWiseStockTableProps) {
  if (report.rows.length === 0) {
    return (
      <div className="empty-state empty-state-compact">
        <h3>No tanks to report</h3>
        <p>Add a tank in Tank Master to build the tank-wise stock report.</p>
      </div>
    );
  }

  return (
    <div className="table-wrap">
      <table className="data-table stock-report-table">
        <thead>
          <tr>
            <th scope="col">Shift date</th>
            <th scope="col">Tank</th>
            <th scope="col" className="numeric">
              Opening stock (L)
            </th>
            <th scope="col" className="numeric">
              Received qty (L)
            </th>
            <th scope="col" className="numeric">
              Testing (L)
            </th>
            <th scope="col" className="numeric">
              Sales (L)
            </th>
            <th scope="col" className="numeric">
              Actual sales (L)
            </th>
            <th scope="col" className="numeric">
              Closing stock (L)
            </th>
            <th scope="col" className="numeric">
              Last DIP (cm)
            </th>
            <th scope="col" className="numeric">
              Dip litres (L)
            </th>
            <th scope="col" className="numeric">
              Difference (L)
            </th>
            <th scope="col" className="numeric">
              Rate (/L)
            </th>
            <th scope="col" className="numeric">
              Gross amount
            </th>
          </tr>
        </thead>
        <tbody>
          {report.rows.map((row) => (
            <tr key={row.tank}>
              <td className="date-cell">{formatShiftDate(row.shiftDate)}</td>
              <td>
                <div className="tank-cell">
                  <span className="tank-name">{row.tank}</span>
                  <span className={`fuel-badge ${fuelClassName(row.fuel)}`}>
                    {row.fuel}
                  </span>
                </div>
              </td>
              <td className="numeric">{formatQty(row.openingStock)}</td>
              <td className="numeric">{formatQty(row.receivedQty)}</td>
              <td className="numeric">{formatQty(row.testingQty)}</td>
              <td className="numeric">{formatQty(row.salesQty)}</td>
              <td className="numeric">{formatQty(row.actualSales)}</td>
              <td className="numeric">{formatQty(row.closingStock)}</td>
              <td className="numeric">
                <DipCell row={row} />
              </td>
              <td className="numeric">{dash(row.dipLiters)}</td>
              <td className={`numeric${differenceClass(row.difference)}`}>
                {dash(row.difference)}
              </td>
              <td className="numeric">
                {row.ratePerLiter === null ? (
                  <span className="report-empty">—</span>
                ) : (
                  formatRate(row.ratePerLiter)
                )}
              </td>
              <td className="numeric">
                {row.grossAmount === null ? (
                  <span className="report-empty">—</span>
                ) : (
                  formatNumber(row.grossAmount, 2)
                )}
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={2}>
              Total · {report.totals.tankCount}{' '}
              {report.totals.tankCount === 1 ? 'tank' : 'tanks'}
            </td>
            <td className="numeric">{formatQty(report.totals.openingStock)}</td>
            <td className="numeric">{formatQty(report.totals.receivedQty)}</td>
            <td className="numeric">{formatQty(report.totals.testingQty)}</td>
            <td className="numeric">{formatQty(report.totals.salesQty)}</td>
            <td className="numeric">{formatQty(report.totals.actualSales)}</td>
            <td className="numeric">{formatQty(report.totals.closingStock)}</td>
            <td className="numeric">
              <span className="report-empty">—</span>
            </td>
            <td className="numeric">{formatQty(report.totals.dipLiters)}</td>
            <td className="numeric">{formatQty(report.totals.difference)}</td>
            <td className="numeric">
              <span className="report-empty">—</span>
            </td>
            <td className="numeric">{formatNumber(report.totals.grossAmount, 2)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
