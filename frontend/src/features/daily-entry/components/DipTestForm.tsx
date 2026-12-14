import { useState, type FormEvent } from 'react';
import { PageLink as Link } from '../../../components/PageLink';
import {
  calculateCapacityLiters,
  calculateDipVolumeLiters,
  calculateFillPercent,
  roundTo,
} from '../../tanks/tank-math';
import { findTankOption, type TankOption } from '../daily-entry-options';
import {
  formatDipCm,
  formatPercent,
  formatQty,
  formatReading,
  formatShiftDate,
  isValidShiftDate,
  todayIsoDate,
} from '../daily-entry-utils';
import type { DipTestDraft } from '../types';

type DipTestFormValues = {
  shiftDate: string;
  tank: string;
  dipCm: string;
};

type DipTestFormErrors = Partial<Record<keyof DipTestFormValues, string>>;

type DipTestFormProps = {
  tankOptions: TankOption[];
  onSave: (draft: DipTestDraft) => Promise<void>;
};

export function DipTestForm({ tankOptions, onSave }: DipTestFormProps) {
  const [busy, setBusy] = useState(false);
  const [requestError, setRequestError] = useState('');
  const [values, setValues] = useState<DipTestFormValues>(() => ({
    shiftDate: todayIsoDate(),
    tank: '',
    dipCm: '',
  }));
  const [errors, setErrors] = useState<DipTestFormErrors>({});
  const [feedback, setFeedback] = useState<string | null>(null);

  const hasTanks = tankOptions.length > 0;
  const selectedTank = findTankOption(tankOptions, values.tank);
  const capacityLiters = selectedTank
    ? roundTo(calculateCapacityLiters(selectedTank.diameterCm, selectedTank.lengthCm), 3)
    : null;

  const parsedDip = Number(values.dipCm);
  const hasDip = values.dipCm.trim() !== '';
  const dipPreview =
    selectedTank &&
    hasDip &&
    Number.isFinite(parsedDip) &&
    parsedDip >= 0 &&
    parsedDip <= selectedTank.diameterCm
      ? roundTo(
          calculateDipVolumeLiters(selectedTank.diameterCm, selectedTank.lengthCm, parsedDip),
          3,
        )
      : null;
  const fillPercent =
    dipPreview !== null && capacityLiters !== null
      ? calculateFillPercent(dipPreview, capacityLiters)
      : null;

  function updateField(field: keyof DipTestFormValues, value: string) {
    setValues((current) =>
      field === 'tank' ? { ...current, tank: value, dipCm: '' } : { ...current, [field]: value },
    );
    setFeedback(null);
    setErrors((current) => {
      const fieldsToClear: (keyof DipTestFormValues)[] =
        field === 'tank' ? ['tank', 'dipCm'] : [field];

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

    const nextErrors: DipTestFormErrors = {};
    const shiftDate = values.shiftDate.trim();
    const roundedDip = roundTo(parsedDip, 2);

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
    } else if (selectedTank.diameterCm <= 0 || selectedTank.lengthCm <= 0) {
      nextErrors.tank = 'Tank dimensions are invalid. Update the tank in Tank Master.';
    }

    if (!hasDip) {
      nextErrors.dipCm = 'Dip reading is required.';
    } else if (!Number.isFinite(parsedDip) || parsedDip < 0) {
      nextErrors.dipCm = 'Dip must be zero or greater.';
    } else if (selectedTank && parsedDip > selectedTank.diameterCm) {
      nextErrors.dipCm = `Dip cannot exceed the tank diameter (${formatDipCm(
        selectedTank.diameterCm,
      )} cm).`;
    } else if (Math.abs(parsedDip * 100 - Math.round(parsedDip * 100)) > 1e-6) {
      nextErrors.dipCm = 'Dip supports at most 2 decimal places.';
    }

    setErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0 || !selectedTank || capacityLiters === null) {
      return;
    }

    const dipLiters = roundTo(
      calculateDipVolumeLiters(selectedTank.diameterCm, selectedTank.lengthCm, roundedDip),
      3,
    );
    const nextFillPercent = calculateFillPercent(dipLiters, capacityLiters);

    setBusy(true);
    try {
      await onSave({
        shiftDate,
        tank: selectedTank.tank,
        fuel: selectedTank.fuel,
        diameterCm: selectedTank.diameterCm,
        lengthCm: selectedTank.lengthCm,
        dipCm: roundedDip,
      });
    } catch (err) {
      setRequestError(err instanceof Error ? err.message : 'Save failed.');
      return;
    } finally {
      setBusy(false);
    }

    setValues((current) => ({ ...current, dipCm: '' }));
    setFeedback(
      `Saved ${selectedTank.tank} dip of ${formatDipCm(roundedDip)} cm — ${formatReading(
        dipLiters,
      )} L (${formatPercent(nextFillPercent)} full) for ${formatShiftDate(shiftDate)}.`,
    );
  }

  return (
    <section className="panel" aria-labelledby="dip-test-heading">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">Tank measurement</p>
          <h2 id="dip-test-heading">Convert a tank dip to litres</h2>
          <p className="muted">
            Lower a steel scale into the tank and read the fuel depth from the bottom in
            centimetres. Tank Master's diameter and length convert that dip to litres using the
            horizontal-cylinder formula.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} noValidate>
        {requestError && (
          <p role="alert" className="form-notice">
            {requestError}
          </p>
        )}
        <fieldset className="pending-fields" disabled={busy}>
          <div className="form-grid form-grid-3">
            <label className="field" htmlFor="dip-test-shift">
              <span className="field-label">
                Shift date <em>*</em>
              </span>
              <input
                id="dip-test-shift"
                type="date"
                max={todayIsoDate()}
                value={values.shiftDate}
                aria-invalid={Boolean(errors.shiftDate)}
                aria-describedby={errors.shiftDate ? 'dip-test-shift-error' : undefined}
                onChange={(event) => updateField('shiftDate', event.target.value)}
              />
              {errors.shiftDate && (
                <span className="field-error" id="dip-test-shift-error" role="alert">
                  {errors.shiftDate}
                </span>
              )}
            </label>

            <label className="field" htmlFor="dip-test-tank">
              <span className="field-label">
                Tank <em>*</em>
              </span>
              <select
                id="dip-test-tank"
                value={values.tank}
                disabled={!hasTanks}
                aria-invalid={Boolean(errors.tank)}
                aria-describedby={errors.tank ? 'dip-test-tank-error' : 'dip-test-tank-hint'}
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
                <span className="field-error" id="dip-test-tank-error" role="alert">
                  {errors.tank}
                </span>
              ) : (
                <span className="field-hint" id="dip-test-tank-hint">
                  Fuel and tank size come from Tank Master.
                </span>
              )}
            </label>

            <div className="field">
              <span className="field-label">Fuel</span>
              <div className="static-value">{selectedTank?.fuel ?? 'Auto-filled from tank'}</div>
            </div>

            <div className="field">
              <span className="field-label">Tank size</span>
              <div className="static-value">
                {selectedTank
                  ? `Ø ${formatDipCm(selectedTank.diameterCm)} × ${formatDipCm(
                      selectedTank.lengthCm,
                    )} cm`
                  : 'Auto-filled from tank'}
              </div>
            </div>

            <div className="field">
              <span className="field-label">Capacity</span>
              <div className="static-value">
                {capacityLiters === null
                  ? 'Auto-filled from tank'
                  : `${formatQty(capacityLiters)} L`}
              </div>
            </div>

            <label className="field" htmlFor="dip-test-dip">
              <span className="field-label">
                Dip reading (cm) <em>*</em>
              </span>
              <input
                id="dip-test-dip"
                type="number"
                inputMode="decimal"
                min="0"
                max={selectedTank?.diameterCm}
                step="0.1"
                value={values.dipCm}
                placeholder="e.g. 87.5"
                aria-invalid={Boolean(errors.dipCm)}
                aria-describedby={errors.dipCm ? 'dip-test-dip-error' : 'dip-test-dip-hint'}
                onChange={(event) => updateField('dipCm', event.target.value)}
              />
              {errors.dipCm ? (
                <span className="field-error" id="dip-test-dip-error" role="alert">
                  {errors.dipCm}
                </span>
              ) : (
                <span className="field-hint" id="dip-test-dip-hint">
                  Fuel depth measured from the tank bottom.
                </span>
              )}
            </label>
          </div>

          <div
            className={`dip-result${dipPreview === null ? ' dip-result-empty' : ''}`}
            aria-live="polite"
          >
            <div className="dip-result-copy">
              <span className="dip-result-label">Fuel in tank</span>
              <strong>
                {dipPreview === null ? (
                  '—'
                ) : (
                  <>
                    {formatReading(dipPreview)} <small>L</small>
                  </>
                )}
              </strong>
              <span className="dip-result-meta">
                {dipPreview === null || fillPercent === null || capacityLiters === null
                  ? 'Select a tank and enter a dip reading to convert it.'
                  : `${formatPercent(fillPercent)} of ${formatQty(capacityLiters)} L capacity`}
              </span>
            </div>

            <div className="dip-gauge-block" aria-hidden="true">
              <div className="dip-gauge">
                <span
                  className="dip-gauge-fill"
                  style={{ width: `${fillPercent === null ? 0 : fillPercent}%` }}
                />
              </div>
              <div className="dip-gauge-scale">
                <span>0 cm</span>
                <span>{selectedTank ? `${formatDipCm(selectedTank.diameterCm)} cm` : '— cm'}</span>
              </div>
            </div>
          </div>

          {!hasTanks && (
            <p className="form-notice">
              No tanks found. Add a horizontal tank with its diameter and length in Tank Master
              before running a dip test.
            </p>
          )}

          {feedback && (
            <p className="form-success" role="status">
              {feedback}
            </p>
          )}

          <div className="form-actions">
            <button className="button button-primary" type="submit" disabled={!hasTanks}>
              Save dip test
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
