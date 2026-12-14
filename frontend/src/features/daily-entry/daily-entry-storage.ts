import {
  calculateCapacityLiters,
  calculateDipVolumeLiters,
  roundTo,
} from '../tanks/tank-math';
import { isValidShiftDate } from './daily-entry-utils';
import type {
  DipTestEntry,
  FuelInEntry,
  NozzleEntry,
  OpeningStockEntry,
} from './types';

const NOZZLE_ENTRIES_KEY = 'pump2027.nozzle-entries.v1';
const FUEL_IN_ENTRIES_KEY = 'pump2027.fuel-in-entries.v1';
const DIP_TESTS_KEY = 'pump2027.dip-tests.v1';
const OPENING_STOCKS_KEY = 'pump2027.opening-stocks.v1';

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function toFiniteNumber(value: unknown): number | null {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function parseNozzleEntry(value: unknown): NozzleEntry | null {
  if (typeof value !== 'object' || value === null) {
    return null;
  }

  const record = value as Record<string, unknown>;
  const currentReading = toFiniteNumber(record.currentReading);
  const previousReading = toFiniteNumber(record.previousReading);

  if (
    !isNonEmptyString(record.id) ||
    !isNonEmptyString(record.createdAt) ||
    Number.isNaN(Date.parse(record.createdAt)) ||
    !isNonEmptyString(record.shiftDate) ||
    !isValidShiftDate(record.shiftDate) ||
    !isNonEmptyString(record.tank) ||
    !isNonEmptyString(record.fuel) ||
    !isNonEmptyString(record.nozzle) ||
    currentReading === null ||
    currentReading < 0 ||
    previousReading === null ||
    previousReading < 0 ||
    currentReading < previousReading
  ) {
    return null;
  }

  return {
    id: record.id,
    createdAt: record.createdAt,
    shiftDate: record.shiftDate,
    tank: record.tank.trim(),
    fuel: record.fuel.trim(),
    nozzle: record.nozzle.trim(),
    currentReading,
    previousReading,
    saleQty: roundTo(currentReading - previousReading, 3),
  };
}

function parseDipTestEntry(value: unknown): DipTestEntry | null {
  if (typeof value !== 'object' || value === null) {
    return null;
  }

  const record = value as Record<string, unknown>;
  const diameterCm = toFiniteNumber(record.diameterCm);
  const lengthCm = toFiniteNumber(record.lengthCm);
  const dipCm = toFiniteNumber(record.dipCm);

  if (
    !isNonEmptyString(record.id) ||
    !isNonEmptyString(record.createdAt) ||
    Number.isNaN(Date.parse(record.createdAt)) ||
    !isNonEmptyString(record.shiftDate) ||
    !isValidShiftDate(record.shiftDate) ||
    !isNonEmptyString(record.tank) ||
    !isNonEmptyString(record.fuel) ||
    diameterCm === null ||
    diameterCm <= 0 ||
    diameterCm > 10_000 ||
    lengthCm === null ||
    lengthCm <= 0 ||
    lengthCm > 10_000 ||
    dipCm === null ||
    dipCm < 0 ||
    dipCm > diameterCm
  ) {
    return null;
  }

  const roundedDiameter = roundTo(diameterCm, 2);
  const roundedLength = roundTo(lengthCm, 2);
  const roundedDip = roundTo(dipCm, 2);

  return {
    id: record.id,
    createdAt: record.createdAt,
    shiftDate: record.shiftDate,
    tank: record.tank.trim(),
    fuel: record.fuel.trim(),
    diameterCm: roundedDiameter,
    lengthCm: roundedLength,
    dipCm: roundedDip,
    dipLiters: roundTo(
      calculateDipVolumeLiters(roundedDiameter, roundedLength, roundedDip),
      3,
    ),
    capacityLiters: roundTo(calculateCapacityLiters(roundedDiameter, roundedLength), 3),
  };
}

function parseOpeningStockEntry(value: unknown): OpeningStockEntry | null {
  if (typeof value !== 'object' || value === null) {
    return null;
  }

  const record = value as Record<string, unknown>;
  const qty = toFiniteNumber(record.qty);

  if (
    !isNonEmptyString(record.id) ||
    !isNonEmptyString(record.createdAt) ||
    Number.isNaN(Date.parse(record.createdAt)) ||
    !isNonEmptyString(record.shiftDate) ||
    !isValidShiftDate(record.shiftDate) ||
    !isNonEmptyString(record.tank) ||
    !isNonEmptyString(record.fuel) ||
    qty === null ||
    qty < 0 ||
    qty > 1_000_000_000_000
  ) {
    return null;
  }

  return {
    id: record.id,
    createdAt: record.createdAt,
    shiftDate: record.shiftDate,
    tank: record.tank.trim(),
    fuel: record.fuel.trim(),
    qty: roundTo(qty, 3),
  };
}

function parseFuelInEntry(value: unknown): FuelInEntry | null {
  if (typeof value !== 'object' || value === null) {
    return null;
  }

  const record = value as Record<string, unknown>;
  const qty = toFiniteNumber(record.qty);
  const purpose = record.purpose;

  if (purpose !== 'Purchase' && purpose !== 'Testing') {
    return null;
  }

  const nozzle = typeof record.nozzle === 'string' ? record.nozzle.trim() : '';
  const invoiceNo = typeof record.invoiceNo === 'string' ? record.invoiceNo.trim() : '';

  if (
    !isNonEmptyString(record.id) ||
    !isNonEmptyString(record.createdAt) ||
    Number.isNaN(Date.parse(record.createdAt)) ||
    !isNonEmptyString(record.shiftDate) ||
    !isValidShiftDate(record.shiftDate) ||
    !isNonEmptyString(record.tank) ||
    !isNonEmptyString(record.fuel) ||
    qty === null ||
    qty <= 0 ||
    (purpose === 'Testing' && !nozzle) ||
    (purpose === 'Purchase' && !isNonEmptyString(invoiceNo))
  ) {
    return null;
  }

  return {
    id: record.id,
    createdAt: record.createdAt,
    shiftDate: record.shiftDate,
    tank: record.tank.trim(),
    fuel: record.fuel.trim(),
    qty,
    purpose,
    invoiceNo,
    nozzle: purpose === 'Testing' ? nozzle : '',
  };
}

function loadList<T>(key: string, parse: (value: unknown) => T | null): T[] {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) {
      return [];
    }

    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed
      .map(parse)
      .filter((entry): entry is T => entry !== null);
  } catch {
    return [];
  }
}

