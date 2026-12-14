import { loadTanks } from '../tanks/tank-storage';
import type { FuelRateRecord } from './types';

export function formatRate(ratePerLiter: number): string {
  return new Intl.NumberFormat(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(ratePerLiter);
}

export function formatShiftDate(value: string): string {
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day);

  if (Number.isNaN(date.getTime())) {
    return '—';
  }

  return date.toLocaleDateString(undefined, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatCreatedAt(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return '—';
  }

  return date.toLocaleString(undefined, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function todayIsoDate(): string {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}

export function loadTankFuelNames(): string[] {
  const names = new Map<string, string>();

  for (const tank of loadTanks()) {
    const fuelName = tank.fuel.trim();
    const key = fuelName.toLowerCase();

    if (fuelName && !names.has(key)) {
      names.set(key, fuelName);
    }
  }

  return [...names.values()].sort((a, b) => a.localeCompare(b));
}

export function compareRateRecency(a: FuelRateRecord, b: FuelRateRecord): number {
  if (a.shiftDate !== b.shiftDate) {
    return a.shiftDate.localeCompare(b.shiftDate);
  }

  return a.createdAt.localeCompare(b.createdAt);
}

export function getLatestRates(rates: FuelRateRecord[]): Map<string, FuelRateRecord> {
  const latest = new Map<string, FuelRateRecord>();

  for (const rate of rates) {
    const key = rate.fuelName.toLowerCase();
    const current = latest.get(key);

    if (!current || compareRateRecency(rate, current) > 0) {
      latest.set(key, rate);
    }
  }

  return latest;
}

export function findRateForShift(
  rates: FuelRateRecord[],
  fuelName: string,
  shiftDate: string,
): FuelRateRecord | null {
  const key = fuelName.toLowerCase();

  return (
    rates.find(
      (rate) => rate.fuelName.toLowerCase() === key && rate.shiftDate === shiftDate,
    ) ?? null
  );
}

export function getDisplayFuelNames(
  tankFuelNames: string[],
  rates: FuelRateRecord[],
): string[] {
  const names = new Map<string, string>();

  for (const fuelName of tankFuelNames) {
    names.set(fuelName.toLowerCase(), fuelName);
  }

  for (const rate of rates) {
    const key = rate.fuelName.toLowerCase();
    if (!names.has(key)) {
      names.set(key, rate.fuelName);
    }
  }

  return [...names.values()].sort((a, b) => a.localeCompare(b));
}
