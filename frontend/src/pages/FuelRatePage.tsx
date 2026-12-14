import { useMemo, useState } from 'react';
import { CurrentRateCards } from '../features/fuel-rates/components/CurrentRateCards';
import { FuelRateForm } from '../features/fuel-rates/components/FuelRateForm';
import { FuelRateTable } from '../features/fuel-rates/components/FuelRateTable';
import {
  getDisplayFuelNames,
  getLatestRates,
  loadTankFuelNames,
} from '../features/fuel-rates/fuel-rate-utils';
import { useFuelRates } from '../features/fuel-rates/use-fuel-rates';

export function FuelRatePage() {
  const { rates, saveRate } = useFuelRates();
  const [tankFuelNames] = useState(loadTankFuelNames);

  const displayFuelNames = useMemo(
    () => getDisplayFuelNames(tankFuelNames, rates),
    [tankFuelNames, rates],
  );
  const latestRates = useMemo(() => getLatestRates(rates), [rates]);

  return (
    <div className="page fuel-rate-page">
      <header className="master-header">
        <div>
          <p className="eyebrow">Daily operations</p>
          <h1>Fuel Rate</h1>
          <p className="lede">
            Keep the latest rate for every fuel in one place. Current rates show at the top, and
            each shift entry is preserved in the rate history below.
          </p>
        </div>
      </header>

      <section aria-labelledby="current-rates-heading">
        <div className="section-heading">
          <div>
            <p className="eyebrow">Current prices</p>
            <h2 id="current-rates-heading">Latest fuel rates</h2>
          </div>
          <p>One card per fuel, using the most recent shift entry.</p>
        </div>

        <CurrentRateCards fuelNames={displayFuelNames} latestRates={latestRates} />
      </section>

      <FuelRateForm fuelNames={tankFuelNames} rates={rates} onSave={saveRate} />

      <section className="panel" aria-labelledby="rate-history-heading">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">Audit trail</p>
            <h2 id="rate-history-heading">
              Rate history <span className="count-badge">{rates.length}</span>
            </h2>
            <p className="muted">Every saved shift rate, newest first.</p>
          </div>
        </div>

        <FuelRateTable rates={rates} />

        <p className="storage-note">
          Rates are saved automatically in this browser. The data layer can be moved to the API
          without changing this screen.
        </p>
      </section>
    </div>
  );
}
