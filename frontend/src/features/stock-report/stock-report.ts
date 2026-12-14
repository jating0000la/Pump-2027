import { roundTo } from '../tanks/tank-math';
import type { TankRecord } from '../tanks/types';
import type {
  DipTestEntry,
  FuelInEntry,
  NozzleEntry,
  OpeningStockEntry,
} from '../daily-entry/types';
import type { FuelRateRecord } from '../fuel-rates/types';

export type StockReportRow = {
  shiftDate: string;
  tank: string;
  fuel: string;
  capacityLiters: number;
  openingStock: number;
  receivedQty: number;
  testingQty: number;
  salesQty: number;
  /** Nozzle sales − testing. */
  actualSales: number;
  /** Opening + received + testing − nozzle sales. */
  closingStock: number;
  lastDipCm: number | null;
  lastDipDate: string | null;
  dipLiters: number | null;
  /** Closing stock − dip litres. Positive means the book stock is higher. */
  difference: number | null;
  ratePerLiter: number | null;
  /** Actual sales × rate. Null when the rate is unavailable. */
  grossAmount: number | null;
};

export type StockReportTotals = {
  openingStock: number;
  receivedQty: number;
  testingQty: number;
  salesQty: number;
  actualSales: number;
  closingStock: number;
  dipLiters: number;
  difference: number;
  grossAmount: number;
  /** Tanks in the report, including tanks with no entries for the date. */
  tankCount: number;
  /** Tanks with a dip on the report date. */
  dipCount: number;};

export type StockReport = {
  rows: StockReportRow[];
  totals: StockReportTotals;
};

type BuildStockReportArgs = {
  shiftDate: string;
  tanks: TankRecord[];
  nozzleEntries: NozzleEntry[];
  fuelInEntries: FuelInEntry[];
  dipTests: DipTestEntry[];
  openingStocks: OpeningStockEntry[];
  fuelRates: FuelRateRecord[];
};

