import { isValidShiftDate, todayIsoDate } from '../daily-entry/daily-entry-utils';
import type { TankRecord } from '../tanks/types';
import {
  PAYMENT_METHODS,
  type CollectionFormErrors,
  type CollectionFormValues,
  type CollectionMachine,
  type PaymentCollection,
  type PaymentCollectionDraft,
  type PaymentMethod,
} from './types';

function key(value: string): string {
  return value.trim().toLowerCase();
}

/** A machine can serve nozzles from several tanks and fuel types. */
export function buildCollectionMachines(tanks: TankRecord[]): CollectionMachine[] {
  const machines = new Map<string, CollectionMachine>();

  for (const tank of tanks) {
    tank.nozzles.forEach((name, index) => {
      const machineName = tank.machines[index]?.trim();
      const nozzle = name.trim();
      if (!machineName || !nozzle) return;

      const machineKey = key(machineName);
      const machine = machines.get(machineKey) ?? { machine: machineName, nozzles: [] };
      if (!machine.nozzles.some((item) => key(item.nozzle) === key(nozzle))) {
        machine.nozzles.push({ nozzle, tank: tank.name, fuel: tank.fuel });
      }
      machines.set(machineKey, machine);
    });
  }

  return [...machines.values()]
    .map((machine) => ({
      ...machine,
      nozzles: machine.nozzles.sort((a, b) => a.nozzle.localeCompare(b.nozzle, undefined, { numeric: true })),
    }))
    .sort((a, b) => a.machine.localeCompare(b.machine, undefined, { numeric: true }));
}

export function isPaymentMethod(value: unknown): value is PaymentMethod {
  return PAYMENT_METHODS.some((method) => method === value);
}

export function isCollectionAmount(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0.01 &&
    value <= 999_999_999.99 && Math.abs(value * 100 - Math.round(value * 100)) <= 0.00001;
}

export function validateCollection(
  values: CollectionFormValues,
  shiftDate: string,
  machines: CollectionMachine[],
): { draft: PaymentCollectionDraft | null; errors: CollectionFormErrors } {
  const errors: CollectionFormErrors = {};
  const machine = machines.find((item) => key(item.machine) === key(values.machine));
  const selectedKeys = new Set(values.nozzles.map(key));
  const nozzles = machine?.nozzles.filter((item) => selectedKeys.has(key(item.nozzle))) ?? [];
  const amount = Number(values.amount);

  if (!isValidShiftDate(shiftDate)) {
    errors.shiftDate = 'Choose a valid shift date above.';
  } else if (shiftDate > todayIsoDate()) {
    errors.shiftDate = 'Shift date cannot be in the future.';
  }
  if (!machine) errors.machine = 'Select a machine from Tank Master.';
  if (nozzles.length === 0) {
    errors.nozzles = 'Tick at least one nozzle handled by this salesperson.';
  } else if (nozzles.length !== selectedKeys.size) {
    errors.nozzles = 'Select only nozzles mapped to this machine.';
  }
  if (!isPaymentMethod(values.method)) errors.method = 'Select a payment method.';
  if (!values.amount.trim() || !Number.isFinite(amount) || amount <= 0) {
    errors.amount = 'Enter a collected amount greater than zero.';
  } else if (amount > 999_999_999.99) {
    errors.amount = 'Collected amount is too large.';
  } else if (!isCollectionAmount(amount)) {
    errors.amount = 'Amount supports at most 2 decimal places.';
  }
  if (values.salesperson.trim().length > 80) errors.salesperson = 'Keep the name within 80 characters.';
  if (values.reference.trim().length > 160) errors.reference = 'Keep the reference within 160 characters.';

  if (Object.keys(errors).length || !machine) return { draft: null, errors };

  return {
    errors,
    draft: {
      shiftDate,
      machine: machine.machine,
      nozzles: nozzles.map((nozzle) => ({ ...nozzle })),
      method: values.method,
      amount: Math.round(amount * 100) / 100,
      salesperson: values.salesperson.trim(),
      reference: values.reference.trim(),
    },
  };
}

export function formatCollectionAmount(amount: number): string {
  return new Intl.NumberFormat(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function collectionTotals(collections: PaymentCollection[]) {
  const cents: Record<PaymentMethod, number> = { Cash: 0, UPI: 0, Fleet: 0, 'Bank Transfer': 0, Other: 0 };
  for (const collection of collections) cents[collection.method] += Math.round(collection.amount * 100);
  return {
    amount: Object.values(cents).reduce((total, value) => total + value, 0) / 100,
    byMethod: Object.fromEntries(PAYMENT_METHODS.map((method) => [method, cents[method] / 100])) as Record<PaymentMethod, number>,
  };
}
