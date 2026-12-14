import { calculateCapacityLiters, calculateRadiusCm, roundTo } from './tank-math';
import type { TankRecord } from './types';

const STORAGE_KEY = 'pump2027.tank-master.v1';

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function toStringList(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.map((entry) => (typeof entry === 'string' ? entry.trim() : ''));
}

function parseMappings(
  record: Record<string, unknown>,
): { nozzles: string[]; machines: string[] } | null {
  const nozzles = toStringList(record.nozzles);
  const machines = toStringList(record.machines);

  if (nozzles.length === 0 && isNonEmptyString(record.nozzle)) {
    nozzles.push(record.nozzle.trim());
  }

  if (machines.length === 0 && isNonEmptyString(record.machineNo)) {
    machines.push(record.machineNo.trim());
  }

  const rowCount = Math.max(nozzles.length, machines.length);
  const seenNozzles = new Set<string>();
  const pairs: { nozzle: string; machine: string }[] = [];

  for (let index = 0; index < rowCount; index += 1) {
    const nozzle = nozzles[index] ?? '';
    const machine = machines[index] ?? '';

    if (!nozzle || !machine) {
      continue;
    }

    const key = nozzle.toLowerCase();
    if (seenNozzles.has(key)) {
      continue;
    }

    seenNozzles.add(key);
    pairs.push({ nozzle, machine });
  }

  if (pairs.length === 0) {
    return null;
  }

  return {
    nozzles: pairs.map((pair) => pair.nozzle),
    machines: pairs.map((pair) => pair.machine),
  };
}

function parseTank(value: unknown): TankRecord | null {
  if (typeof value !== 'object' || value === null) {
    return null;
  }

  const record = value as Record<string, unknown>;
  const diameterCm = Number(record.diameterCm);
  const lengthCm = Number(record.lengthCm);
  const mappings = parseMappings(record);

  if (
    !isNonEmptyString(record.id) ||
    !isNonEmptyString(record.name) ||
    !mappings ||
    !isNonEmptyString(record.fuel) ||
    !Number.isFinite(diameterCm) ||
    diameterCm <= 0 ||
    !Number.isFinite(lengthCm) ||
    lengthCm <= 0
  ) {
    return null;
  }

  const now = new Date().toISOString();
  const createdAt =
    typeof record.createdAt === 'string' && !Number.isNaN(Date.parse(record.createdAt))
      ? record.createdAt
      : now;
  const updatedAt =
    typeof record.updatedAt === 'string' && !Number.isNaN(Date.parse(record.updatedAt))
      ? record.updatedAt
      : createdAt;

  return {
    id: record.id,
    name: record.name.trim(),
    fuel: record.fuel.trim(),
    diameterCm,
    lengthCm,
    radiusCm: roundTo(calculateRadiusCm(diameterCm)),
    capacityLiters: roundTo(calculateCapacityLiters(diameterCm, lengthCm)),
    nozzles: mappings.nozzles,
    machines: mappings.machines,
    createdAt,
    updatedAt,
  };
}

export function loadTanks(): TankRecord[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return [];
    }

    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed
      .map(parseTank)
      .filter((tank): tank is TankRecord => tank !== null);
  } catch {
    return [];
  }
}

export function saveTanks(tanks: TankRecord[]): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(tanks));
  } catch {
    // Storage may be unavailable or full. The UI still works for this session.
  }
}
