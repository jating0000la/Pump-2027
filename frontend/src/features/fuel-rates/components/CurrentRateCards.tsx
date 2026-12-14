import { PageLink as Link } from '../../../components/PageLink';
import { fuelClassName } from '../../tanks/tank-math';
import { formatCreatedAt, formatRate, formatShiftDate } from '../fuel-rate-utils';
import type { FuelRateRecord } from '../types';

type CurrentRateCardsProps = {
  fuelNames: string[];
  latestRates: Map<string, FuelRateRecord>;
};

export function CurrentRateCards({ fuelNames, latestRates }: CurrentRateCardsProps) {
  if (fuelNames.length === 0) {
    return (
      <div className="empty-state">
        <span className="empty-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
            <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
          </svg>
        </span>
        <h3>No fuels configured yet</h3>
        <p>
          Fuel names come from Tank Master. Add a tank with a fuel type there, then return here to
          record its rate.
        </p>
        <Link className="button button-primary" to="/tank-master">
          Open Tank Master
        </Link>
      </div>
    );
  }

  return (
    <div className="rate-card-grid">
      {fuelNames.map((fuelName) => {
        const latest = latestRates.get(fuelName.toLowerCase()) ?? null;

        return (
          <article
            className={`rate-card${latest ? '' : ' rate-card-empty'}`}
            key={fuelName.toLowerCase()}
          >
            <div className="rate-card-top">
              <span className={`fuel-badge ${fuelClassName(fuelName)}`}>{fuelName}</span>
              {latest && (
                <span className="rate-shift">Shift {formatShiftDate(latest.shiftDate)}</span>
              )}
            </div>

            {latest ? (
              <>
                <div className="rate-value">
                  <strong>{formatRate(latest.ratePerLiter)}</strong>
                  <span>per litre</span>
                </div>
                <p className="rate-meta">Recorded {formatCreatedAt(latest.createdAt)}</p>
              </>
            ) : (
              <>
                <div className="rate-value rate-value-empty">No rate set</div>
                <p className="rate-meta">Set the first rate in the form below.</p>
              </>
            )}
          </article>
        );
      })}
    </div>
  );
}
