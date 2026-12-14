import { calculateFillPercent, fuelClassName } from '../../tanks/tank-math';
import {
  compareDipTestEntries,
  formatDipCm,
  formatPercent,
  formatReading,
  formatShiftDate,
  formatTimestamp,
} from '../daily-entry-utils';
import type { DipTestEntry } from '../types';

type DipTestTableProps = {
  entries: DipTestEntry[];
  onDelete: (entry: DipTestEntry) => void;
};

export function DipTestTable({ entries, onDelete }: DipTestTableProps) {
  if (entries.length === 0) {
    return (
      <div className="empty-state empty-state-compact">
        <h3>No dip tests yet</h3>
        <p>Saved tank dips and their converted litres will appear here, newest first.</p>
      </div>
    );
  }

  const sortedEntries = [...entries].sort((a, b) => compareDipTestEntries(b, a));

  return (
    <div className="table-wrap">
      <table className="data-table entry-table dip-table">
        <thead>
          <tr>
            <th scope="col">Shift date</th>
            <th scope="col">Tank</th>
            <th scope="col">Fuel</th>
            <th scope="col" className="numeric">
              Dip (cm)
            </th>
            <th scope="col" className="numeric">
              Fuel (L)
            </th>
            <th scope="col">Fill level</th>
            <th scope="col" className="actions-cell">
              Action
            </th>
          </tr>
        </thead>
        <tbody>
          {sortedEntries.map((entry) => {
            const fillPercent = calculateFillPercent(entry.dipLiters, entry.capacityLiters);

            return (
              <tr key={entry.id}>
                <td>
                  <div className="cell-stack">
                    <span>{formatShiftDate(entry.shiftDate)}</span>
                    <span className="cell-sub">Recorded {formatTimestamp(entry.createdAt)}</span>
                  </div>
                </td>
                <td>
                  <div className="cell-stack">
                    <span>{entry.tank}</span>
                    <span className="cell-sub">
                      Ø {formatDipCm(entry.diameterCm)} × {formatDipCm(entry.lengthCm)} cm
                    </span>
                  </div>
                </td>
                <td>
                  <span className={`fuel-badge ${fuelClassName(entry.fuel)}`}>{entry.fuel}</span>
                </td>
                <td className="numeric">{formatDipCm(entry.dipCm)}</td>
                <td className="numeric sale-qty">{formatReading(entry.dipLiters)}</td>
                <td>
                  <div className="fill-cell">
                    <span className="fill-meter" aria-hidden="true">
                      <span
                        className="fill-meter-fill"
                        style={{ width: `${fillPercent}%` }}
                      />
                    </span>
                    <span className="fill-value">{formatPercent(fillPercent)}</span>
                  </div>
                </td>
                <td className="actions-cell">
                  <button
                    className="button button-small button-danger"
                    type="button"
                    aria-label={`Delete ${entry.tank} dip test for ${formatShiftDate(
                      entry.shiftDate,
                    )}`}
                    onClick={() => onDelete(entry)}
                  >
                    Delete
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
