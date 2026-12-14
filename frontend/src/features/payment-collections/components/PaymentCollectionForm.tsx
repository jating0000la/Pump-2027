import { useState, type FormEvent } from 'react';
import { PageLink as Link } from '../../../components/PageLink';
import { fuelClassName } from '../../tanks/tank-math';
import {
  formatCollectionAmount,
  isPaymentMethod,
  validateCollection,
} from '../payment-collection-utils';
import {
  PAYMENT_METHODS,
  type CollectionFormErrors,
  type CollectionFormValues,
  type CollectionMachine,
  type PaymentCollectionDraft,
} from '../types';

type PaymentCollectionFormProps = {
  machines: CollectionMachine[];
  shiftDate: string;
  onSave: (draft: PaymentCollectionDraft) => Promise<void>;
};

export function PaymentCollectionForm({ machines, shiftDate, onSave }: PaymentCollectionFormProps) {
  const [busy, setBusy] = useState(false);
  const [requestError, setRequestError] = useState('');
  const [values, setValues] = useState<CollectionFormValues>({
    machine: '',
    nozzles: [],
    method: 'Cash',
    amount: '',
    salesperson: '',
    reference: '',
  });
  const [errors, setErrors] = useState<CollectionFormErrors>({});
  const [feedback, setFeedback] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const selectedMachine = machines.find((machine) => machine.machine === values.machine);

  function updateField<K extends keyof CollectionFormValues>(
    field: K,
    value: CollectionFormValues[K],
  ) {
    setValues((current) =>
      field === 'machine'
        ? {
            ...current,
            machine: String(value),
            nozzles: [],
            amount: '',
            salesperson: '',
            reference: '',
          }
        : { ...current, [field]: value },
    );
    setErrors((current) => (field === 'machine' ? {} : { ...current, [field]: undefined }));
    setFeedback(null);
    setSaveError(null);
  }

  function fieldError(field: keyof CollectionFormErrors) {
    return errors[field] ? (
      <span className="field-error" id={`collection-${field}-error`} role="alert">
        {errors[field]}
      </span>
    ) : null;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setRequestError('');
    setFeedback(null);
    setSaveError(null);
    const result = validateCollection(values, shiftDate, machines);
    setErrors(result.errors);
    if (!result.draft) return;

    try {
      setBusy(true);
      await onSave(result.draft);
      setValues((current) => ({ ...current, amount: '', reference: '' }));
      setFeedback(
        `Saved ${result.draft.method} collection of ${formatCollectionAmount(result.draft.amount)} from ${result.draft.machine} for ${result.draft.nozzles.map((nozzle) => nozzle.nozzle).join(', ')}.`,
      );
    } catch (error) {
      setSaveError(
        error instanceof Error
          ? error.message
          : 'Collection could not be confirmed. Retry to check or save this handover safely.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel" aria-labelledby="collection-form-heading">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">Receive payment</p>
          <h2 id="collection-form-heading">Record a collection</h2>
          <p className="muted">
            Choose a machine, tick this salesperson's nozzles, and enter the total collected.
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
          {fieldError('shiftDate')}
          <div className="form-grid form-grid-3">
            <label className="field" htmlFor="collection-machine">
              <span className="field-label">
                Machine <em>*</em>
              </span>
              <select
                id="collection-machine"
                value={values.machine}
                disabled={!machines.length}
                aria-invalid={Boolean(errors.machine)}
                aria-describedby={errors.machine ? 'collection-machine-error' : undefined}
                onChange={(event) => updateField('machine', event.target.value)}
              >
                <option value="">
                  {machines.length ? 'Select a machine' : 'No machines in Tank Master'}
                </option>
                {machines.map((machine) => (
                  <option key={machine.machine} value={machine.machine}>
                    {machine.machine}
                  </option>
                ))}
              </select>
              {fieldError('machine')}
            </label>
            <label className="field" htmlFor="collection-method">
              <span className="field-label">
                Payment method <em>*</em>
              </span>
              <select
                id="collection-method"
                value={values.method}
                aria-invalid={Boolean(errors.method)}
                aria-describedby={errors.method ? 'collection-method-error' : undefined}
                onChange={(event) => {
                  if (isPaymentMethod(event.target.value))
                    updateField('method', event.target.value);
                }}
              >
                {PAYMENT_METHODS.map((method) => (
                  <option key={method} value={method}>
                    {method}
                  </option>
                ))}
              </select>
              {fieldError('method')}
            </label>
            <label className="field" htmlFor="collection-salesperson">
              <span className="field-label">
                Salesperson <span className="label-optional">(optional)</span>
              </span>
              <input
                id="collection-salesperson"
                type="text"
                value={values.salesperson}
                maxLength={80}
                placeholder="Name of the salesperson"
                aria-invalid={Boolean(errors.salesperson)}
                aria-describedby={errors.salesperson ? 'collection-salesperson-error' : undefined}
                onChange={(event) => updateField('salesperson', event.target.value)}
              />
              {fieldError('salesperson')}
            </label>
          </div>

          <fieldset
            className="collection-nozzles"
            aria-describedby={
              errors.nozzles ? 'collection-nozzles-error' : 'collection-nozzles-hint'
            }
          >
            <legend className="field-label">
              Nozzles <em>*</em>
            </legend>
            <p className="muted" id="collection-nozzles-hint">
              Select the nozzles handled by this salesperson on either side of the machine.
              Different fuels can be collected together.
            </p>
            {selectedMachine ? (
              <div className="collection-nozzle-grid">
                {selectedMachine.nozzles.map((nozzle) => {
                  const checked = values.nozzles.includes(nozzle.nozzle);
                  return (
                    <label
                      key={nozzle.nozzle}
                      className={`collection-nozzle${checked ? ' is-selected' : ''}`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          updateField(
                            'nozzles',
                            checked
                              ? values.nozzles.filter((name) => name !== nozzle.nozzle)
                              : [...values.nozzles, nozzle.nozzle],
                          )
                        }
                      />
                      <span className="collection-nozzle-copy">
                        <strong>{nozzle.nozzle}</strong>
                        <span className={`fuel-badge ${fuelClassName(nozzle.fuel)}`}>
                          {nozzle.fuel}
                        </span>
                        <span className="cell-sub">{nozzle.tank}</span>
                      </span>
                    </label>
                  );
                })}
              </div>
            ) : (
              <p className="collection-nozzle-placeholder">
                Select a machine to see its nozzles and fuel types.
              </p>
            )}
            {fieldError('nozzles')}
            {selectedMachine && (
              <p className="field-hint">
                {values.nozzles.length} of {selectedMachine.nozzles.length} nozzles selected.
              </p>
            )}
          </fieldset>

          <div className="form-grid form-grid-2">
            <label className="field" htmlFor="collection-amount">
              <span className="field-label">
                Collected amount <em>*</em>
              </span>
              <input
                id="collection-amount"
                type="number"
                inputMode="decimal"
                min="0.01"
                max="999999999.99"
                step="0.01"
                value={values.amount}
                placeholder="0.00"
                aria-invalid={Boolean(errors.amount)}
                aria-describedby={
                  errors.amount ? 'collection-amount-error' : 'collection-amount-hint'
                }
                onChange={(event) => updateField('amount', event.target.value)}
              />
              {fieldError('amount')}
              <span className="field-hint" id="collection-amount-hint">
                One total for the selected nozzles, in the pump's currency.
              </span>
            </label>
            <label className="field" htmlFor="collection-reference">
              <span className="field-label">
                Reference / note <span className="label-optional">(optional)</span>
              </span>
              <input
                id="collection-reference"
                type="text"
                value={values.reference}
                maxLength={160}
                placeholder="Transaction reference, fleet account, or note"
                aria-invalid={Boolean(errors.reference)}
                aria-describedby={errors.reference ? 'collection-reference-error' : undefined}
                onChange={(event) => updateField('reference', event.target.value)}
              />
              {fieldError('reference')}
            </label>
          </div>

          {!machines.length && (
            <p className="form-notice">
              Add nozzle and machine mappings in Tank Master to record collections.
            </p>
          )}
          {feedback && (
            <p className="form-success" role="status">
              {feedback}
            </p>
          )}
          {saveError && (
            <p className="form-notice collection-save-error" role="alert">
              {saveError}
            </p>
          )}
          <div className="form-actions">
            <button className="button button-primary" type="submit" disabled={!machines.length}>
              Save collection
            </button>
            <span className="field-hint">
              Each save records a separate collection with the current time.
            </span>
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
