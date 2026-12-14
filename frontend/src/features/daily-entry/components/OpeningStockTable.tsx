import { fuelClassName } from '../../tanks/tank-math';
import {
  compareOpeningStockEntries,
  formatQty,
  formatShiftDate,
  formatTimestamp,
} from '../daily-entry-utils';
import type { OpeningStockEntry } from '../types';

type OpeningStockTableProps = {
  entries: OpeningStockEntry[];
  onDelete: (entry: OpeningStockEntry) => void;
};

export function OpeningStockTable({ entries, onDelete }: OpeningStockTableProps) {
  if (entries.length === 0) {
    return (
      <div className="empty-state empty-state-compact">
        <h3>No opening stock entries yet</h3>
        <p>Saved opening stock will appear here, newest first.</p>
      </div>
    );
  }

  const sortedEntries = [...entries].sort((a, b) =>
    compareOpeningStockEntries(b, a),
  );

  return (
    <div className="table-wrap">
      <table className="data-table entry-table opening-stock-table">
        <thead>
          <tr>
            <th scope="col">Shift date</th>
            <th scope="col">Tank</th>
            <th scope="col">Fuel</th>
            <th scope="col" className="numeric">
              Opening stock (L)
            </th>
            <th scope="col" className="actions-cell">
              Action
            </th>
          </tr>
        </thead>
        <tbody>
          {sortedEntries.map((entry) => (
            <tr key={entry.id}>
              <td>
                <div className="cell-stack">
                  <span>{formatShiftDate(entry.shiftDate)}</span>
                  <span className="cell-sub">Recorded {formatTimestamp(entry.createdAt)}</span>
                </div>
              </td>
              <td>{entry.tank}</td>
              <td>
                <span className={`fuel-badge ${fuelClassName(entry.fuel)}`}>
                  {entry.fuel}
                </span>
              </td>
              <td className="numeric sale-qty">{formatQty(entry.qty)}</td>
              <td className="actions-cell">
                <button
                  className="button button-small button-danger"
                  type="button"
                  aria-label={`Delete ${entry.tank} opening stock for ${formatShiftDate(
                    entry.shiftDate,
                  )}`}
                  onClick={() => onDelete(entry)}
                >
                  Delete
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
