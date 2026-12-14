import { useState, type FormEvent } from 'react';
import { calculateCapacityLiters, calculateRadiusCm, formatNumber } from '../tank-math';
import type { TankDraft, TankRecord } from '../types';

type TankFormValues = {
  name: string;
  fuel: string;
  diameterCm: string;
  lengthCm: string;
  nozzles: string[];
  machines: string[];
};

type TankFormErrors = Partial<Record<keyof TankFormValues, string>>;

function emptyValues(): TankFormValues {
  return {
    name: '',
    fuel: '',
    diameterCm: '',
    lengthCm: '',
    nozzles: [''],
    machines: [''],
  };
}

function valuesFromTank(tank: TankRecord | null): TankFormValues {
  if (!tank) {
    return emptyValues();
  }

  const rowCount = Math.max(tank.nozzles.length, tank.machines.length, 1);

  return {
    name: tank.name,
    fuel: tank.fuel,
    diameterCm: String(tank.diameterCm),
    lengthCm: String(tank.lengthCm),
    nozzles: Array.from({ length: rowCount }, (_, index) => tank.nozzles[index] ?? ''),
    machines: Array.from({ length: rowCount }, (_, index) => tank.machines[index] ?? ''),
  };
}

function findDuplicate(items: string[]): string | null {
  const seen = new Set<string>();

  for (const item of items) {
    const key = item.toLowerCase();
    if (seen.has(key)) {
      return item;
    }
    seen.add(key);
  }

  return null;
}

type TankFormProps = {
  tanks: TankRecord[];
  editingTank: TankRecord | null;
  onSave: (draft: TankDraft) => Promise<void>;
  onCancelEdit: () => void;
  onDelete: (id: string) => Promise<void>;
};

