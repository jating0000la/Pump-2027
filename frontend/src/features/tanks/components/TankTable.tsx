import { formatNumber, fuelClassName } from '../tank-math';
import type { TankRecord } from '../types';

type TankTableProps = {
  tanks: TankRecord[];
  editingId: string | null;
  onEdit?: (tank: TankRecord) => void;
};

function formatUpdatedAt(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '—';
  }

  return date.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function TankTable({ tanks, editingId, onEdit }: TankTableProps) {
  if (tanks.length === 0) {
    return (
      <div className="empty-state">
        <span className="empty-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
            <ellipse cx="12" cy="5" rx="7" ry="3" />
            <path d="M5 5v14c0 1.7 3.1 3 7 3s7-1.3 7-3V5" />
            <path d="M5 12c0 1.7 3.1 3 7 3s7-1.3 7-3" />
          </svg>
        </span>
        <h3>No tanks configured yet</h3>
        <p>
          Add the first tank above with its dimensions, fuel type, nozzles and machines. It will
          appear here as an editable record.
        </p>
      </div>
    );
  }

  return (
    <div className="table-wrap">
      <table className="data-table">
        <thead>
          <tr>
            <th scope="col">Tank</th>
            <th scope="col">Fuel</th>
            <th scope="col" className="numeric">
              Diameter (cm)
            </th>
            <th scope="col" className="numeric">
              Length (cm)
            </th>
            <th scope="col" className="numeric">
              Radius (cm)
            </th>
            <th scope="col" className="numeric">
              Capacity (L)
            </th>
            <th scope="col">Nozzles</th>
            <th scope="col">Machines</th>
            <th scope="col" className="actions-cell">
              Action
            </th>
          </tr>
        </thead>
        <tbody>
          {tanks.map((tank) => {
            const isEditing = tank.id === editingId;

            return (
              <tr key={tank.id} className={isEditing ? 'row-editing' : undefined}>
                <td>
                  <span className="tank-cell">
                    <span className="tank-name">{tank.name}</span>
                    <span
                      className="tank-updated"
                      title={new Date(tank.updatedAt).toLocaleString()}
                    >
                      Updated {formatUpdatedAt(tank.updatedAt)}
                    </span>
                  </span>
                </td>
                <td>
                  <span className={`fuel-badge ${fuelClassName(tank.fuel)}`}>{tank.fuel}</span>
                </td>
                <td className="numeric">{formatNumber(tank.diameterCm)}</td>
                <td className="numeric">{formatNumber(tank.lengthCm)}</td>
                <td className="numeric">{formatNumber(tank.radiusCm)}</td>
                <td className="numeric">{formatNumber(tank.capacityLiters)}</td>
                <td>
                  <span className="badge-list">
                    {tank.nozzles.map((nozzle, index) => (
                      <span className="mapping-badge" key={`${tank.id}-nozzle-${index}`}>
                        {nozzle}
                      </span>
                    ))}
                  </span>
                </td>
                <td>
                  <span className="badge-list">
                    {tank.machines.map((machine, index) => (
                      <span className="mapping-badge" key={`${tank.id}-machine-${index}`}>
                        {machine}
                      </span>
                    ))}
                  </span>
                </td>
                <td className="actions-cell">
                  {isEditing ? (
                    <span className="editing-flag">Editing</span>
                  ) : (
                    <button
                      className="button button-small"
                      type="button"
                      aria-label={`Edit ${tank.name}`}
                      disabled={!onEdit}
                      onClick={() => onEdit?.(tank)}
                    >
                      Edit
                    </button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