function saveList(key: string, entries: unknown[]): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(entries));
  } catch {
    // Storage may be unavailable or full. The UI still works for this session.
  }
}

export function loadNozzleEntries(): NozzleEntry[] {
  const entries = loadList(NOZZLE_ENTRIES_KEY, parseNozzleEntry);
  const unique = new Map<string, NozzleEntry>();

  for (const entry of entries) {
    const key = `${entry.nozzle.toLowerCase()}|${entry.shiftDate}`;
    const existing = unique.get(key);

    if (!existing || entry.createdAt > existing.createdAt) {
      unique.set(key, entry);
    }
  }

  return [...unique.values()];
}

export function saveNozzleEntries(entries: NozzleEntry[]): void {
  saveList(NOZZLE_ENTRIES_KEY, entries);
}

export function loadFuelInEntries(): FuelInEntry[] {
  return loadList(FUEL_IN_ENTRIES_KEY, parseFuelInEntry);
}

export function saveFuelInEntries(entries: FuelInEntry[]): void {
  saveList(FUEL_IN_ENTRIES_KEY, entries);
}

export function loadDipTests(): DipTestEntry[] {
  return loadList(DIP_TESTS_KEY, parseDipTestEntry);
}

export function saveDipTests(entries: DipTestEntry[]): void {
  saveList(DIP_TESTS_KEY, entries);
}

export function loadOpeningStocks(): OpeningStockEntry[] {
  const entries = loadList(OPENING_STOCKS_KEY, parseOpeningStockEntry);
  const unique = new Map<string, OpeningStockEntry>();

  for (const entry of entries) {
    const key = `${entry.tank.toLowerCase()}|${entry.shiftDate}`;
    const existing = unique.get(key);

    if (!existing || entry.createdAt > existing.createdAt) {
      unique.set(key, entry);
    }
  }

  return [...unique.values()];
}

export function saveOpeningStocks(entries: OpeningStockEntry[]): void {
  saveList(OPENING_STOCKS_KEY, entries);
}
