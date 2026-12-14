import { useState, type FormEvent } from 'react';
import { PageLink as Link } from '../../../components/PageLink';
import { isValidShiftDate } from '../fuel-rate-storage';
import { findRateForShift, formatRate, formatShiftDate, todayIsoDate } from '../fuel-rate-utils';
import type { FuelRateDraft, FuelRateRecord } from '../types';

type FuelRateFormValues = {
  shiftDate: string;
  fuelName: string;
  ratePerLiter: string;
};

type FuelRateFormErrors = Partial<Record<keyof FuelRateFormValues, string>>;

type FuelRateFormProps = {
  fuelNames: string[];
  rates: FuelRateRecord[];
  onSave: (draft: FuelRateDraft) => Promise<void>;
};

export function FuelRateForm({ fuelNames, rates, onSave }: FuelRateFormProps) {
  const [busy, setBusy] = useState(false);
  const [requestError, setRequestError] = useState('');
  const [values, setValues] = useState<FuelRateFormValues>(() => ({
    shiftDate: todayIsoDate(),
    fuelName: fuelNames.length === 1 ? fuelNames[0] : '',
    ratePerLiter: '',
  }));
  const [errors, setErrors] = useState<FuelRateFormErrors>({});
  const [feedback, setFeedback] = useState<string | null>(null);

  const existingRate =
    values.fuelName && values.shiftDate
      ? findRateForShift(rates, values.fuelName, values.shiftDate)
      : null;
  const hasFuels = fuelNames.length > 0;

  function updateField(field: keyof FuelRateFormValues, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
    setFeedback(null);
    setErrors((current) => {
      if (!current[field]) {
        return current;
      }

      const next = { ...current };
      delete next[field];
      return next;
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setRequestError('');

    const nextErrors: FuelRateFormErrors = {};
    const shiftDate = values.shiftDate.trim();
    const fuelName = values.fuelName.trim();
    const ratePerLiter = Number(values.ratePerLiter);

    if (!shiftDate) {
      nextErrors.shiftDate = 'Shift date is required.';
    } else if (!isValidShiftDate(shiftDate)) {
      nextErrors.shiftDate = 'Choose a valid shift date.';
    }

    if (!fuelName) {
      nextErrors.fuelName = 'Select a fuel.';
    } else if (!fuelNames.some((name) => name.toLowerCase() === fuelName.toLowerCase())) {
      nextErrors.fuelName = 'Choose a fuel from Tank Master.';
    }

    if (values.ratePerLiter.trim() === '') {
      nextErrors.ratePerLiter = 'Rate per litre is required.';
    } else if (!Number.isFinite(ratePerLiter) || ratePerLiter <= 0) {
      nextErrors.ratePerLiter = 'Rate must be greater than 0.';
    } else if (ratePerLiter > 100_000) {
      nextErrors.ratePerLiter = 'Rate must be 1,00,000 or less.';
    }

    setErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    const wasUpdate = Boolean(findRateForShift(rates, fuelName, shiftDate));

    setBusy(true);
    try {
      await onSave({
        shiftDate,
        fuelName,
        ratePerLiter,
      });
    } catch (err) {
      setRequestError(err instanceof Error ? err.message : 'Save failed.');
      return;
    } finally {
      setBusy(false);
    }

    setValues((current) => ({ ...current, fuelName: '', ratePerLiter: '' }));
    setFeedback(
      `${wasUpdate ? 'Updated' : 'Saved'} ${fuelName} rate for ${formatShiftDate(shiftDate)}.`,
    );
  }

  return (
    <section className="panel" aria-labelledby="rate-form-heading">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">Shift update</p>
          <h2 id="rate-form-heading">Set a fuel rate</h2>
          <p className="muted">
            Save the rate for a fuel and shift date. The latest rate appears in the cards above and
            every entry is kept in the history below.
          </p>
        </div>
        {existingRate && <span className="badge badge-accent">Existing shift</span>}
      </div>

      <form onSubmit={handleSubmit} noValidate>
        {requestError && (
          <p role="alert" className="form-notice">
            {requestError}
          </p>
        )}
        <fieldset className="pending-fields" disabled={busy}>
          <div className="form-grid form-grid-3">
            <label className="field" htmlFor="fuel-rate-shift">
              <span className="field-label">
                Shift date <em>*</em>
              </span>
              <input
                id="fuel-rate-shift"
                type="date"
                value={values.shiftDate}
                aria-invalid={Boolean(errors.shiftDate)}
                aria-describedby={errors.shiftDate ? 'fuel-rate-shift-error' : undefined}
                onChange={(event) => updateField('shiftDate', event.target.value)}
              />
              {errors.shiftDate && (
                <span className="field-error" id="fuel-rate-shift-error" role="alert">
                  {errors.shiftDate}
                </span>
              )}
            </label>

            <label className="field" htmlFor="fuel-rate-fuel">
              <span className="field-label">
                Fuel name <em>*</em>
              </span>
              <select
                id="fuel-rate-fuel"
                value={values.fuelName}
                disabled={!hasFuels}
                aria-invalid={Boolean(errors.fuelName)}
                aria-describedby={errors.fuelName ? 'fuel-rate-fuel-error' : 'fuel-rate-fuel-hint'}
                onChange={(event) => updateField('fuelName', event.target.value)}
              >
                <option value="">{hasFuels ? 'Select a fuel' : 'No fuels in Tank Master'}</option>
                {fuelNames.map((fuelName) => (
                  <option key={fuelName} value={fuelName}>
                    {fuelName}
                  </option>
                ))}
              </select>
              {errors.fuelName ? (
                <span className="field-error" id="fuel-rate-fuel-error" role="alert">
                  {errors.fuelName}
                </span>
              ) : (
                <span className="field-hint" id="fuel-rate-fuel-hint">
                  Fuel options come from the Tank Master records.
                </span>
              )}
            </label>

            <label className="field" htmlFor="fuel-rate-value">
              <span className="field-label">
                Rate / litre <em>*</em>
              </span>
              <input
                id="fuel-rate-value"
                type="number"
                inputMode="decimal"
                min="0.01"
                max="100000"
                step="0.01"
                value={values.ratePerLiter}
                placeholder="e.g. 94.50"
                aria-invalid={Boolean(errors.ratePerLiter)}
                aria-describedby={
                  errors.ratePerLiter
                    ? 'fuel-rate-value-error'
                    : existingRate
                      ? 'fuel-rate-value-hint'
                      : undefined
                }
                onChange={(event) => updateField('ratePerLiter', event.target.value)}
              />
              {errors.ratePerLiter ? (
                <span className="field-error" id="fuel-rate-value-error" role="alert">
                  {errors.ratePerLiter}
                </span>
              ) : existingRate ? (
                <span className="field-hint" id="fuel-rate-value-hint">
                  Existing rate: {formatRate(existingRate.ratePerLiter)}. Saving will update it.
                </span>
              ) : (
                <span className="field-hint">Price in the pump's currency, per litre.</span>
              )}
            </label>
          </div>

          {!hasFuels && (
            <p className="form-notice">
              Fuel names are configured in Tank Master. Add a tank with a fuel type first, then come
              back to record its rate.
            </p>
          )}

          {feedback && (
            <p className="form-success" role="status">
              {feedback}
            </p>
          )}

          <div className="form-actions">
            <button className="button button-primary" type="submit" disabled={!hasFuels}>
              {existingRate ? 'Update rate' : 'Save rate'}
            </button>
            <span className="form-actions-spacer" />
            <Link className="button" to="/tank-master">
              Manage fuels
            </Link>
          </div>
        </fieldset>
      </form>
    </section>
  );
}
