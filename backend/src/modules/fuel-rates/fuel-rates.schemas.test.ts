import { describe, expect, it } from 'vitest';
import { upsertFuelRateSchema } from './fuel-rates.schemas.ts';

describe('upsertFuelRateSchema', () => {
  it('accepts a fuel rate and trims the fuel name', () => {
    const parsed = upsertFuelRateSchema.parse({
      shiftDate: '2026-12-14',
      fuelName: '  Diesel  ',
      ratePerLiter: 94.5,
    });

    expect(parsed).toEqual({
      shiftDate: '2026-12-14',
      fuelName: 'Diesel',
      ratePerLiter: 94.5,
    });
  });

  it('rejects impossible calendar dates', () => {
    const result = upsertFuelRateSchema.safeParse({
      shiftDate: '2026-02-30',
      fuelName: 'Diesel',
      ratePerLiter: 94.5,
    });

    expect(result.success).toBe(false);
  });

  it('rejects non-positive and out-of-range rates', () => {
    for (const ratePerLiter of [0, -1, 100_000.01]) {
      const result = upsertFuelRateSchema.safeParse({
        shiftDate: '2026-12-14',
        fuelName: 'Diesel',
        ratePerLiter,
      });

      expect(result.success).toBe(false);
    }
  });

  it('rejects rates with more than two decimal places', () => {
    const result = upsertFuelRateSchema.safeParse({
      shiftDate: '2026-12-14',
      fuelName: 'Diesel',
      ratePerLiter: 94.555,
    });

    expect(result.success).toBe(false);
  });
});
