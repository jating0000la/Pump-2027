import type { FuelInEntry, NozzleEntry } from '../daily-entry/types';
import { getLatestRates } from '../fuel-rates/fuel-rate-utils';
import type { FuelRateRecord } from '../fuel-rates/types';
import { roundTo } from '../tanks/tank-math';
import type { TankRecord } from '../tanks/types';
import { buildCollectionMachines, collectionTotals } from './payment-collection-utils';
import { PAYMENT_METHODS, type PaymentCollection, type PaymentMethod } from './types';

type ReportAmounts = {
  salesQty: number;
  testingQty: number;
  actualSales: number;
  grossAmount: number | null;
  byMethod: Record<PaymentMethod, number>;
  totalCollected: number;
  pendingBalance: number | null;
};

export type MachineCollectionReportRow = ReportAmounts & {
  /** Null identifies sales whose nozzle has no unique machine mapping. */
  machine: string | null;
  nozzles: string[];
  fuelRates: Array<{ fuel: string; ratePerLiter: number | null }>;
  missingRateFuels: string[];
};

export type MachineCollectionReport = {
  rows: MachineCollectionReportRow[];
  totals: ReportAmounts;
};

type ReportInput = {
  shiftDate: string;
  tanks: TankRecord[];
  nozzleEntries: NozzleEntry[];
  fuelInEntries: FuelInEntry[];
  fuelRates: FuelRateRecord[];
  collections: PaymentCollection[];
};

type WorkingRow = {
  machine: string | null;
  nozzles: Set<string>;
  salesQty: number;
  testingQty: number;
  fuelQuantities: Map<string, { fuel: string; qty: number }>;
  collections: PaymentCollection[];
};

function key(value: string): string {
  return value.trim().toLowerCase();
}

