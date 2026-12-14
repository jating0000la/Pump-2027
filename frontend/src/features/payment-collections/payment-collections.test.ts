import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TankRecord } from '../tanks/types';
import { appendPaymentCollection, loadPaymentCollections } from './payment-collection-storage';
import { buildCollectionMachines, collectionTotals, validateCollection } from './payment-collection-utils';
import { PAYMENT_METHODS, type CollectionFormValues, type PaymentCollectionDraft } from './types';

function tank(name: string, fuel: string, nozzles: string[], machines: string[]): TankRecord {
  return {
    id: name, name, fuel, nozzles, machines, diameterCm: 200, lengthCm: 500,
    radiusCm: 100, capacityLiters: 15707.96,
    createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z',
  };
}

const tanks = [
  tank('Diesel tank', 'Diesel', ['D1', 'D2'], ['M1', 'M1']),
  tank('Petrol tank', 'Petrol', ['P1', 'P2'], ['M1', 'M2']),
  tank('Premium tank', 'Premium Petrol', ['X1'], ['M1']),
];
const machines = buildCollectionMachines(tanks);
const values: CollectionFormValues = {
  machine: 'M1', nozzles: ['D1', 'P1'], method: 'Cash', amount: '1500.50',
  salesperson: '  Salesperson A  ', reference: '',
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-14T10:00:00.000Z'));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('machine and nozzle selection', () => {
  it('groups four nozzles of three fuel types under the same machine', () => {
    expect(machines[0]).toEqual({ machine: 'M1', nozzles: [
      { nozzle: 'D1', tank: 'Diesel tank', fuel: 'Diesel' },
      { nozzle: 'D2', tank: 'Diesel tank', fuel: 'Diesel' },
      { nozzle: 'P1', tank: 'Petrol tank', fuel: 'Petrol' },
      { nozzle: 'X1', tank: 'Premium tank', fuel: 'Premium Petrol' },
    ] });
    expect(machines[1].nozzles.map((nozzle) => nozzle.nozzle)).toEqual(['P2']);
  });

  it('groups machine names regardless of case and surrounding spaces', () => {
    const grouped = buildCollectionMachines([
      tank('Diesel', 'Diesel', ['D1'], [' M1 ']),
      tank('Petrol', 'Petrol', ['P1'], ['m1']),
    ]);
    expect(grouped).toHaveLength(1);
    expect(grouped[0].machine).toBe('M1');
    expect(grouped[0].nozzles).toHaveLength(2);
  });

  it('saves only the ticked nozzles and preserves their individual fuels', () => {
    const result = validateCollection(values, '2026-12-14', machines);
    expect(result.errors).toEqual({});
    expect(result.draft).toMatchObject({
      machine: 'M1', salesperson: 'Salesperson A', amount: 1500.5,
      nozzles: [
        { nozzle: 'D1', tank: 'Diesel tank', fuel: 'Diesel' },
        { nozzle: 'P1', tank: 'Petrol tank', fuel: 'Petrol' },
      ],
    });
  });

  it('rejects nozzles belonging to another machine', () => {
    const result = validateCollection({ ...values, nozzles: ['D1', 'P2'] }, '2026-12-14', machines);
    expect(result.draft).toBeNull();
    expect(result.errors.nozzles).toBeTruthy();
  });

  it('requires a machine and at least one selected nozzle', () => {
    const result = validateCollection({ ...values, machine: '', nozzles: [] }, '2026-12-14', machines);
    expect(result.draft).toBeNull();
    expect(result.errors).toMatchObject({ machine: expect.any(String), nozzles: expect.any(String) });
  });
});

describe('collection validation', () => {
  it.each(PAYMENT_METHODS)('accepts %s and an optional salesperson', (method) => {
    const result = validateCollection({ ...values, method, salesperson: '' }, '2026-12-14', machines);
    expect(result.draft).toMatchObject({ method, salesperson: '' });
  });

  it.each(['', '0', '-1', '0.001', '0.00000001', '15.555', 'Infinity', '1000000000'])('rejects an invalid amount: %s', (amount) => {
    const result = validateCollection({ ...values, amount }, '2026-12-14', machines);
    expect(result.draft).toBeNull();
    expect(result.errors.amount).toBeTruthy();
  });

  it('rejects future and impossible shift dates', () => {
    for (const date of ['2026-12-15', '2026-02-30', '']) {
      expect(validateCollection(values, date, machines).errors.shiftDate).toBeTruthy();
    }
    expect(validateCollection(values, '2026-12-13', machines).draft).not.toBeNull();
  });
});

describe('saved payment collections', () => {
  let stored: Map<string, string>;
  let setItem: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    stored = new Map();
    setItem = vi.fn((name: string, value: string) => stored.set(name, value));
    vi.stubGlobal('window', { localStorage: { getItem: (name: string) => stored.get(name) ?? null, setItem } });
  });

  function draft(): PaymentCollectionDraft {
    const result = validateCollection(values, '2026-12-14', machines);
    if (!result.draft) throw new Error('Test collection is invalid');
    return result.draft;
  }

  it('keeps separate hourly receipts for the same machine and nozzles after reloading', () => {
    appendPaymentCollection(draft());
    vi.setSystemTime(new Date('2026-12-14T11:00:00.000Z'));
    appendPaymentCollection({ ...draft(), amount: 2000, salesperson: 'Salesperson B' });
    const reloaded = loadPaymentCollections();
    expect(reloaded).toHaveLength(2);
    expect(reloaded[0]).toMatchObject({ amount: 2000, salesperson: 'Salesperson B', createdAt: '2026-12-14T11:00:00.000Z' });
    expect(reloaded[1]).toMatchObject({ amount: 1500.5, salesperson: 'Salesperson A', createdAt: '2026-12-14T10:00:00.000Z' });
    expect(reloaded[0].id).not.toBe(reloaded[1].id);
  });

  it('keeps the original nozzle and fuel snapshot after the draft changes', () => {
    const entry = draft();
    appendPaymentCollection(entry);
    entry.nozzles[0].fuel = 'Changed fuel';
    expect(loadPaymentCollections()[0].nozzles[0].fuel).toBe('Diesel');
  });

  it('reports a failed storage write and preserves the earlier receipt', () => {
    appendPaymentCollection(draft());
    setItem.mockImplementation(() => { throw new Error('Storage full'); });
    expect(() => appendPaymentCollection(draft())).toThrow('Storage full');
    expect(loadPaymentCollections()).toHaveLength(1);
  });

  it('preserves unreadable history instead of overwriting it with a new collection', () => {
    stored.set('pump2027.payment-collections.v1', 'invalid-json');
    expect(() => appendPaymentCollection(draft())).toThrow();
    expect(stored.get('pump2027.payment-collections.v1')).toBe('invalid-json');
    expect(setItem).not.toHaveBeenCalled();
  });

  it('totals each payment method without counting the amount once per nozzle', () => {
    for (const method of PAYMENT_METHODS) appendPaymentCollection({ ...draft(), method, amount: 0.1 });
    appendPaymentCollection({ ...draft(), method: 'Cash', amount: 0.2 });
    expect(collectionTotals(loadPaymentCollections())).toEqual({
      amount: 0.7,
      byMethod: { Cash: 0.3, UPI: 0.1, Fleet: 0.1, 'Bank Transfer': 0.1, Other: 0.1 },
    });
  });
});
