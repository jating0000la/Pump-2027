import { formatNumber, roundTo } from '../tanks/tank-math';
import type {
  DipTestEntry,
  FuelInEntry,
  NozzleEntry,
  OpeningStockEntry,
} from './types';

export function isValidShiftDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const [yearPart = '', monthPart = '', dayPart = ''] = value.split('-');
  const year = Number(yearPart);
  const month = Number(monthPart);
  const day = Number(dayPart);
  const date = new Date(Date.UTC(year, month - 1, day));

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export function todayIsoDate(): string {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}

export function formatShiftDate(value: string): string {
  const [yearPart = '', monthPart = '', dayPart = ''] = value.split('-');
  const date = new Date(Number(yearPart), Number(monthPart) - 1, Number(dayPart));

  if (Number.isNaN(date.getTime())) {
    return '—';
  }

  return date.toLocaleDateString(undefined, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatTimestamp(value: string): string {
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

export function formatReading(value: number): string {
  return formatNumber(value, 3);
}

export function formatQty(value: number): string {
  return formatNumber(value, 3);
}

export function formatDipCm(value: number): string {
  return formatNumber(value, 2);
}

export function formatPercent(value: number): string {
  return `${formatNumber(value, 1)}%`;
}

export function findNozzleEntry(
  entries: NozzleEntry[],
  nozzle: string,
  shiftDate: string,
): NozzleEntry | null {
  const key = nozzle.trim().toLowerCase();

  return (
    entries.find(
      (entry) => entry.nozzle.toLowerCase() === key && entry.shiftDate === shiftDate,
    ) ?? null
  );
}

/** Latest reading recorded before the given shift date, or zero for a new nozzle. */
export function getPreviousReading(
  entries: NozzleEntry[],
  nozzle: string,
  shiftDate: string,
): number {
  const key = nozzle.trim().toLowerCase();
  let latest: NozzleEntry | null = null;

  for (const entry of entries) {
    if (entry.nozzle.toLowerCase() !== key || entry.shiftDate >= shiftDate) {
      continue;
    }

    if (
      !latest ||
      entry.shiftDate > latest.shiftDate ||
      (entry.shiftDate === latest.shiftDate && entry.createdAt > latest.createdAt)
    ) {
      latest = entry;
    }
  }

  return latest?.currentReading ?? 0;
}

export function calculateSaleQty(currentReading: number, previousReading: number): number {
  return roundTo(currentReading - previousReading, 3);
}

export function compareNozzleEntries(a: NozzleEntry, b: NozzleEntry): number {
  if (a.shiftDate !== b.shiftDate) {
    return a.shiftDate.localeCompare(b.shiftDate);
  }

  return a.createdAt.localeCompare(b.createdAt);
}

export function compareFuelInEntries(a: FuelInEntry, b: FuelInEntry): number {
  if (a.shiftDate !== b.shiftDate) {
    return a.shiftDate.localeCompare(b.shiftDate);
  }

  return a.createdAt.localeCompare(b.createdAt);
}

export function compareDipTestEntries(a: DipTestEntry, b: DipTestEntry): number {
  if (a.shiftDate !== b.shiftDate) {
    return a.shiftDate.localeCompare(b.shiftDate);
  }

  return a.createdAt.localeCompare(b.createdAt);
}

export function findOpeningStock(
  entries: OpeningStockEntry[],
  tank: string,
  shiftDate: string,
): OpeningStockEntry | null {
  const key = tank.trim().toLowerCase();

  return (
    entries.find(
      (entry) => entry.tank.toLowerCase() === key && entry.shiftDate === shiftDate,
    ) ?? null
  );
}

export function compareOpeningStockEntries(
  a: OpeningStockEntry,
  b: OpeningStockEntry,
): number {
  if (a.shiftDate !== b.shiftDate) {
    return a.shiftDate.localeCompare(b.shiftDate);
  }

  return a.createdAt.localeCompare(b.createdAt);
}
