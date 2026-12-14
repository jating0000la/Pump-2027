import { fuelClassName } from '../../tanks/tank-math';
import {
  compareNozzleEntries,
  formatReading,
  formatShiftDate,
  formatTimestamp,
} from '../daily-entry-utils';
import type { NozzleEntry } from '../types';

type NozzleEntryTableProps = {
  entries: NozzleEntry[];
  /** Omit for a read-only report view. */
  onDelete?: (entry: NozzleEntry) => void;
};

export function NozzleEntryTable({ entries, onDelete }: NozzleEntryTableProps) {
  if (entries.length === 0) {
    return (
      <div className="empty-state empty-state-compact">
        <h3>No nozzle readings yet</h3>
        <p>Saved nozzle entries will appear here, newest first.</p>
      </div>
    );
  }

  const sortedEntries = [...entries].sort((a, b) => compareNozzleEntries(b, a));

  return (
    <div className="table-wrap">
      <table className="data-table entry-table">
        <thead>
          <tr>
            <th scope="col">Shift date</th>
            <th scope="col">Nozzle</th>
            <th scope="col">Tank</th>
            <th scope="col">Fuel</th>
            <th scope="col" className="numeric">
              Previous
            </th>
            <th scope="col" className="numeric">
              Current
            </th>
            <th scope="col" className="numeric">
              Sale qty
            </th>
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
                <span className="mapping-badge">{entry.nozzle}</span>
              </td>
              <td>{entry.tank}</td>
              <td>
                <span className={`fuel-badge ${fuelClassName(entry.fuel)}`}>{entry.fuel}</span>
              </td>
              <td className="numeric">{formatReading(entry.previousReading)}</td>
              <td className="numeric">{formatReading(entry.currentReading)}</td>
              <td className="numeric sale-qty">{formatReading(entry.saleQty)}</td>
              {onDelete && (
                <td className="actions-cell">
                  <button
                    className="button button-small button-danger"
                    type="button"
                    aria-label={`Delete ${entry.nozzle} reading for ${formatShiftDate(entry.shiftDate)}`}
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
