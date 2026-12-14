import { describe, expect, it } from 'vitest';
import type { FuelInEntry, NozzleEntry } from '../daily-entry/types';
import type { FuelRateRecord } from '../fuel-rates/types';
import type { TankRecord } from '../tanks/types';
import { buildStockReport } from '../stock-report/stock-report';
import { buildMachineCollectionReport } from './payment-collection-report';
import type { PaymentCollection, PaymentMethod } from './types';

const shiftDate = '2026-12-14';

function tank(fuel: string, nozzles: string[], machines: string[]): TankRecord {
  return {
    id: fuel,
    name: `${fuel} tank`,
    fuel,
    nozzles,
    machines,
    diameterCm: 200,
    lengthCm: 500,
    radiusCm: 100,
    capacityLiters: 15707.96,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  };
}

const tanks = [
  tank('Diesel', ['D1', 'D2', 'D3'], ['M1', 'M1', 'M3']),
  tank('Petrol', ['P1', 'P2'], ['M1', 'M2']),
  tank('Premium Petrol', ['X1'], ['M1']),
];

function rate(
  fuelName: string,
  ratePerLiter: number,
  date = '2026-12-10',
  time = '08:00',
): FuelRateRecord {
  return {
    id: `${fuelName}-${date}-${time}`,
    fuelName,
    ratePerLiter,
    shiftDate: date,
    createdAt: `${date}T${time}:00.000Z`,
  };
}

function sale(nozzle: string, fuel: string, saleQty: number, date = shiftDate): NozzleEntry {
  return {
    id: `${nozzle}-${date}`,
    shiftDate: date,
    createdAt: `${date}T18:00:00.000Z`,
    nozzle,
    fuel,
    tank: `${fuel} tank`,
    currentReading: saleQty,
    previousReading: 0,
    saleQty,
  };
}

function testing(nozzle: string, fuel: string, qty: number, date = shiftDate): FuelInEntry {
  return {
    id: `${nozzle}-${date}`,
    shiftDate: date,
    createdAt: `${date}T12:00:00.000Z`,
    nozzle,
    fuel,
    tank: `${fuel} tank`,
    qty,
    purpose: 'Testing',
    invoiceNo: '',
  };
}

function payment(
  machine: string,
  method: PaymentMethod,
  amount: number,
  date = shiftDate,
): PaymentCollection {
  return {
    id: `${machine}-${method}-${amount}-${date}`,
    shiftDate: date,
    createdAt: '2026-12-14T12:00:00.000Z',
    machine,
    method,
    amount,
    salesperson: '',
    reference: '',
    nozzles: [
      { nozzle: 'D1', tank: 'Diesel tank', fuel: 'Diesel' },
      { nozzle: 'P1', tank: 'Petrol tank', fuel: 'Petrol' },
    ],
  };
}

function report(data: Partial<Parameters<typeof buildMachineCollectionReport>[0]> = {}) {
  return buildMachineCollectionReport({
    shiftDate,
    tanks,
    nozzleEntries: [],
    fuelInEntries: [],
    collections: [],
    fuelRates: [rate('Diesel', 90), rate('Petrol', 100), rate('Premium Petrol', 110)],
    ...data,
  });
}

