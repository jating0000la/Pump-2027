import { isValidShiftDate } from '../daily-entry/daily-entry-utils';
import { isCollectionAmount, isPaymentMethod } from './payment-collection-utils';
import type { PaymentCollection, PaymentCollectionDraft } from './types';

const STORAGE_KEY = 'pump2027.payment-collections.v1';

function nonEmpty(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isCollection(value: unknown): value is PaymentCollection {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return nonEmpty(record.id) && nonEmpty(record.createdAt) &&
    !Number.isNaN(Date.parse(record.createdAt)) && nonEmpty(record.shiftDate) &&
    isValidShiftDate(record.shiftDate) && nonEmpty(record.machine) &&
    isPaymentMethod(record.method) && isCollectionAmount(record.amount) &&
    typeof record.salesperson === 'string' && typeof record.reference === 'string' &&
    Array.isArray(record.nozzles) && record.nozzles.length > 0 &&
    record.nozzles.every((item: unknown) => {
      if (typeof item !== 'object' || item === null) return false;
      const nozzle = item as Record<string, unknown>;
      return nonEmpty(nozzle.nozzle) && nonEmpty(nozzle.tank) && nonEmpty(nozzle.fuel);
    });
}

export function loadPaymentCollections(): PaymentCollection[] {
  const raw = window.localStorage.getItem(STORAGE_KEY);
  if (raw === null) return [];
  const data: unknown = JSON.parse(raw);
  if (!Array.isArray(data) || !data.every(isCollection)) {
    throw new Error('Saved collection history could not be read. No collections have been changed.');
  }
  return data;
}

/** Read before appending so repeated collections never replace an earlier receipt. */
export function appendPaymentCollection(draft: PaymentCollectionDraft): PaymentCollection[] {
  const collection: PaymentCollection = {
    ...draft,
    nozzles: draft.nozzles.map((nozzle) => ({ ...nozzle })),
    id: typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `collection-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    createdAt: new Date().toISOString(),
  };
  if (!isCollection(collection)) throw new Error('Collection details are invalid. Check the form and try again.');
  const collections = [collection, ...loadPaymentCollections()];
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(collections));
  return collections;
}
