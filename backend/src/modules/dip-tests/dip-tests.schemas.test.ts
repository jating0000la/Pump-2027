import { describe, expect, it } from 'vitest';
import {
  calculateCapacityLiters,
  calculateDipVolumeLiters,
  calculateFillPercent,
} from './dip-tests.calculations.ts';
import { createDipTestSchema } from './dip-tests.schemas.ts';

const dipTest = {
  shiftDate: '2026-12-14',
  tank: 'Tank 01',
  fuel: 'Diesel',
  diameterCm: 200,
  lengthCm: 500,
  dipCm: 87.5,
};

describe('createDipTestSchema', () => {
  it('accepts a valid dip measurement', () => {
    const result = createDipTestSchema.safeParse(dipTest);

    expect(result.success).toBe(true);
  });

  it('rejects a dip deeper than the tank diameter', () => {
    const result = createDipTestSchema.safeParse({ ...dipTest, dipCm: 250 });

    expect(result.success).toBe(false);
  });

  it('rejects negative dips and empty tanks', () => {
    expect(createDipTestSchema.safeParse({ ...dipTest, dipCm: -1 }).success).toBe(false);
    expect(createDipTestSchema.safeParse({ ...dipTest, diameterCm: 0 }).success).toBe(false);
  });

  it('rejects impossible shift dates', () => {
    const result = createDipTestSchema.safeParse({ ...dipTest, shiftDate: '2026-02-30' });

    expect(result.success).toBe(false);
  });
});

describe('dip volume conversion', () => {
  const capacity = calculateCapacityLiters(200, 500);

  it('returns zero for an empty tank', () => {
    expect(calculateDipVolumeLiters(200, 500, 0)).toBe(0);
  });

  it('returns half capacity at half diameter', () => {
    expect(calculateDipVolumeLiters(200, 500, 100)).toBeCloseTo(capacity / 2, 6);
  });

  it('returns full capacity when the dip equals the diameter', () => {
    expect(calculateDipVolumeLiters(200, 500, 200)).toBeCloseTo(capacity, 6);
  });

  it('clamps a dip beyond the diameter to a full tank', () => {
    expect(calculateDipVolumeLiters(200, 500, 300)).toBeCloseTo(capacity, 6);
  });

  it('reports fill percentage against capacity', () => {
    expect(calculateFillPercent(capacity / 4, capacity)).toBe(25);
    expect(calculateFillPercent(capacity, capacity)).toBe(100);
    expect(calculateFillPercent(0, capacity)).toBe(0);
  });
});