describe('machine collection report', () => {
  it('uses historical machine snapshots after a nozzle is remapped', () => {
    const result = report({
      nozzleEntries: [{ ...sale('D1', 'Diesel', 100), machine: 'Historical M' }],
      fuelInEntries: [{ ...testing('D1', 'Diesel', 5), machine: 'Historical M' }],
    });
    expect(result.rows.find((row) => row.machine === 'Historical M')).toMatchObject({
      salesQty: 100,
      testingQty: 5,
      actualSales: 95,
      grossAmount: 8550,
    });
    expect(result.rows.find((row) => row.machine === 'M1')).toMatchObject({
      salesQty: 0,
      testingQty: 0,
    });
  });
  it('prices four mixed-fuel nozzles separately and subtracts testing from sales litres', () => {
    const result = report({
      nozzleEntries: [
        sale('D1', 'Diesel', 100),
        sale('D2', 'Diesel', 50),
        sale('P1', 'Petrol', 80),
        sale('X1', 'Premium Petrol', 20),
      ],
      fuelInEntries: [testing('D1', 'Diesel', 5)],
    });
    expect(result.rows[0]).toMatchObject({
      machine: 'M1',
      salesQty: 250,
      testingQty: 5,
      actualSales: 245,
      grossAmount: 23250,
      totalCollected: 0,
      pendingBalance: 23250,
    });
    expect(result.rows[0].nozzles).toEqual(['D1', 'D2', 'P1', 'X1']);
    expect(result.rows[0].fuelRates).toEqual([
      { fuel: 'Diesel', ratePerLiter: 90 },
      { fuel: 'Petrol', ratePerLiter: 100 },
      { fuel: 'Premium Petrol', ratePerLiter: 110 },
    ]);
  });

  it('sums all five collection methods and repeated handovers once per receipt', () => {
    const result = report({
      nozzleEntries: [
        sale('D1', 'Diesel', 100),
        sale('D2', 'Diesel', 50),
        sale('P1', 'Petrol', 80),
        sale('X1', 'Premium Petrol', 20),
        sale('P2', 'Petrol', 10),
      ],
      fuelInEntries: [testing('D1', 'Diesel', 5)],
      collections: [
        payment('M1', 'Cash', 10000),
        payment('M1', 'Cash', 5000),
        payment('M1', 'UPI', 3000),
        payment('M1', 'Fleet', 2000),
        payment('M1', 'Bank Transfer', 1000),
        payment('M1', 'Other', 500),
        payment('M2', 'Cash', 200),
      ],
    });
    expect(result.rows[0]).toMatchObject({
      byMethod: { Cash: 15000, UPI: 3000, Fleet: 2000, 'Bank Transfer': 1000, Other: 500 },
      salesQty: 250,
      testingQty: 5,
      actualSales: 245,
      grossAmount: 23250,
      totalCollected: 21500,
      pendingBalance: 1750,
    });
    expect(result.rows[1]).toMatchObject({
      machine: 'M2',
      salesQty: 10,
      testingQty: 0,
      actualSales: 10,
      grossAmount: 1000,
      totalCollected: 200,
      pendingBalance: 800,
    });
    expect(result.totals).toEqual({
      salesQty: 260,
      testingQty: 5,
      actualSales: 255,
      grossAmount: 24250,
      totalCollected: 21700,
      pendingBalance: 2550,
      byMethod: { Cash: 15200, UPI: 3000, Fleet: 2000, 'Bank Transfer': 1000, Other: 500 },
    });
  });

  it('reconciles machine gross amounts and quantities with the existing tank-wise stock report', () => {
    const nozzleEntries = [
      sale('D1', 'Diesel', 100),
      sale('D2', 'Diesel', 50),
      sale('P1', 'Petrol', 80),
      sale('X1', 'Premium Petrol', 20),
      sale('P2', 'Petrol', 10),
    ];
    const fuelInEntries = [
      testing('D1', 'Diesel', 5),
      testing('P1', 'Petrol', 2),
      testing('X1', 'Premium Petrol', 1),
    ];
    const fuelRates = [rate('Diesel', 90), rate('Petrol', 100), rate('Premium Petrol', 110)];
    const machineReport = report({ nozzleEntries, fuelInEntries, fuelRates });
    const stockReport = buildStockReport({
      shiftDate,
      tanks,
      nozzleEntries,
      fuelInEntries,
      fuelRates,
      dipTests: [],
      openingStocks: [],
    });

    expect(machineReport.rows[0]).toMatchObject({
      machine: 'M1',
      salesQty: 250,
      testingQty: 8,
      actualSales: 242,
      grossAmount: 22940,
    });
    expect(machineReport.rows[1]).toMatchObject({
      machine: 'M2',
      salesQty: 10,
      testingQty: 0,
      actualSales: 10,
      grossAmount: 1000,
    });
    expect(machineReport.totals.grossAmount).toBe(23940);
    expect(machineReport.totals.grossAmount).toBe(stockReport.totals.grossAmount);
    expect(machineReport.totals.salesQty).toBe(stockReport.totals.salesQty);
    expect(machineReport.totals.testingQty).toBe(stockReport.totals.testingQty);
    expect(machineReport.totals.actualSales).toBe(stockReport.totals.actualSales);
  });

  it('filters both sales and collections by shift date rather than recording date', () => {
    const data = {
      nozzleEntries: [sale('D1', 'Diesel', 100), sale('D1', 'Diesel', 20, '2026-12-13')],
      fuelInEntries: [testing('D1', 'Diesel', 5), testing('D1', 'Diesel', 1, '2026-12-13')],
      collections: [payment('M1', 'Cash', 1000), payment('M1', 'UPI', 500, '2026-12-13')],
    };
    expect(report(data).rows[0]).toMatchObject({
      grossAmount: 8550,
      totalCollected: 1000,
      pendingBalance: 7550,
    });
    expect(report({ ...data, shiftDate: '2026-12-13' }).rows[0]).toMatchObject({
      grossAmount: 1710,
      totalCollected: 500,
      pendingBalance: 1210,
    });
  });

  it('uses the latest effective fuel rate and ignores future rates', () => {
    const result = report({
      nozzleEntries: [sale('D1', 'Diesel', 100)],
      fuelInEntries: [testing('D1', 'Diesel', 5)],
      fuelRates: [
        rate('Diesel', 90),
        rate('Diesel', 95, '2026-12-13'),
        rate('Diesel', 100, shiftDate),
        rate('diesel', 101, shiftDate, '09:00'),
        rate('Diesel', 999, '2026-12-15'),
      ],
    });
    expect(result.rows[0].grossAmount).toBe(9595);
    expect(result.rows[0].fuelRates).toContainEqual({ fuel: 'Diesel', ratePerLiter: 101 });
  });

  it('keeps collections visible but leaves sales and pending unknown when a rate is missing', () => {
    const result = report({
      nozzleEntries: [
        sale('D1', 'Diesel', 100),
        sale('X1', 'Premium Petrol', 10),
        sale('P2', 'Petrol', 10),
      ],
      collections: [payment('M1', 'Cash', 500)],
      fuelRates: [rate('Diesel', 90), rate('Petrol', 100)],
    });
    expect(result.rows[0]).toMatchObject({
      grossAmount: null,
      pendingBalance: null,
      totalCollected: 500,
      missingRateFuels: ['Premium Petrol'],
    });
    expect(result.rows[0].fuelRates).toContainEqual({ fuel: 'Premium Petrol', ratePerLiter: null });
    expect(result.rows[1].grossAmount).toBe(1000);
    expect(result.totals).toMatchObject({
      grossAmount: null,
      pendingBalance: null,
      totalCollected: 500,
    });
  });

  it('lists inactive machines at zero without requiring a rate', () => {
    const result = report({ fuelRates: [] });
    expect(result.rows.map((row) => row.machine)).toEqual(['M1', 'M2', 'M3']);
    expect(result.rows[2].fuelRates).toEqual([{ fuel: 'Diesel', ratePerLiter: null }]);
    expect(
      result.rows.every(
        (row) =>
          row.grossAmount === 0 && row.pendingBalance === 0 && row.missingRateFuels.length === 0,
      ),
    ).toBe(true);
  });

  it('shows excess collections as a negative pending balance', () => {
    const result = report({
      nozzleEntries: [sale('P2', 'Petrol', 10)],
      collections: [payment('M2', 'Cash', 1200)],
    });
    expect(result.rows[1]).toMatchObject({
      grossAmount: 1000,
      totalCollected: 1200,
      pendingBalance: -200,
    });
  });

  it('retains collections for a machine that no longer exists in Tank Master', () => {
    const result = report({ collections: [payment('Old machine', 'Bank Transfer', 500)] });
    expect(result.rows.find((row) => row.machine === 'Old machine')).toMatchObject({
      grossAmount: 0,
      totalCollected: 500,
      pendingBalance: -500,
    });
    expect(result.totals.totalCollected).toBe(500);
  });

  it('includes unmapped nozzle sales and testing instead of silently dropping them', () => {
    const result = report({
      nozzleEntries: [sale('UNKNOWN', 'Diesel', 10)],
      fuelInEntries: [testing('UNKNOWN', 'Diesel', 1)],
    });
    expect(result.rows.at(-1)).toMatchObject({
      machine: null,
      nozzles: ['UNKNOWN'],
      grossAmount: 810,
      pendingBalance: 810,
    });
    expect(result.totals.grossAmount).toBe(810);
  });

  it('does not count a nozzle twice when it has conflicting machine mappings', () => {
    const result = report({
      tanks: [tank('Diesel', ['D1'], ['M1']), tank('Petrol', ['D1'], ['M2'])],
      nozzleEntries: [sale('D1', 'Diesel', 10)],
    });
    expect(result.rows.at(-1)).toMatchObject({ machine: null, grossAmount: 900 });
    expect(result.totals.grossAmount).toBe(900);
  });

  it('matches machine, nozzle, and fuel names regardless of case and whitespace', () => {
    const result = report({
      nozzleEntries: [sale(' d1 ', ' DIESEL ', 10)],
      collections: [payment(' m1 ', 'Cash', 100)],
    });
    expect(result.rows[0]).toMatchObject({
      machine: 'M1',
      grossAmount: 900,
      totalCollected: 100,
      pendingBalance: 800,
    });
    expect(result.rows).toHaveLength(3);
  });

  it('ignores purchase quantities and avoids money rounding drift', () => {
    const purchase: FuelInEntry = {
      ...testing('', 'Diesel', 5000),
      purpose: 'Purchase',
      invoiceNo: 'INV-1',
    };
    const result = report({
      nozzleEntries: [sale('D1', 'Diesel', 0.004)],
      fuelInEntries: [purchase],
      fuelRates: [rate('Diesel', 100)],
      collections: [payment('M1', 'Cash', 0.1), payment('M1', 'UPI', 0.2)],
    });
    expect(result.rows[0]).toMatchObject({
      grossAmount: 0.4,
      totalCollected: 0.3,
      pendingBalance: 0.1,
    });
  });
});
