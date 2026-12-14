import { describe, expect, it } from 'vitest';
import { upsertOpeningStockSchema } from './opening-stocks.schemas.ts';

const openingStock = {
  shiftDate: '2026-12-14',
  tank: 'Tank 01',
  fuel: 'Diesel',
  qty: 12_000,
};

describe('upsertOpeningStockSchema', () => {
  it('accepts a valid opening stock quantity', () => {
    const result = upsertOpeningStockSchema.safeParse(openingStock);

    expect(result.success).toBe(true);
  });

  it('accepts zero for an empty tank', () => {
    const result = upsertOpeningStockSchema.safeParse({ ...openingStock, qty: 0 });

    expect(result.success).toBe(true);
  });

  it('rejects negative quantities', () => {
    const result = upsertOpeningStockSchema.safeParse({ ...openingStock, qty: -1 });

    expect(result.success).toBe(false);
  });

  it('rejects more than 3 decimal places', () => {
    const result = upsertOpeningStockSchema.safeParse({
      ...openingStock,
      qty: 12_000.1234,
    });

    expect(result.success).toBe(false);
  });

  it('rejects impossible shift dates', () => {
    const result = upsertOpeningStockSchema.safeParse({
      ...openingStock,
      shiftDate: '2026-02-30',
    });

    expect(result.success).toBe(false);
  });
});