/** Value net nozzle sales at each fuel's effective rate, then subtract collections once. */
export function buildMachineCollectionReport({
  shiftDate,
  tanks,
  nozzleEntries,
  fuelInEntries,
  fuelRates,
  collections,
}: ReportInput): MachineCollectionReport {
  const workingRows = new Map<string | null, WorkingRow>();
  const nozzleMachines = new Map<string, string | null>();

  function rowFor(machine: string | null): WorkingRow {
    const rowKey = machine === null ? null : key(machine);
    let row = workingRows.get(rowKey);
    if (!row) {
      row = {
        machine,
        nozzles: new Set(),
        salesQty: 0,
        testingQty: 0,
        fuelQuantities: new Map(),
        collections: [],
      };
      workingRows.set(rowKey, row);
    }
    return row;
  }

  for (const machine of buildCollectionMachines(tanks)) {
    const row = rowFor(machine.machine);
    for (const nozzle of machine.nozzles) {
      const nozzleKey = key(nozzle.nozzle);
      const previous = nozzleMachines.get(nozzleKey);
      nozzleMachines.set(
        nozzleKey,
        previous === undefined || previous === machine.machine ? machine.machine : null,
      );
      row.nozzles.add(nozzle.nozzle);
      if (!row.fuelQuantities.has(key(nozzle.fuel))) {
        row.fuelQuantities.set(key(nozzle.fuel), { fuel: nozzle.fuel, qty: 0 });
      }
    }
  }

  function addQuantity(
    nozzle: string,
    fuel: string,
    qty: number,
    kind: 'sales' | 'testing',
    machine?: string,
  ) {
    const row = rowFor(machine || nozzleMachines.get(key(nozzle)) || null);
    row.nozzles.add(nozzle.trim());
    if (kind === 'sales') row.salesQty += qty;
    else row.testingQty += qty;
    const fuelKey = key(fuel);
    const quantity = row.fuelQuantities.get(fuelKey) ?? { fuel: fuel.trim(), qty: 0 };
    quantity.qty += kind === 'sales' ? qty : -qty;
    row.fuelQuantities.set(fuelKey, quantity);
  }

  for (const entry of nozzleEntries) {
    if (entry.shiftDate === shiftDate)
      addQuantity(entry.nozzle, entry.fuel, entry.saleQty, 'sales', entry.machine);
  }
  for (const entry of fuelInEntries) {
    if (entry.shiftDate === shiftDate && entry.purpose === 'Testing') {
      addQuantity(entry.nozzle, entry.fuel, entry.qty, 'testing', entry.machine);
    }
  }
  for (const collection of collections) {
    if (collection.shiftDate === shiftDate) {
      const row = rowFor(collection.machine);
      row.collections.push(collection);
      for (const nozzle of collection.nozzles) {
        row.nozzles.add(nozzle.nozzle);
        if (!row.fuelQuantities.has(key(nozzle.fuel))) {
          row.fuelQuantities.set(key(nozzle.fuel), { fuel: nozzle.fuel, qty: 0 });
        }
      }
    }
  }

  const rates = getLatestRates(fuelRates.filter((rate) => rate.shiftDate <= shiftDate));
  const rows = [...workingRows.values()]
    .sort((a, b) =>
      a.machine === null
        ? 1
        : b.machine === null
          ? -1
          : a.machine.localeCompare(b.machine, undefined, { numeric: true }),
    )
    .map<MachineCollectionReportRow>((row) => {
      let salesCents = 0;
      const missingRateFuels: string[] = [];
      for (const [fuelKey, quantity] of row.fuelQuantities) {
        const qty = roundTo(quantity.qty, 3);
        if (qty === 0) continue;
        const rate = rates.get(fuelKey);
        if (!rate) {
          missingRateFuels.push(quantity.fuel);
        } else {
          salesCents += Math.round(roundTo(qty * rate.ratePerLiter, 2) * 100);
        }
      }
      const collected = collectionTotals(row.collections);
      const salesQty = roundTo(row.salesQty, 3);
      const testingQty = roundTo(row.testingQty, 3);
      const grossAmount = missingRateFuels.length ? null : salesCents / 100;
      return {
        machine: row.machine,
        nozzles: [...row.nozzles].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })),
        fuelRates: [...row.fuelQuantities.entries()]
          .map(([fuelKey, quantity]) => ({
            fuel: quantity.fuel,
            ratePerLiter: rates.get(fuelKey)?.ratePerLiter ?? null,
          }))
          .sort((a, b) => a.fuel.localeCompare(b.fuel)),
        missingRateFuels,
        salesQty,
        testingQty,
        actualSales: roundTo(salesQty - testingQty, 3),
        grossAmount,
        byMethod: collected.byMethod,
        totalCollected: collected.amount,
        pendingBalance: grossAmount === null ? null : roundTo(grossAmount - collected.amount, 2),
      };
    });

  const totals = rows.reduce<ReportAmounts>(
    (total, row) => ({
      salesQty: roundTo(total.salesQty + row.salesQty, 3),
      testingQty: roundTo(total.testingQty + row.testingQty, 3),
      actualSales: roundTo(total.actualSales + row.actualSales, 3),
      grossAmount:
        total.grossAmount === null || row.grossAmount === null
          ? null
          : roundTo(total.grossAmount + row.grossAmount, 2),
      byMethod: Object.fromEntries(
        PAYMENT_METHODS.map((method) => [
          method,
          roundTo(total.byMethod[method] + row.byMethod[method], 2),
        ]),
      ) as Record<PaymentMethod, number>,
      totalCollected: roundTo(total.totalCollected + row.totalCollected, 2),
      pendingBalance:
        total.pendingBalance === null || row.pendingBalance === null
          ? null
          : roundTo(total.pendingBalance + row.pendingBalance, 2),
    }),
    {
      salesQty: 0,
      testingQty: 0,
      actualSales: 0,
      grossAmount: 0,
      byMethod: { Cash: 0, UPI: 0, Fleet: 0, 'Bank Transfer': 0, Other: 0 },
      totalCollected: 0,
      pendingBalance: 0,
    },
  );

  return { rows, totals };
}
