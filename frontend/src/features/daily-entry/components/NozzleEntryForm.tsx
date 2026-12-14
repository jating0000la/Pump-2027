import { useState, type FormEvent } from 'react';
import { PageLink as Link } from '../../../components/PageLink';
import { findNozzleOption, type NozzleOption } from '../daily-entry-options';
import {
  calculateSaleQty,
  findNozzleEntry,
  formatReading,
  formatShiftDate,
  getPreviousReading,
  isValidShiftDate,
  todayIsoDate,
} from '../daily-entry-utils';
import type { NozzleEntry, NozzleEntryDraft } from '../types';

type NozzleEntryFormValues = {
  shiftDate: string;
  nozzle: string;
  currentReading: string;
};

type NozzleEntryFormErrors = Partial<Record<keyof NozzleEntryFormValues, string>>;

type NozzleEntryFormProps = {
  nozzleOptions: NozzleOption[];
  entries: NozzleEntry[];
  onSave: (draft: NozzleEntryDraft) => Promise<void>;
};

export function NozzleEntryForm({ nozzleOptions, entries, onSave }: NozzleEntryFormProps) {
  const [busy, setBusy] = useState(false);
  const [requestError, setRequestError] = useState('');
  const [values, setValues] = useState<NozzleEntryFormValues>(() => ({
    shiftDate: todayIsoDate(),
    nozzle: '',
    currentReading: '',
  }));
  const [errors, setErrors] = useState<NozzleEntryFormErrors>({});
  const [feedback, setFeedback] = useState<string | null>(null);

  const hasNozzles = nozzleOptions.length > 0;
  const selectedOption = findNozzleOption(nozzleOptions, values.nozzle);
  const existingEntry = values.nozzle
    ? findNozzleEntry(entries, values.nozzle, values.shiftDate)
    : null;
  const previousReading = selectedOption
    ? getPreviousReading(entries, values.nozzle, values.shiftDate)
    : null;

  const parsedCurrent = Number(values.currentReading);
  const hasCurrent = values.currentReading.trim() !== '';
  const salePreview =
    previousReading !== null &&
    hasCurrent &&
    Number.isFinite(parsedCurrent) &&
    parsedCurrent >= previousReading
      ? calculateSaleQty(parsedCurrent, previousReading)
      : null;

  function updateField(field: keyof NozzleEntryFormValues, value: string) {
    setValues((current) => {
      const next = { ...current, [field]: value };

      if (field === 'nozzle' || field === 'shiftDate') {
        const entry = next.nozzle ? findNozzleEntry(entries, next.nozzle, next.shiftDate) : null;
        next.currentReading = entry ? String(entry.currentReading) : '';
      }

      return next;
    });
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

    const nextErrors: NozzleEntryFormErrors = {};
    const shiftDate = values.shiftDate.trim();
    const option = findNozzleOption(nozzleOptions, values.nozzle);

    if (!shiftDate) {
      nextErrors.shiftDate = 'Shift date is required.';
    } else if (!isValidShiftDate(shiftDate)) {
      nextErrors.shiftDate = 'Choose a valid shift date.';
    } else if (shiftDate > todayIsoDate()) {
      nextErrors.shiftDate = 'Shift date cannot be in the future.';
    }

    if (!values.nozzle.trim()) {
      nextErrors.nozzle = 'Select a nozzle.';
    } else if (!option) {
      nextErrors.nozzle = 'This nozzle is no longer mapped in Tank Master.';
    }

    const previous = option ? getPreviousReading(entries, option.nozzle, shiftDate) : 0;

    if (!hasCurrent) {
      nextErrors.currentReading = 'Current reading is required.';
    } else if (!Number.isFinite(parsedCurrent) || parsedCurrent < 0) {
      nextErrors.currentReading = 'Reading must be zero or greater.';
    } else if (parsedCurrent < previous) {
      nextErrors.currentReading = `Reading cannot be lower than the previous reading (${formatReading(previous)}).`;
    } else if (parsedCurrent > 99_999_999) {
      nextErrors.currentReading = 'Reading is too large.';
    }

    setErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0 || !option) {
      return;
    }

    const wasUpdate = Boolean(findNozzleEntry(entries, option.nozzle, shiftDate));
    const saleQty = calculateSaleQty(parsedCurrent, previous);

    setBusy(true);
    try {
      await onSave({
        shiftDate,
        tank: option.tank,
        fuel: option.fuel,
        nozzle: option.nozzle,
        currentReading: parsedCurrent,
      });
    } catch (err) {
      setRequestError(err instanceof Error ? err.message : 'Save failed.');
      return;
    } finally {
      setBusy(false);
    }

    setFeedback(
      `${wasUpdate ? 'Updated' : 'Saved'} ${option.nozzle} reading for ${formatShiftDate(shiftDate)} — sale qty ${formatReading(saleQty)} L.`,
    );
  }

  return (
    <section className="panel" aria-labelledby="nozzle-entry-heading">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">Nozzle reading</p>
          <h2 id="nozzle-entry-heading">Record a nozzle reading</h2>
          <p className="muted">
            Pick a nozzle to load its tank and fuel from Tank Master. The previous reading comes
            from the last saved entry, and the sale quantity is calculated automatically.
          </p>
        </div>
        {existingEntry && <span className="badge badge-accent">Existing entry</span>}
      </div>

      <form onSubmit={handleSubmit} noValidate>
        {requestError && (
          <p role="alert" className="form-notice">
            {requestError}
          </p>
        )}
        <fieldset className="pending-fields" disabled={busy}>
          <div className="form-grid form-grid-3">
            <label className="field" htmlFor="nozzle-entry-shift">
              <span className="field-label">
                Shift date <em>*</em>
              </span>
              <input
                id="nozzle-entry-shift"
                type="date"
                max={todayIsoDate()}
                value={values.shiftDate}
                aria-invalid={Boolean(errors.shiftDate)}
                aria-describedby={errors.shiftDate ? 'nozzle-entry-shift-error' : undefined}
                onChange={(event) => updateField('shiftDate', event.target.value)}
              />
              {errors.shiftDate && (
                <span className="field-error" id="nozzle-entry-shift-error" role="alert">
                  {errors.shiftDate}
                </span>
              )}
            </label>

            <label className="field" htmlFor="nozzle-entry-nozzle">
              <span className="field-label">
                Nozzle <em>*</em>
              </span>
              <select
                id="nozzle-entry-nozzle"
                value={values.nozzle}
                disabled={!hasNozzles}
                aria-invalid={Boolean(errors.nozzle)}
                aria-describedby={
                  errors.nozzle ? 'nozzle-entry-nozzle-error' : 'nozzle-entry-nozzle-hint'
                }
                onChange={(event) => updateField('nozzle', event.target.value)}
              >
                <option value="">
                  {hasNozzles ? 'Select a nozzle' : 'No nozzles in Tank Master'}
                </option>
                {nozzleOptions.map((option) => (
                  <option key={`${option.tank}-${option.nozzle}`} value={option.nozzle}>
                    {option.nozzle} · {option.tank}
                  </option>
                ))}
              </select>
              {errors.nozzle ? (
                <span className="field-error" id="nozzle-entry-nozzle-error" role="alert">
                  {errors.nozzle}
                </span>
              ) : (
                <span className="field-hint" id="nozzle-entry-nozzle-hint">
                  Nozzles come from the Tank Master mappings.
                </span>
              )}
            </label>

            <div className="field">
              <span className="field-label">Tank</span>
              <div className="static-value">
                {selectedOption?.tank ?? 'Auto-filled from nozzle'}
              </div>
            </div>

            <div className="field">
              <span className="field-label">Fuel</span>
              <div className="static-value">
                {selectedOption?.fuel ?? 'Auto-filled from nozzle'}
              </div>
            </div>

            <div className="field">
              <span className="field-label">Previous reading</span>
              <div className="computed-value">
                {previousReading === null ? '—' : formatReading(previousReading)}
              </div>
            </div>

            <label className="field" htmlFor="nozzle-entry-current">
              <span className="field-label">
                Current reading <em>*</em>
              </span>
              <input
                id="nozzle-entry-current"
                type="number"
                inputMode="decimal"
                min="0"
                step="0.001"
                value={values.currentReading}
                placeholder="e.g. 125430.5"
                aria-invalid={Boolean(errors.currentReading)}
                aria-describedby={
                  errors.currentReading ? 'nozzle-entry-current-error' : 'nozzle-entry-current-hint'
                }
                onChange={(event) => updateField('currentReading', event.target.value)}
              />
              {errors.currentReading ? (
                <span className="field-error" id="nozzle-entry-current-error" role="alert">
                  {errors.currentReading}
                </span>
              ) : (
                <span className="field-hint" id="nozzle-entry-current-hint">
                  {existingEntry
                    ? 'Saving will update the existing entry for this shift date.'
                    : 'Enter the reading shown on the nozzle totaliser.'}
                </span>
              )}
            </label>

            <div className="field">
              <span className="field-label">Sale qty</span>
              <div
                className={`computed-value${salePreview === null ? ' computed-value-muted' : ''}`}
              >
                {salePreview === null ? '—' : `${formatReading(salePreview)} L`}
              </div>
              <span className="field-hint">Current reading − previous reading.</span>
            </div>
          </div>

          {!hasNozzles && (
            <p className="form-notice">
              No nozzle mappings found. Add a tank with at least one nozzle in Tank Master before
              recording readings.
            </p>
          )}

          {feedback && (
            <p className="form-success" role="status">
              {feedback}
            </p>
          )}

          <div className="form-actions">
            <button className="button button-primary" type="submit" disabled={!hasNozzles}>
              {existingEntry ? 'Update reading' : 'Save reading'}
            </button>
            <span className="form-actions-spacer" />
            <Link className="button" to="/tank-master">
              Manage nozzles
            </Link>
          </div>
        </fieldset>
      </form>
    </section>
  );
}