export function TankForm({ tanks, editingTank, onSave, onCancelEdit, onDelete }: TankFormProps) {
  const [busy, setBusy] = useState(false);
  const [requestError, setRequestError] = useState('');
  const [values, setValues] = useState<TankFormValues>(() => valuesFromTank(editingTank));
  const [errors, setErrors] = useState<TankFormErrors>({});
  const isEditing = editingTank !== null;

  const diameterCm = Number(values.diameterCm);
  const lengthCm = Number(values.lengthCm);
  const hasValidDimensions =
    values.diameterCm.trim() !== '' &&
    values.lengthCm.trim() !== '' &&
    Number.isFinite(diameterCm) &&
    diameterCm > 0 &&
    Number.isFinite(lengthCm) &&
    lengthCm > 0;

  const radiusCm = hasValidDimensions ? calculateRadiusCm(diameterCm) : null;
  const capacityLiters = hasValidDimensions ? calculateCapacityLiters(diameterCm, lengthCm) : null;

  function updateField<K extends keyof TankFormValues>(field: K, value: TankFormValues[K]) {
    setValues((current) => ({ ...current, [field]: value }));
    clearError(field);
  }

  function clearError(field: keyof TankFormValues) {
    setErrors((current) => {
      if (!current[field]) {
        return current;
      }

      const next = { ...current };
      delete next[field];
      return next;
    });
  }

  function updateMapping(index: number, part: 'nozzle' | 'machine', value: string) {
    setValues((current) => {
      if (part === 'nozzle') {
        const nozzles = [...current.nozzles];
        nozzles[index] = value;
        return { ...current, nozzles };
      }

      const machines = [...current.machines];
      machines[index] = value;
      return { ...current, machines };
    });
    clearError('nozzles');
  }

  function addMapping() {
    const nextIndex = values.nozzles.length;
    setValues((current) => ({
      ...current,
      nozzles: [...current.nozzles, ''],
      machines: [...current.machines, ''],
    }));
    clearError('nozzles');

    requestAnimationFrame(() => {
      document.getElementById(`nozzles-${nextIndex}`)?.focus();
    });
  }

  function removeMapping(index: number) {
    setValues((current) => {
      const nozzles = current.nozzles.filter((_, itemIndex) => itemIndex !== index);
      const machines = current.machines.filter((_, itemIndex) => itemIndex !== index);

      return {
        ...current,
        nozzles: nozzles.length > 0 ? nozzles : [''],
        machines: machines.length > 0 ? machines : [''],
      };
    });
    clearError('nozzles');
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setRequestError('');

    const nextErrors: TankFormErrors = {};
    const name = values.name.trim();
    const fuel = values.fuel.trim();
    const rowCount = Math.max(values.nozzles.length, values.machines.length);
    const rows = Array.from({ length: rowCount }, (_, index) => ({
      nozzle: (values.nozzles[index] ?? '').trim(),
      machine: (values.machines[index] ?? '').trim(),
    }));
    const filledRows = rows.filter((row) => row.nozzle || row.machine);
    const currentId = editingTank?.id;

    if (!name) {
      nextErrors.name = 'Tank name is required.';
    } else if (name.length > 60) {
      nextErrors.name = 'Keep the tank name under 60 characters.';
    } else if (
      tanks.some((tank) => tank.id !== currentId && tank.name.toLowerCase() === name.toLowerCase())
    ) {
      nextErrors.name = 'A tank with this name already exists.';
    }

    if (!fuel) {
      nextErrors.fuel = 'Fuel type is required.';
    } else if (fuel.length > 40) {
      nextErrors.fuel = 'Keep the fuel type under 40 characters.';
    }

    if (values.diameterCm.trim() === '') {
      nextErrors.diameterCm = 'Diameter is required.';
    } else if (!Number.isFinite(diameterCm) || diameterCm <= 0) {
      nextErrors.diameterCm = 'Diameter must be greater than 0 cm.';
    } else if (diameterCm > 10_000) {
      nextErrors.diameterCm = 'Diameter must be 10,000 cm or less.';
    }

    if (values.lengthCm.trim() === '') {
      nextErrors.lengthCm = 'Length is required.';
    } else if (!Number.isFinite(lengthCm) || lengthCm <= 0) {
      nextErrors.lengthCm = 'Length must be greater than 0 cm.';
    } else if (lengthCm > 10_000) {
      nextErrors.lengthCm = 'Length must be 10,000 cm or less.';
    }

    if (filledRows.length === 0) {
      nextErrors.nozzles = 'Add at least one nozzle and machine.';
    } else if (filledRows.some((row) => !row.nozzle)) {
      nextErrors.nozzles = 'Enter a nozzle for every machine.';
    } else if (filledRows.some((row) => !row.machine)) {
      nextErrors.nozzles = 'Enter a machine for every nozzle.';
    } else if (filledRows.some((row) => row.nozzle.length > 40)) {
      nextErrors.nozzles = 'Keep nozzle numbers under 40 characters.';
    } else if (filledRows.some((row) => row.machine.length > 40)) {
      nextErrors.nozzles = 'Keep machine numbers under 40 characters.';
    } else {
      const nozzleList = filledRows.map((row) => row.nozzle);
      const duplicate = findDuplicate(nozzleList);

      if (duplicate) {
        nextErrors.nozzles = `Nozzle "${duplicate}" is listed twice.`;
      } else {
        const nozzleOwners = new Map<string, string>();

        for (const tank of tanks) {
          if (tank.id === currentId) {
            continue;
          }

          for (const nozzle of tank.nozzles) {
            nozzleOwners.set(nozzle.toLowerCase(), tank.name);
          }
        }

        const conflict = nozzleList.find((nozzle) => nozzleOwners.has(nozzle.toLowerCase()));

        if (conflict) {
          const owner = nozzleOwners.get(conflict.toLowerCase());
          nextErrors.nozzles = `Nozzle "${conflict}" is already mapped to ${owner}.`;
        }
      }
    }

    setErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    setBusy(true);
    try {
      await onSave({
        name,
        fuel,
        diameterCm,
        lengthCm,
        nozzles: filledRows.map((row) => row.nozzle),
        machines: filledRows.map((row) => row.machine),
      });
    } catch (err) {
      setRequestError(err instanceof Error ? err.message : 'Save failed.');
      return;
    } finally {
      setBusy(false);
    }

    if (!isEditing) {
      setValues(emptyValues());
      setErrors({});
    }
  }

  function handleCancel() {
    setValues(emptyValues());
    setErrors({});
    onCancelEdit();
  }

  async function handleDelete() {
    if (!editingTank) {
      return;
    }

    const confirmed = window.confirm(
      `Delete "${editingTank.name}"? This removes the tank and its nozzle/machine mappings.`,
    );

    if (confirmed) {
      setBusy(true);
      try {
        await onDelete(editingTank.id);
      } catch (err) {
        setRequestError(err instanceof Error ? err.message : 'Delete failed.');
      } finally {
        setBusy(false);
      }
    }
  }

  const mappingError = errors.nozzles;
  const mappingDescribedBy = mappingError ? 'tank-mappings-error' : 'tank-mappings-hint';

  return (
    <section className={`panel tank-form-panel${isEditing ? ' is-editing' : ''}`} id="tank-form">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">{isEditing ? 'Modify record' : 'New record'}</p>
          <h2>{isEditing ? 'Edit tank record' : 'Add a tank'}</h2>
          <p className="muted">
            Each tank carries one fuel type and can have multiple nozzle/machine mappings. Radius
            and capacity are derived from the dimensions in centimetres.
          </p>
        </div>
        {isEditing && <span className="badge badge-accent">Editing</span>}
      </div>

      <form onSubmit={handleSubmit} noValidate>
        {requestError && (
          <p role="alert" className="form-notice">
            {requestError}
          </p>
        )}
        <fieldset className="pending-fields" disabled={busy}>
          <fieldset className="form-section">
            <legend>Tank &amp; fuel</legend>
            <div className="form-grid form-grid-2">
              <label className="field" htmlFor="tank-name">
                <span className="field-label">
                  Tank name <em>*</em>
                </span>
                <input
                  id="tank-name"
                  type="text"
                  value={values.name}
                  placeholder="e.g. Tank 01"
                  autoComplete="off"
                  aria-invalid={Boolean(errors.name)}
                  aria-describedby={errors.name ? 'tank-name-error' : undefined}
                  onChange={(event) => updateField('name', event.target.value)}
                />
                {errors.name && (
                  <span className="field-error" id="tank-name-error" role="alert">
                    {errors.name}
                  </span>
                )}
              </label>

              <label className="field" htmlFor="tank-fuel">
                <span className="field-label">
                  Fuel type <em>*</em>
                </span>
                <input
                  id="tank-fuel"
                  type="text"
                  value={values.fuel}
                  placeholder="e.g. Diesel"
                  autoComplete="off"
                  aria-invalid={Boolean(errors.fuel)}
                  aria-describedby={errors.fuel ? 'tank-fuel-error' : 'tank-fuel-hint'}
                  onChange={(event) => updateField('fuel', event.target.value)}
                />
                {errors.fuel ? (
                  <span className="field-error" id="tank-fuel-error" role="alert">
                    {errors.fuel}
                  </span>
                ) : (
                  <span className="field-hint" id="tank-fuel-hint">
                    Type the fuel name. Each tank carries one fuel.
                  </span>
                )}
              </label>
            </div>
          </fieldset>

          <fieldset className="form-section">
            <legend>Dimensions &amp; capacity</legend>
            <div className="form-grid form-grid-4">
              <label className="field" htmlFor="tank-diameter">
                <span className="field-label">
                  Diameter (cm) <em>*</em>
                </span>
                <input
                  id="tank-diameter"
                  type="number"
                  inputMode="decimal"
                  min="0.01"
                  max="10000"
                  step="0.01"
                  value={values.diameterCm}
                  placeholder="e.g. 215"
                  aria-invalid={Boolean(errors.diameterCm)}
                  aria-describedby={errors.diameterCm ? 'tank-diameter-error' : undefined}
                  onChange={(event) => updateField('diameterCm', event.target.value)}
                />
                {errors.diameterCm && (
                  <span className="field-error" id="tank-diameter-error" role="alert">
                    {errors.diameterCm}
                  </span>
                )}
              </label>

              <label className="field" htmlFor="tank-length">
                <span className="field-label">
                  Length (cm) <em>*</em>
                </span>
                <input
                  id="tank-length"
                  type="number"
                  inputMode="decimal"
                  min="0.01"
                  max="10000"
                  step="0.01"
                  value={values.lengthCm}
                  placeholder="e.g. 600"
                  aria-invalid={Boolean(errors.lengthCm)}
                  aria-describedby={errors.lengthCm ? 'tank-length-error' : undefined}
                  onChange={(event) => updateField('lengthCm', event.target.value)}
                />
                {errors.lengthCm && (
                  <span className="field-error" id="tank-length-error" role="alert">
                    {errors.lengthCm}
                  </span>
                )}
              </label>

              <div className="field">
                <span className="field-label">Radius (cm)</span>
                <output className="computed-value">
                  {radiusCm === null ? '—' : formatNumber(radiusCm)}
                </output>
                <span className="field-hint">Auto: diameter ÷ 2</span>
              </div>

              <div className="field">
                <span className="field-label">Capacity (L)</span>
                <output className="computed-value">
                  {capacityLiters === null ? '—' : formatNumber(capacityLiters)}
                </output>
                <span className="field-hint">Auto: π × r² × length</span>
              </div>
            </div>
          </fieldset>

          <fieldset className="form-section">
            <legend>Nozzle &amp; machine mapping</legend>
            <div
              className="field mapping-field"
              role="group"
              aria-labelledby="tank-mappings-label"
              aria-describedby={mappingDescribedBy}
            >
              <span className="field-label" id="tank-mappings-label">
                Nozzles &amp; machines <em>*</em>
              </span>

              <div className="mapping-header" aria-hidden="true">
                <span>Nozzle</span>
                <span>Machine</span>
                <span />
              </div>

              <div className="mapping-list" id="tank-mappings-list">
                {values.nozzles.map((nozzle, index) => (
                  <div className="mapping-row" key={`mapping-${index}`}>
                    <input
                      id={`nozzles-${index}`}
                      type="text"
                      value={nozzle}
                      placeholder="e.g. N-01"
                      autoComplete="off"
                      aria-label={`Nozzle ${index + 1}`}
                      aria-invalid={Boolean(mappingError)}
                      aria-describedby={mappingDescribedBy}
                      onChange={(event) => updateMapping(index, 'nozzle', event.target.value)}
                    />
                    <input
                      id={`machines-${index}`}
                      type="text"
                      value={values.machines[index] ?? ''}
                      placeholder="e.g. M-01"
                      autoComplete="off"
                      aria-label={`Machine ${index + 1}`}
                      aria-invalid={Boolean(mappingError)}
                      aria-describedby={mappingDescribedBy}
                      onChange={(event) => updateMapping(index, 'machine', event.target.value)}
                    />
                    {values.nozzles.length > 1 && (
                      <button
                        className="button button-remove"
                        type="button"
                        aria-label={`Remove nozzle ${index + 1} and machine ${index + 1}`}
                        onClick={() => removeMapping(index)}
                      >
                        ×
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {mappingError ? (
                <span className="field-error" id="tank-mappings-error" role="alert">
                  {mappingError}
                </span>
              ) : (
                <span className="field-hint" id="tank-mappings-hint">
                  Each row maps one nozzle to one machine.
                </span>
              )}

              <button
                className="button button-small button-add"
                type="button"
                aria-controls="tank-mappings-list"
                onClick={addMapping}
              >
                + Add nozzle
              </button>
            </div>
          </fieldset>

          <div className="form-actions">
            <button className="button button-primary" type="submit">
              {isEditing ? 'Save changes' : 'Add tank'}
            </button>
            {isEditing && (
              <button className="button" type="button" onClick={handleCancel}>
                Cancel
              </button>
            )}
            <span className="form-actions-spacer" />
            {isEditing && (
              <button className="button button-danger" type="button" onClick={handleDelete}>
                Delete tank
              </button>
            )}
          </div>
        </fieldset>
      </form>
    </section>
  );
}
