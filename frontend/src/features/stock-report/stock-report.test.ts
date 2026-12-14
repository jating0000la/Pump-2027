import { describe, expect, it } from 'vitest';
import type { FuelInEntry, NozzleEntry, OpeningStockEntry } from '../daily-entry/types';
import type { TankRecord } from '../tanks/types';
import { buildStockReport } from './stock-report';

const tank: TankRecord = {
  id: 'tank-1',
  name: 'Tank 01',
  fuel: 'Diesel',
  diameterCm: 200,
  lengthCm: 500,
  radiusCm: 100,
  capacityLiters: 15_707.96,
  nozzles: ['N1'],
  machines: ['M1'],
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
};

function opening(shiftDate: string, qty: number, tankName = tank.name): OpeningStockEntry {
  return {
    id: `opening-${tankName}-${shiftDate}`,
    createdAt: `${shiftDate}T00:00:00.000Z`,
    shiftDate,
    tank: tankName,
    fuel: tank.fuel,
    qty,
  };
}

function fuelIn(
  shiftDate: string,
  qty: number,
  purpose: FuelInEntry['purpose'] = 'Purchase',
  tankName = tank.name,
): FuelInEntry {
  return {
    id: `fuel-in-${tankName}-${shiftDate}-${purpose}`,
    createdAt: `${shiftDate}T12:00:00.000Z`,
    shiftDate,
    tank: tankName,
    fuel: tank.fuel,
    qty,
    purpose,
    invoiceNo: purpose === 'Purchase' ? 'INV-1' : '',
    nozzle: purpose === 'Testing' ? 'N1' : '',
  };
}

function sale(shiftDate: string, saleQty: number, tankName = tank.name): NozzleEntry {
  return {
    id: `nozzle-${tankName}-${shiftDate}`,
    createdAt: `${shiftDate}T12:00:00.000Z`,
    shiftDate,
    tank: tankName,
    fuel: tank.fuel,
    nozzle: 'N1',
    currentReading: saleQty,
    previousReading: 0,
    saleQty,
  };
}

function reportFor(
  shiftDate: string,
  data: Partial<Parameters<typeof buildStockReport>[0]> = {},
) {
  return buildStockReport({
    tanks: [tank],
    openingStocks: [],
    nozzleEntries: [],
    fuelInEntries: [],
    dipTests: [],
    fuelRates: [],
    ...data,
    shiftDate,
  });
}

