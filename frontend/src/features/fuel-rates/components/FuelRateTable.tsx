import { fuelClassName } from '../../tanks/tank-math';
import {
  compareRateRecency,
  formatCreatedAt,
  formatRate,
  formatShiftDate,
} from '../fuel-rate-utils';
import type { FuelRateRecord } from '../types';

type FuelRateTableProps = {
  rates: FuelRateRecord[];
};

export function FuelRateTable({ rates }: FuelRateTableProps) {
  if (rates.length === 0) {
    return (
      <div className="empty-state empty-state-compact">
        <h3>No rates recorded yet</h3>
        <p>Saved shift rates will appear here, newest first.</p>
      </div>
    );
  }

  const sortedRates = [...rates].sort((a, b) => compareRateRecency(b, a));

  return (
    <div className="table-wrap">
      <table className="data-table rate-table">
        <thead>
          <tr>
            <th scope="col">Shift date</th>
            <th scope="col">Fuel name</th>
            <th scope="col" className="numeric">
              Rate / litre
            </th>
            <th scope="col">Created at</th>
          </tr>
        </thead>
        <tbody>
          {sortedRates.map((rate) => (
            <tr key={rate.id}>
              <td>{formatShiftDate(rate.shiftDate)}</td>
              <td>
                <span className={`fuel-badge ${fuelClassName(rate.fuelName)}`}>
                  {rate.fuelName}
                </span>
              </td>
              <td className="numeric">{formatRate(rate.ratePerLiter)}</td>
              <td className="date-cell">{formatCreatedAt(rate.createdAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