function sameText(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

function laterRate(a: FuelRateRecord, b: FuelRateRecord): boolean {
  if (a.shiftDate !== b.shiftDate) {
    return a.shiftDate > b.shiftDate;
  }

  return a.createdAt > b.createdAt;
}

function laterDip(a: DipTestEntry, b: DipTestEntry): boolean {
  if (a.shiftDate !== b.shiftDate) {
    return a.shiftDate > b.shiftDate;
  }

  return a.createdAt > b.createdAt;
}

/** Latest rate for the fuel that was effective on the report date. */
function findRate(
  fuelRates: FuelRateRecord[],
  fuel: string,
  shiftDate: string,
): FuelRateRecord | null {
  let latest: FuelRateRecord | null = null;

  for (const rate of fuelRates) {
    if (!sameText(rate.fuelName, fuel) || rate.shiftDate > shiftDate) {
      continue;
    }

    if (!latest || laterRate(rate, latest)) {
      latest = rate;
    }
  }

  return latest;
}

/** Latest dip recorded for the tank on the report date. */
function findLastDip(
  dipTests: DipTestEntry[],
  tank: string,
  shiftDate: string,
): DipTestEntry | null {
  let latest: DipTestEntry | null = null;

  for (const dip of dipTests) {
    if (!sameText(dip.tank, tank) || dip.shiftDate !== shiftDate) {
      continue;
    }

    if (!latest || laterDip(dip, latest)) {
      latest = dip;
    }
  }

  return latest;
}

function sumQty(entries: Array<{ qty: number }>): number {
  return roundTo(
    entries.reduce((total, entry) => total + entry.qty, 0),
    3,
  );
}

/** Carry daily book balances forward from the tank's earliest opening entry. */
function calculateOpeningStock(
  tank: string,
  shiftDate: string,
  openingStocks: OpeningStockEntry[],
  fuelInEntries: FuelInEntry[],
  nozzleEntries: NozzleEntry[],
): number {
  const initial = openingStocks
    .filter((entry) => sameText(entry.tank, tank) && entry.shiftDate <= shiftDate)
    .sort(
      (a, b) =>
        a.shiftDate.localeCompare(b.shiftDate) || b.createdAt.localeCompare(a.createdAt),
    )[0];
  const startDate = initial?.shiftDate ?? '';
  const movements = new Map<
    string,
    { receivedQty: number; testingQty: number; salesQty: number }
  >();

  function movementFor(date: string) {
    let movement = movements.get(date);
    if (!movement) {
      movement = { receivedQty: 0, testingQty: 0, salesQty: 0 };
      movements.set(date, movement);
    }
    return movement;
  }

  for (const entry of fuelInEntries) {
    if (
      !sameText(entry.tank, tank) ||
      entry.shiftDate < startDate ||
      entry.shiftDate >= shiftDate
    ) {
      continue;
    }

    const movement = movementFor(entry.shiftDate);
    if (entry.purpose === 'Purchase') {
      movement.receivedQty += entry.qty;
    } else {
      movement.testingQty += entry.qty;
    }
  }

  for (const entry of nozzleEntries) {
    if (
      sameText(entry.tank, tank) &&
      entry.shiftDate >= startDate &&
      entry.shiftDate < shiftDate
    ) {
      movementFor(entry.shiftDate).salesQty += entry.saleQty;
    }
  }

  let balance = roundTo(initial?.qty ?? 0, 3);
  const days = [...movements.entries()].sort(([a], [b]) => a.localeCompare(b));

  for (const [, movement] of days) {
    balance = roundTo(
      balance +
        roundTo(movement.receivedQty, 3) +
        roundTo(movement.testingQty, 3) -
        roundTo(movement.salesQty, 3),
      3,
    );
  }

  return balance;
}

/**
 * Build the tank-wise stock reconciliation for a shift date.
 *
 * - The earliest opening stock entry sets the tank's starting balance.
 * - Each later opening stock is the previous day's calculated closing stock,
 *   including across dates with no movements. Later manual openings do not reset it.
 * - Received quantity counts Fuel In purchases.
 * - Testing counts Fuel In testing draws.
 * - Sales comes from nozzle readings.
 * - Actual sales = nozzle sales − testing.
 * - Closing stock = opening + received + testing − nozzle sales.
 * - Difference compares the book closing stock with the measured dip litres.
 */
export function buildStockReport({
  shiftDate,
  tanks,
  nozzleEntries,
  fuelInEntries,
  dipTests,
  openingStocks,
  fuelRates,
}: BuildStockReportArgs): StockReport {
  const rows: StockReportRow[] = [...tanks]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((tank) => {
      const openingStock = calculateOpeningStock(
        tank.name,
        shiftDate,
        openingStocks,
        fuelInEntries,
        nozzleEntries,
      );

      const receivedQty = sumQty(
        fuelInEntries.filter(
          (entry) =>
            entry.shiftDate === shiftDate &&
            entry.purpose === 'Purchase' &&
            sameText(entry.tank, tank.name),
        ),
      );
      const testingQty = sumQty(
        fuelInEntries.filter(
          (entry) =>
            entry.shiftDate === shiftDate &&
            entry.purpose === 'Testing' &&
            sameText(entry.tank, tank.name),
        ),
      );
      const salesQty = roundTo(
        nozzleEntries
          .filter(
            (entry) =>
              entry.shiftDate === shiftDate && sameText(entry.tank, tank.name),
          )
          .reduce((total, entry) => total + entry.saleQty, 0),
        3,
      );

      const lastDip = findLastDip(dipTests, tank.name, shiftDate);
      const dipLiters = lastDip ? roundTo(lastDip.dipLiters, 3) : null;
      const lastDipCm = lastDip ? roundTo(lastDip.dipCm, 2) : null;
      const lastDipDate = lastDip?.shiftDate ?? null;
      const rate = findRate(fuelRates, tank.fuel, shiftDate);
      const ratePerLiter = rate ? rate.ratePerLiter : null;

      const closingStock = roundTo(
        openingStock + receivedQty + testingQty - salesQty,
        3,
      );
      const actualSales = roundTo(salesQty - testingQty, 3);
      const difference =
        dipLiters === null ? null : roundTo(closingStock - dipLiters, 3);
      const grossAmount =
        ratePerLiter === null
          ? null
          : roundTo(actualSales * ratePerLiter, 2);

      return {
        shiftDate,
        tank: tank.name,
        fuel: tank.fuel,
        capacityLiters: tank.capacityLiters,
        openingStock,
        receivedQty,
        testingQty,
        salesQty,
        actualSales,
        closingStock,
        lastDipCm,
        lastDipDate,
        dipLiters,
        difference,
        ratePerLiter,
        grossAmount,
      };
    });

  const totals = rows.reduce<StockReportTotals>(
    (accumulator, row) => ({
      openingStock: roundTo(accumulator.openingStock + row.openingStock, 3),
      receivedQty: roundTo(accumulator.receivedQty + row.receivedQty, 3),
      testingQty: roundTo(accumulator.testingQty + row.testingQty, 3),
      salesQty: roundTo(accumulator.salesQty + row.salesQty, 3),
      actualSales: roundTo(
        accumulator.actualSales + row.actualSales,
        3,
      ),
      closingStock: roundTo(accumulator.closingStock + row.closingStock, 3),
      dipLiters: roundTo(accumulator.dipLiters + (row.dipLiters ?? 0), 3),
      difference: roundTo(accumulator.difference + (row.difference ?? 0), 3),
      grossAmount: roundTo(accumulator.grossAmount + (row.grossAmount ?? 0), 2),
      tankCount: accumulator.tankCount + 1,
      dipCount: accumulator.dipCount + (row.dipLiters === null ? 0 : 1),
    }),
    {
      openingStock: 0,
      receivedQty: 0,
      testingQty: 0,
      salesQty: 0,
      actualSales: 0,
      closingStock: 0,
      dipLiters: 0,
      difference: 0,
      grossAmount: 0,
      tankCount: 0,
      dipCount: 0,
    },
  );

  return { rows, totals };
}