describe('stock report', () => {
  it('uses the initial opening stock on its starting date', () => {
    const report = reportFor('2026-12-10', {
      openingStocks: [opening('2026-12-10', 1000)],
      fuelInEntries: [fuelIn('2026-12-10', 200), fuelIn('2026-12-10', 5, 'Testing')],
      nozzleEntries: [sale('2026-12-10', 100)],
    });

    expect(report.rows[0]).toMatchObject({ openingStock: 1000, actualSales: 95, closingStock: 1105 });
  });

  it('carries the previous day closing stock instead of a later manual opening', () => {
    const data = {
      openingStocks: [opening('2026-12-10', 1000), opening('2026-12-11', 9000)],
      fuelInEntries: [fuelIn('2026-12-10', 200), fuelIn('2026-12-10', 5, 'Testing')],
      nozzleEntries: [sale('2026-12-10', 100)],
    };
    const previous = reportFor('2026-12-10', data);
    const next = reportFor('2026-12-11', data);

    expect(next.rows[0].openingStock).toBe(previous.rows[0].closingStock);
    expect(next.rows[0]).toMatchObject({ openingStock: 1105, closingStock: 1105 });
  });

  it('includes every intervening day and keeps report-day movements out of opening stock', () => {
    const data = {
      openingStocks: [opening('2026-12-10', 1000)],
      fuelInEntries: [
        fuelIn('2026-12-10', 200),
        fuelIn('2026-12-11', 5, 'Testing'),
        fuelIn('2026-12-12', 300),
        fuelIn('2026-12-13', 50),
        fuelIn('2026-12-13', 2, 'Testing'),
      ],
      nozzleEntries: [sale('2026-12-10', 100), sale('2026-12-12', 150), sale('2026-12-13', 20)],
    };
    const previous = reportFor('2026-12-12', data);
    const report = reportFor('2026-12-13', data);

    expect(report.rows[0].openingStock).toBe(previous.rows[0].closingStock);
    expect(report.rows[0]).toMatchObject({
      openingStock: 1255,
      receivedQty: 50,
      testingQty: 2,
      salesQty: 20,
      actualSales: 18,
      closingStock: 1287,
    });
  });

  it.each([
    ['2026-12-10', '2026-12-14'],
    ['2026-12-31', '2027-01-02'],
    ['2028-02-28', '2028-03-01'],
  ])('carries balances across idle dates from %s to %s', (startDate, reportDate) => {
    const report = reportFor(reportDate, {
      openingStocks: [opening(startDate, 1000)],
      nozzleEntries: [sale(startDate, 100)],
    });

    expect(report.rows[0]).toMatchObject({ openingStock: 900, closingStock: 900 });
  });

  it('keeps tank balances separate and ignores future entries', () => {
    const report = reportFor('2026-12-11', {
      tanks: [tank, { ...tank, id: 'tank-2', name: 'Tank 02' }],
      openingStocks: [opening('2026-12-10', 1000, ' tank 01 '), opening('2026-12-10', 2000, 'Tank 02')],
      fuelInEntries: [fuelIn('2026-12-10', 5, 'Testing', 'TANK 01'), fuelIn('2026-12-12', 500)],
      nozzleEntries: [sale('2026-12-10', 100), sale('2026-12-10', 250, 'Tank 02')],
    });

    expect(report.rows.map((row) => row.openingStock)).toEqual([905, 1750]);
    expect(report.totals.openingStock).toBe(2655);
  });

  it('recalculates later balances when historical movements are edited or removed', () => {
    const data = {
      openingStocks: [opening('2026-12-10', 1000)],
      nozzleEntries: [sale('2026-12-10', 100)],
    };

    expect(reportFor('2026-12-12', data).rows[0].openingStock).toBe(900);
    expect(reportFor('2026-12-12', {
      ...data,
      nozzleEntries: [sale('2026-12-10', 150)],
    }).rows[0].openingStock).toBe(850);
    expect(reportFor('2026-12-12', { ...data, nozzleEntries: [] }).rows[0].openingStock).toBe(1000);
  });

  it('starts at zero without an opening entry and carries recorded movements forward', () => {
    const report = reportFor('2026-12-11', {
      openingStocks: [opening('2026-12-12', 9000)],
      fuelInEntries: [fuelIn('2026-12-10', 500)],
      nozzleEntries: [sale('2026-12-10', 100)],
    });

    expect(report.rows[0].openingStock).toBe(400);
    expect(reportFor('2026-12-09').rows[0].openingStock).toBe(0);
  });

  it('starts movement calculations on the initial balance date', () => {
    const report = reportFor('2026-12-11', {
      openingStocks: [opening('2026-12-10', 1000)],
      fuelInEntries: [fuelIn('2026-12-09', 500), fuelIn('2026-12-10', 200)],
      nozzleEntries: [sale('2026-12-09', 100), sale('2026-12-10', 50)],
    });

    expect(report.rows[0].openingStock).toBe(1150);
  });

  it('preserves litre precision when carrying daily closing balances', () => {
    const data = {
      openingStocks: [opening('2026-12-10', 1000.001)],
      fuelInEntries: [fuelIn('2026-12-10', 0.002), fuelIn('2026-12-11', 0.1), fuelIn('2026-12-11', 0.2)],
      nozzleEntries: [sale('2026-12-10', 0.001), sale('2026-12-11', 0.003)],
    };
    const previous = reportFor('2026-12-11', data);
    const report = reportFor('2026-12-12', data);

    expect(report.rows[0].openingStock).toBe(previous.rows[0].closingStock);
    expect(report.rows[0].openingStock).toBe(1000.299);
  });

  it('deducts testing from nozzle sales and calculates gross amount without a dip', () => {
    const report = reportFor('2026-12-10', {
      openingStocks: [opening('2026-12-10', 1000)],
      fuelInEntries: [fuelIn('2026-12-10', 200), fuelIn('2026-12-10', 5, 'Testing')],
      nozzleEntries: [sale('2026-12-10', 100)],
      fuelRates: [{
        id: 'rate-1',
        createdAt: '2026-12-10T00:00:00.000Z',
        shiftDate: '2026-12-10',
        fuelName: tank.fuel,
        ratePerLiter: 100,
      }],
    });

    expect(report.rows[0]).toMatchObject({
      actualSales: 95,
      closingStock: 1105,
      dipLiters: null,
      difference: null,
      grossAmount: 9500,
    });
    expect(report.totals).toMatchObject({ actualSales: 95, closingStock: 1105, grossAmount: 9500 });
  });

  it.each([
    [null, null],
    [840, 10],
    [800, 50],
  ])('keeps actual sales and gross amount independent of a %s L dip', (dipLiters, difference) => {
    const report = reportFor('2026-12-11', {
      openingStocks: [opening('2026-12-10', 1000)],
      nozzleEntries: [sale('2026-12-10', 100), sale('2026-12-11', 50)],
      dipTests: dipLiters === null ? [] : [{
        id: 'dip-1',
        createdAt: '2026-12-11T18:00:00.000Z',
        shiftDate: '2026-12-11',
        tank: tank.name,
        fuel: tank.fuel,
        diameterCm: 200,
        lengthCm: 500,
        dipCm: 25,
        dipLiters,
        capacityLiters: tank.capacityLiters,
      }],
      fuelRates: [{
        id: 'rate-1',
        createdAt: '2026-12-10T00:00:00.000Z',
        shiftDate: '2026-12-10',
        fuelName: tank.fuel,
        ratePerLiter: 100,
      }],
    });

    expect(report.rows[0]).toMatchObject({
      openingStock: 900,
      closingStock: 850,
      actualSales: 50,
      difference,
      grossAmount: 5000,
    });
  });
});
