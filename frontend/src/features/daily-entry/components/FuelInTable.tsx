import { fuelClassName } from '../../tanks/tank-math';
import {
  compareFuelInEntries,
  formatQty,
  formatShiftDate,
  formatTimestamp,
} from '../daily-entry-utils';
import type { FuelInEntry } from '../types';

type FuelInTableProps = {
  entries: FuelInEntry[];
  /** Omit for a read-only report view. */
  onDelete?: (entry: FuelInEntry) => void;
};

export function FuelInTable({ entries, onDelete }: FuelInTableProps) {
  if (entries.length === 0) {
    return (
      <div className="empty-state empty-state-compact">
        <h3>No fuel in entries yet</h3>
        <p>Purchases and testing draws will appear here, newest first.</p>
      </div>
    );
  }

  const sortedEntries = [...entries].sort((a, b) => compareFuelInEntries(b, a));

  return (
    <div className="table-wrap">
      <table className="data-table entry-table">
        <thead>
          <tr>
            <th scope="col">Shift date</th>
            <th scope="col">Purpose</th>
            <th scope="col">Tank</th>
            <th scope="col">Fuel</th>
            <th scope="col" className="numeric">
              Qty (L)
            </th>
            <th scope="col">Invoice no</th>
            <th scope="col">Nozzle</th>
            {onDelete && (
              <th scope="col" className="actions-cell">
                Action
              </th>
            )}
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
              <td>
                <span
                  className={`purpose-badge ${
                    entry.purpose === 'Purchase' ? 'purpose-purchase' : 'purpose-testing'
                  }`}
                >
                  {entry.purpose}
                </span>
              </td>
              <td>{entry.tank}</td>
              <td>
                <span className={`fuel-badge ${fuelClassName(entry.fuel)}`}>{entry.fuel}</span>
              </td>
              <td className="numeric sale-qty">{formatQty(entry.qty)}</td>
              <td>{entry.invoiceNo || '—'}</td>
              <td>{entry.nozzle ? <span className="mapping-badge">{entry.nozzle}</span> : '—'}</td>
              {onDelete && (
                <td className="actions-cell">
                  <button
                    className="button button-small button-danger"
                    type="button"
                    aria-label={`Delete ${entry.purpose} entry for ${formatShiftDate(entry.shiftDate)}`}
                    onClick={() => onDelete(entry)}
                  >
                    Delete
                  </button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
