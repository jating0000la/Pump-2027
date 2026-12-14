import { useData } from '../features/data/DataProvider';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PageLink as Link } from '../components/PageLink';
import {
  formatShiftDate,
  isValidShiftDate,
  todayIsoDate,
} from '../features/daily-entry/daily-entry-utils';
import { PaymentCollectionForm } from '../features/payment-collections/components/PaymentCollectionForm';
import { PaymentCollectionTable } from '../features/payment-collections/components/PaymentCollectionTable';
import {
  buildCollectionMachines,
  collectionTotals,
  formatCollectionAmount,
} from '../features/payment-collections/payment-collection-utils';
import { PAYMENT_METHODS } from '../features/payment-collections/types';
import { usePaymentCollections } from '../features/payment-collections/use-payment-collections';

export function PaymentCollectionPage() {
  const [searchParams] = useSearchParams();
  const { collections, error, addCollection } = usePaymentCollections();
  const { tanks } = useData();
  const machines = useMemo(() => buildCollectionMachines(tanks), [tanks]);
  const [shiftDate, setShiftDate] = useState(() => {
    const date = searchParams.get('shiftDate') ?? '';
    return isValidShiftDate(date) && date <= todayIsoDate() ? date : todayIsoDate();
  });
  const dayCollections = useMemo(
    () => collections.filter((collection) => collection.shiftDate === shiftDate),
    [collections, shiftDate],
  );
  const totals = useMemo(() => collectionTotals(dayCollections), [dayCollections]);

  return (
    <div className="page payment-collection-page">
      <header className="master-header">
        <div>
          <p className="eyebrow">Daily operations</p>
          <h1>Payment Collection</h1>
          <p className="lede">
            Collect payments from your salespeople throughout the day. Record each handover against
            a machine and the nozzles they handle.
          </p>
        </div>
        <div className="master-summary">
          <div>
            <span>Total collected</span>
            <strong>{formatCollectionAmount(totals.amount)}</strong>
          </div>
          <div>
            <span>Collections</span>
            <strong>{dayCollections.length}</strong>
          </div>
        </div>
      </header>

      <section className="panel report-toolbar" aria-labelledby="collection-date-heading">
        <div className="report-toolbar-copy">
          <p className="eyebrow">Shift</p>
          <h2 id="collection-date-heading">Collection date</h2>
          <p className="muted">The form, totals, and history below use this shift date.</p>
        </div>
        <label className="field" htmlFor="collection-shift-date">
          <span className="field-label">Shift date</span>
          <input
            id="collection-shift-date"
            type="date"
            value={shiftDate}
            max={todayIsoDate()}
            onChange={(event) => setShiftDate(event.target.value)}
          />
        </label>
        <div className="report-toolbar-actions">
          <Link className="button" to={`/payment-collection-report?shiftDate=${shiftDate}`}>
            View collection report
          </Link>
        </div>
      </section>

      {error && (
        <p className="form-notice collection-save-error" role="alert">
          {error}
        </p>
      )}

      <section className="collection-method-totals" aria-label="Collected totals by payment method">
        {PAYMENT_METHODS.map((method) => (
          <div className="panel collection-method-total" key={method}>
            <span>{method}</span>
            <strong>{formatCollectionAmount(totals.byMethod[method])}</strong>
          </div>
        ))}
      </section>

      <PaymentCollectionForm
        key={shiftDate}
        machines={machines}
        shiftDate={shiftDate}
        onSave={addCollection}
      />

      <section className="panel" aria-labelledby="collection-history-heading">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">Collection log</p>
            <h2 id="collection-history-heading">
              Payment history <span className="count-badge">{dayCollections.length}</span>
            </h2>
            <p className="muted">
              {shiftDate ? formatShiftDate(shiftDate) : 'Choose a shift date'} · Every handover is
              recorded separately, newest first.
            </p>
          </div>
        </div>
        <PaymentCollectionTable collections={dayCollections} />
        <p className="storage-note">
          Collections are saved in the shared database. Each record keeps the machine, selected
          nozzles and fuel types, payment method, salesperson, and collection time.
        </p>
      </section>
    </div>
  );
}
