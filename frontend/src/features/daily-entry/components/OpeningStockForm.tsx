import { useState, type FormEvent } from 'react';
import { PageLink as Link } from '../../../components/PageLink';
import { calculateFillPercent, roundTo } from '../../tanks/tank-math';
import { findTankOption, type TankOption } from '../daily-entry-options';
import {
  findOpeningStock,
  formatPercent,
  formatQty,
  formatReading,
  formatShiftDate,
  isValidShiftDate,
  todayIsoDate,
} from '../daily-entry-utils';
import type { OpeningStockDraft, OpeningStockEntry } from '../types';

type OpeningStockFormValues = {
  shiftDate: string;
  tank: string;
  qty: string;
};

type OpeningStockFormErrors = Partial<Record<keyof OpeningStockFormValues, string>>;

type OpeningStockFormProps = {
  tankOptions: TankOption[];
  entries: OpeningStockEntry[];
  onSave: (draft: OpeningStockDraft) => Promise<void>;
};

export function OpeningStockForm({ tankOptions, entries, onSave }: OpeningStockFormProps) {
  const [busy, setBusy] = useState(false);
  const [requestError, setRequestError] = useState('');
  const [values, setValues] = useState<OpeningStockFormValues>(() => ({
    shiftDate: todayIsoDate(),
    tank: '',
    qty: '',
  }));
  const [errors, setErrors] = useState<OpeningStockFormErrors>({});
  const [feedback, setFeedback] = useState<string | null>(null);

  const hasTanks = tankOptions.length > 0;
  const selectedTank = findTankOption(tankOptions, values.tank);
  const existingEntry = values.tank
    ? findOpeningStock(entries, values.tank, values.shiftDate)
    : null;
  const capacityLiters = selectedTank?.capacityLiters ?? null;

  const parsedQty = Number(values.qty);
  const hasQty = values.qty.trim() !== '';
  const stockPreview =
    selectedTank &&
    hasQty &&
    Number.isFinite(parsedQty) &&
    parsedQty >= 0 &&
    parsedQty <= selectedTank.capacityLiters + 0.01
      ? parsedQty
      : null;
  const fillPercent =
    stockPreview !== null && capacityLiters !== null && capacityLiters > 0
      ? calculateFillPercent(stockPreview, capacityLiters)
      : null;

  function updateField(field: keyof OpeningStockFormValues, value: string) {
    setValues((current) => {
      const next = { ...current, [field]: value };

      if (field === 'tank' || field === 'shiftDate') {
        const existing = findOpeningStock(entries, next.tank, next.shiftDate);
        next.qty = existing ? String(existing.qty) : '';
      }

      return next;
    });
    setFeedback(null);
    setErrors((current) => {
      const fieldsToClear: (keyof OpeningStockFormValues)[] =
        field === 'tank' || field === 'shiftDate' ? [field, 'qty'] : [field];

      if (!fieldsToClear.some((key) => current[key])) {
        return current;
      }

      const next = { ...current };
      fieldsToClear.forEach((key) => {
        delete next[key];
      });
      return next;
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setRequestError('');

    const nextErrors: OpeningStockFormErrors = {};
    const shiftDate = values.shiftDate.trim();
    const roundedQty = roundTo(parsedQty, 3);

    if (!shiftDate) {
      nextErrors.shiftDate = 'Shift date is required.';
    } else if (!isValidShiftDate(shiftDate)) {
      nextErrors.shiftDate = 'Choose a valid shift date.';
    } else if (shiftDate > todayIsoDate()) {
      nextErrors.shiftDate = 'Shift date cannot be in the future.';
    }

    if (!values.tank.trim()) {
      nextErrors.tank = 'Select a tank.';
    } else if (!selectedTank) {
      nextErrors.tank = 'This tank is no longer in Tank Master.';
    } else if (selectedTank.capacityLiters <= 0) {
      nextErrors.tank = 'Tank capacity is invalid. Update the tank in Tank Master.';
    }

    if (!hasQty) {
      nextErrors.qty = 'Opening stock is required.';
    } else if (!Number.isFinite(parsedQty) || parsedQty < 0) {
      nextErrors.qty = 'Opening stock must be zero or greater.';
    } else if (selectedTank && parsedQty > selectedTank.capacityLiters + 0.01) {
      nextErrors.qty = `Opening stock cannot exceed tank capacity (${formatQty(
        selectedTank.capacityLiters,
      )} L).`;
    } else if (Math.abs(parsedQty * 1000 - Math.round(parsedQty * 1000)) > 1e-6) {
      nextErrors.qty = 'Opening stock supports at most 3 decimal places.';
    }

    setErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0 || !selectedTank) {
      return;
    }

    const wasUpdate = Boolean(findOpeningStock(entries, selectedTank.tank, shiftDate));

    setBusy(true);
    try {
      await onSave({
        shiftDate,
        tank: selectedTank.tank,
        fuel: selectedTank.fuel,
        qty: roundedQty,
      });
    } catch (err) {
      setRequestError(err instanceof Error ? err.message : 'Save failed.');
      return;
    } finally {
      setBusy(false);
    }

    setFeedback(
      `${wasUpdate ? 'Updated' : 'Saved'} opening stock of ${formatReading(
        roundedQty,
      )} L ${selectedTank.fuel} in ${selectedTank.tank} for ${formatShiftDate(shiftDate)}.`,
    );
  }

  return (
    <section className="panel" aria-labelledby="opening-stock-heading">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">Shift start</p>
          <h2 id="opening-stock-heading">Record opening stock</h2>
          <p className="muted">
            Enter the tank's starting book quantity. Stock Report uses the earliest entry for each
            tank as its initial balance, then calculates later opening stock from the previous day's
            closing stock. Saving the same tank and date updates that entry.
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
            <label className="field" htmlFor="opening-stock-shift">
              <span className="field-label">
                Shift date <em>*</em>
              </span>
              <input
                id="opening-stock-shift"
                type="date"
                max={todayIsoDate()}
                value={values.shiftDate}
                aria-invalid={Boolean(errors.shiftDate)}
                aria-describedby={errors.shiftDate ? 'opening-stock-shift-error' : undefined}
                onChange={(event) => updateField('shiftDate', event.target.value)}
              />
              {errors.shiftDate && (
                <span className="field-error" id="opening-stock-shift-error" role="alert">
                  {errors.shiftDate}
                </span>
              )}
            </label>

            <label className="field" htmlFor="opening-stock-tank">
              <span className="field-label">
                Tank <em>*</em>
              </span>
              <select
                id="opening-stock-tank"
                value={values.tank}
                disabled={!hasTanks}
                aria-invalid={Boolean(errors.tank)}
                aria-describedby={
                  errors.tank ? 'opening-stock-tank-error' : 'opening-stock-tank-hint'
                }
                onChange={(event) => updateField('tank', event.target.value)}
              >
                <option value="">{hasTanks ? 'Select a tank' : 'No tanks in Tank Master'}</option>
                {tankOptions.map((option) => (
                  <option key={option.tank} value={option.tank}>
                    {option.tank} · {option.fuel}
                  </option>
                ))}
              </select>
              {errors.tank ? (
                <span className="field-error" id="opening-stock-tank-error" role="alert">
                  {errors.tank}
                </span>
              ) : (
                <span className="field-hint" id="opening-stock-tank-hint">
                  Fuel and capacity come from Tank Master.
                </span>
              )}
            </label>

            <div className="field">
              <span className="field-label">Fuel</span>
              <div className="static-value">{selectedTank?.fuel ?? 'Auto-filled from tank'}</div>
            </div>

            <div className="field">
              <span className="field-label">Tank capacity</span>
              <div className="static-value">
                {capacityLiters === null
                  ? 'Auto-filled from tank'
                  : `${formatQty(capacityLiters)} L`}
              </div>
            </div>

            <label className="field" htmlFor="opening-stock-qty">
              <span className="field-label">
                Opening stock (L) <em>*</em>
              </span>
              <input
                id="opening-stock-qty"
                type="number"
                inputMode="decimal"
                min="0"
                max={capacityLiters ?? undefined}
                step="0.001"
                value={values.qty}
                placeholder="e.g. 12000"
                aria-invalid={Boolean(errors.qty)}
                aria-describedby={errors.qty ? 'opening-stock-qty-error' : 'opening-stock-qty-hint'}
                onChange={(event) => updateField('qty', event.target.value)}
              />
              {errors.qty ? (
                <span className="field-error" id="opening-stock-qty-error" role="alert">
                  {errors.qty}
                </span>
              ) : (
                <span className="field-hint" id="opening-stock-qty-hint">
                  {existingEntry
                    ? 'Saving will update the existing entry for this tank and date.'
                    : 'Book stock at the start of the shift.'}
                </span>
              )}
            </label>

            <div className="field">
              <span className="field-label">Stock level</span>
              <div
                className={`computed-value${fillPercent === null ? ' computed-value-muted' : ''}`}
              >
                {fillPercent === null ? '—' : formatPercent(fillPercent)}
              </div>
              <span className="field-hint">Share of tank capacity.</span>
            </div>
          </div>

          {!hasTanks && (
            <p className="form-notice">
              No tanks found. Add a tank in Tank Master before recording opening stock.
            </p>
          )}

          {feedback && (
            <p className="form-success" role="status">
              {feedback}
            </p>
          )}

          <div className="form-actions">
            <button className="button button-primary" type="submit" disabled={!hasTanks}>
              {existingEntry ? 'Update opening stock' : 'Save opening stock'}
            </button>
            <span className="form-actions-spacer" />
            <Link className="button" to="/tank-master">
              Manage tanks
            </Link>
          </div>
        </fieldset>
      </form>
    </section>
  );
}
