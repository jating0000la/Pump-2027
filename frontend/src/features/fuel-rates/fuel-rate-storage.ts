import type { FuelRateRecord } from './types';

const STORAGE_KEY = 'pump2027.fuel-rates.v1';

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

export function isValidShiftDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function parseRate(value: unknown): FuelRateRecord | null {
  if (typeof value !== 'object' || value === null) {
    return null;
  }

  const record = value as Record<string, unknown>;
  const ratePerLiter = Number(record.ratePerLiter);

  if (
    !isNonEmptyString(record.id) ||
    !isNonEmptyString(record.shiftDate) ||
    !isValidShiftDate(record.shiftDate) ||
    !isNonEmptyString(record.fuelName) ||
    !Number.isFinite(ratePerLiter) ||
    ratePerLiter <= 0 ||
    !isNonEmptyString(record.createdAt) ||
    Number.isNaN(Date.parse(record.createdAt))
  ) {
    return null;
  }

  return {
    id: record.id,
    shiftDate: record.shiftDate,
    fuelName: record.fuelName.trim(),
    ratePerLiter,
    createdAt: record.createdAt,
  };
}

export function loadFuelRates(): FuelRateRecord[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return [];
    }

    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }

    const uniqueRates = new Map<string, FuelRateRecord>();

    for (const entry of parsed) {
      const rate = parseRate(entry);
      if (!rate) {
        continue;
      }

      const key = `${rate.fuelName.toLowerCase()}|${rate.shiftDate}`;
      const existing = uniqueRates.get(key);

      if (!existing || rate.createdAt > existing.createdAt) {
        uniqueRates.set(key, rate);
      }
    }

    return [...uniqueRates.values()];
  } catch {
    return [];
  }
}

export function saveFuelRates(rates: FuelRateRecord[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(rates));
  } catch {
    // Storage may be unavailable or full. The UI still works for this session.
  }
}
