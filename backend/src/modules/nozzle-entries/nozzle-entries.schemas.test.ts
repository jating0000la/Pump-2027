import { describe, expect, it } from 'vitest';
import { createFuelInEntrySchema } from '../fuel-in-entries/fuel-in-entries.schemas.ts';
import { upsertNozzleEntrySchema } from './nozzle-entries.schemas.ts';

const nozzleReading = {
  shiftDate: '2026-12-14',
  tank: 'Tank 01',
  fuel: 'Diesel',
  nozzle: 'N-01',
  currentReading: 125_430.5,
};

describe('upsertNozzleEntrySchema', () => {
  it('accepts a valid reading with up to 3 decimals', () => {
    const result = upsertNozzleEntrySchema.safeParse(nozzleReading);

    expect(result.success).toBe(true);
  });

  it('rejects negative readings', () => {
    const result = upsertNozzleEntrySchema.safeParse({
      ...nozzleReading,
      currentReading: -1,
    });

    expect(result.success).toBe(false);
  });

  it('rejects readings with more than 3 decimals', () => {
    const result = upsertNozzleEntrySchema.safeParse({
      ...nozzleReading,
      currentReading: 125_430.5001,
    });

    expect(result.success).toBe(false);
  });

  it('rejects impossible shift dates', () => {
    const result = upsertNozzleEntrySchema.safeParse({
      ...nozzleReading,
      shiftDate: '2026-02-30',
    });

    expect(result.success).toBe(false);
  });
});

const purchase = {
  shiftDate: '2026-12-14',
  tank: 'Tank 01',
  fuel: 'Diesel',
  qty: 500,
  purpose: 'Purchase' as const,
  invoiceNo: 'INV-2026-014',
};

describe('createFuelInEntrySchema', () => {
  it('accepts a purchase with an invoice', () => {
    const result = createFuelInEntrySchema.safeParse(purchase);

    expect(result.success).toBe(true);
  });

  it('requires an invoice for purchases', () => {
    const result = createFuelInEntrySchema.safeParse({
      ...purchase,
      invoiceNo: '',
    });

    expect(result.success).toBe(false);
  });

  it('accepts testing with a nozzle and no invoice', () => {
    const result = createFuelInEntrySchema.safeParse({
      shiftDate: '2026-12-14',
      tank: 'Tank 01',
      fuel: 'Diesel',
      qty: 20,
      purpose: 'Testing',
      nozzle: 'N-01',
    });

    expect(result.success).toBe(true);
  });

  it('requires a nozzle for testing', () => {
    const result = createFuelInEntrySchema.safeParse({
      shiftDate: '2026-12-14',
      tank: 'Tank 01',
      fuel: 'Diesel',
      qty: 20,
      purpose: 'Testing',
    });

    expect(result.success).toBe(false);
  });

  it('rejects non-positive quantities', () => {
    const result = createFuelInEntrySchema.safeParse({
      ...purchase,
      qty: 0,
    });

    expect(result.success).toBe(false);
  });
});
