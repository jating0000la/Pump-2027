import { useState, type FormEvent } from 'react';
import { PageLink as Link } from '../../../components/PageLink';
import {
  findNozzleOption,
  findTankOption,
  type NozzleOption,
  type TankOption,
} from '../daily-entry-options';
import { formatShiftDate, isValidShiftDate, todayIsoDate } from '../daily-entry-utils';
import type { FuelInDraft, FuelInPurpose } from '../types';

type FuelInFormValues = {
  shiftDate: string;
  purpose: FuelInPurpose;
  tank: string;
  nozzle: string;
  qty: string;
  invoiceNo: string;
};

type FuelInFormErrors = Partial<
  Record<'shiftDate' | 'tank' | 'nozzle' | 'qty' | 'invoiceNo', string>
>;

type FuelInFormProps = {
  tankOptions: TankOption[];
  nozzleOptions: NozzleOption[];
  onSave: (draft: FuelInDraft) => Promise<void>;
};

const purposes: FuelInPurpose[] = ['Purchase', 'Testing'];

export function FuelInForm({ tankOptions, nozzleOptions, onSave }: FuelInFormProps) {
  const [busy, setBusy] = useState(false);
  const [requestError, setRequestError] = useState('');
  const [values, setValues] = useState<FuelInFormValues>(() => ({
    shiftDate: todayIsoDate(),
    purpose: 'Purchase',
    tank: '',
    nozzle: '',
    qty: '',
    invoiceNo: '',
  }));
  const [errors, setErrors] = useState<FuelInFormErrors>({});
  const [feedback, setFeedback] = useState<string | null>(null);

  const isPurchase = values.purpose === 'Purchase';
  const hasTanks = tankOptions.length > 0;
  const hasNozzles = nozzleOptions.length > 0;
  const selectedTank = isPurchase ? findTankOption(tankOptions, values.tank) : null;
  const selectedNozzle = isPurchase ? null : findNozzleOption(nozzleOptions, values.nozzle);

  function updateField(
    field: 'shiftDate' | 'tank' | 'nozzle' | 'qty' | 'invoiceNo',
    value: string,
  ) {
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

  function selectPurpose(purpose: FuelInPurpose) {
    if (purpose === values.purpose) {
      return;
    }

    setValues((current) => ({
      ...current,
      purpose,
      tank: '',
      nozzle: '',
      invoiceNo: '',
    }));
    setErrors({});
    setFeedback(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setRequestError('');

    const nextErrors: FuelInFormErrors = {};
    const shiftDate = values.shiftDate.trim();
    const qty = Number(values.qty);
    const invoiceNo = values.invoiceNo.trim();

    if (!shiftDate) {
      nextErrors.shiftDate = 'Shift date is required.';
    } else if (!isValidShiftDate(shiftDate)) {
      nextErrors.shiftDate = 'Choose a valid shift date.';
    } else if (shiftDate > todayIsoDate()) {
      nextErrors.shiftDate = 'Shift date cannot be in the future.';
    }

    let tank = '';
    let fuel = '';
    let nozzle = '';

    if (isPurchase) {
      if (!values.tank.trim()) {
        nextErrors.tank = 'Select a tank.';
      } else if (!selectedTank) {
        nextErrors.tank = 'This tank is no longer in Tank Master.';
      } else {
        tank = selectedTank.tank;
        fuel = selectedTank.fuel;
      }
    } else if (!values.nozzle.trim()) {
      nextErrors.nozzle = 'Select a nozzle.';
    } else if (!selectedNozzle) {
      nextErrors.nozzle = 'This nozzle is no longer mapped in Tank Master.';
    } else {
      tank = selectedNozzle.tank;
      fuel = selectedNozzle.fuel;
      nozzle = selectedNozzle.nozzle;
    }

    if (values.qty.trim() === '') {
      nextErrors.qty = 'Quantity is required.';
    } else if (!Number.isFinite(qty) || qty <= 0) {
      nextErrors.qty = 'Quantity must be greater than 0.';
    } else if (qty > 100_000) {
      nextErrors.qty = 'Quantity must be 1,00,000 L or less.';
    } else if (Math.abs(qty * 1000 - Math.round(qty * 1000)) > 1e-6) {
      nextErrors.qty = 'Quantity supports at most 3 decimal places.';
    }

    if (isPurchase && !invoiceNo) {
      nextErrors.invoiceNo = 'Invoice no is required for a purchase.';
    } else if (invoiceNo.length > 60) {
      nextErrors.invoiceNo = 'Invoice no is too long.';
    }

    setErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    setBusy(true);
    try {
      await onSave({
        shiftDate,
        tank,
        fuel,
        qty,
        purpose: values.purpose,
        invoiceNo,
        nozzle,
      });
    } catch (err) {
      setRequestError(err instanceof Error ? err.message : 'Save failed.');
      return;
    } finally {
      setBusy(false);
    }

    setValues((current) => ({ ...current, qty: '', invoiceNo: '' }));
    setFeedback(
      isPurchase
        ? `Saved purchase of ${values.qty} L ${fuel} into ${tank}${
            invoiceNo ? ` (${invoiceNo})` : ''
          } for ${formatShiftDate(shiftDate)}.`
        : `Saved testing draw of ${values.qty} L ${fuel} from ${nozzle} for ${formatShiftDate(shiftDate)}.`,
    );
  }

  return (
    <section className="panel" aria-labelledby="fuel-in-heading">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">Stock addition</p>
          <h2 id="fuel-in-heading">Add fuel in</h2>
          <p className="muted">
            Purchases add stock to a tank. Testing records a measured draw from a nozzle and its
            tank, with the fuel filled in automatically.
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
          <div className="field purpose-field">
            <span className="field-label">
              Purpose <em>*</em>
            </span>
            <div className="segmented" role="group" aria-label="Fuel in purpose">
              {purposes.map((purpose) => (
                <button
                  key={purpose}
                  className={`segmented-option${values.purpose === purpose ? ' is-active' : ''}`}
                  type="button"
                  aria-pressed={values.purpose === purpose}
                  onClick={() => selectPurpose(purpose)}
                >
                  {purpose}
                </button>
              ))}
            </div>
            <span className="field-hint">
              Purchase adds to a tank. Testing is a measured draw from a nozzle.
            </span>
          </div>

          <div className="form-grid form-grid-3">
            <label className="field" htmlFor="fuel-in-shift">
              <span className="field-label">
                Shift date <em>*</em>
              </span>
              <input
                id="fuel-in-shift"
                type="date"
                max={todayIsoDate()}
                value={values.shiftDate}
                aria-invalid={Boolean(errors.shiftDate)}
                aria-describedby={errors.shiftDate ? 'fuel-in-shift-error' : undefined}
                onChange={(event) => updateField('shiftDate', event.target.value)}
              />
              {errors.shiftDate && (
                <span className="field-error" id="fuel-in-shift-error" role="alert">
                  {errors.shiftDate}
                </span>
              )}
            </label>

            {isPurchase ? (
              <label className="field" htmlFor="fuel-in-tank">
                <span className="field-label">
                  Tank <em>*</em>
                </span>
                <select
                  id="fuel-in-tank"
                  value={values.tank}
                  disabled={!hasTanks}
                  aria-invalid={Boolean(errors.tank)}
                  aria-describedby={errors.tank ? 'fuel-in-tank-error' : 'fuel-in-tank-hint'}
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
                  <span className="field-error" id="fuel-in-tank-error" role="alert">
                    {errors.tank}
                  </span>
                ) : (
                  <span className="field-hint" id="fuel-in-tank-hint">
                    Fuel is filled from the tank's Tank Master record.
                  </span>
                )}
              </label>
            ) : (
              <>
                <label className="field" htmlFor="fuel-in-nozzle">
                  <span className="field-label">
                    Nozzle <em>*</em>
                  </span>
                  <select
                    id="fuel-in-nozzle"
                    value={values.nozzle}
                    disabled={!hasNozzles}
                    aria-invalid={Boolean(errors.nozzle)}
                    aria-describedby={
                      errors.nozzle ? 'fuel-in-nozzle-error' : 'fuel-in-nozzle-hint'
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
                    <span className="field-error" id="fuel-in-nozzle-error" role="alert">
                      {errors.nozzle}
                    </span>
                  ) : (
                    <span className="field-hint" id="fuel-in-nozzle-hint">
                      Tank and fuel are filled from the nozzle mapping.
                    </span>
                  )}
                </label>

                <div className="field">
                  <span className="field-label">Tank</span>
                  <div className="static-value">
                    {selectedNozzle?.tank ?? 'Auto-filled from nozzle'}
                  </div>
                </div>
              </>
            )}

            <div className="field">
              <span className="field-label">Fuel</span>
              <div className="static-value">
                {isPurchase
                  ? (selectedTank?.fuel ?? 'Auto-filled from tank')
                  : (selectedNozzle?.fuel ?? 'Auto-filled from nozzle')}
              </div>
            </div>

            <label className="field" htmlFor="fuel-in-qty">
              <span className="field-label">
                Quantity (L) <em>*</em>
              </span>
              <input
                id="fuel-in-qty"
                type="number"
                inputMode="decimal"
                min="0.001"
                max="100000"
                step="0.001"
                value={values.qty}
                placeholder="e.g. 500"
                aria-invalid={Boolean(errors.qty)}
                aria-describedby={errors.qty ? 'fuel-in-qty-error' : 'fuel-in-qty-hint'}
                onChange={(event) => updateField('qty', event.target.value)}
              />
              {errors.qty ? (
                <span className="field-error" id="fuel-in-qty-error" role="alert">
                  {errors.qty}
                </span>
              ) : (
                <span className="field-hint" id="fuel-in-qty-hint">
                  Litres added to the tank or drawn for testing.
                </span>
              )}
            </label>

            <label className="field" htmlFor="fuel-in-invoice">
              <span className="field-label">
                Invoice no{' '}
                {isPurchase ? <em>*</em> : <span className="label-optional">(optional)</span>}
              </span>
              <input
                id="fuel-in-invoice"
                type="text"
                value={values.invoiceNo}
                placeholder="e.g. INV-2026-014"
                maxLength={60}
                aria-invalid={Boolean(errors.invoiceNo)}
                aria-describedby={errors.invoiceNo ? 'fuel-in-invoice-error' : undefined}
                onChange={(event) => updateField('invoiceNo', event.target.value)}
              />
              {errors.invoiceNo && (
                <span className="field-error" id="fuel-in-invoice-error" role="alert">
                  {errors.invoiceNo}
                </span>
              )}
            </label>
          </div>

          {isPurchase && !hasTanks && (
            <p className="form-notice">
              No tanks found. Add a tank in Tank Master before recording a purchase.
            </p>
          )}

          {!isPurchase && !hasNozzles && (
            <p className="form-notice">
              No nozzle mappings found. Add a nozzle in Tank Master before recording a testing draw.
            </p>
          )}

          {feedback && (
            <p className="form-success" role="status">
              {feedback}
            </p>
          )}

          <div className="form-actions">
            <button
              className="button button-primary"
              type="submit"
              disabled={isPurchase ? !hasTanks : !hasNozzles}
            >
              Save fuel in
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
