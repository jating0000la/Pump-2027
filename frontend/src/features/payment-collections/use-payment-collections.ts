import { useRef } from 'react';
import { useData } from '../data/DataProvider';
import type { PaymentCollectionDraft } from './types';
export function usePaymentCollections() {
  const { collections, save } = useData();
  const pending = useRef<{ body: string; key: string } | null>(null);
  async function addCollection(draft: PaymentCollectionDraft) {
    const body = JSON.stringify(draft);
    if (pending.current?.body !== body) pending.current = { body, key: crypto.randomUUID() };
    await save('payment-collections', { ...draft, idempotencyKey: pending.current.key });
    pending.current = null;
  }
  return { collections, error: null, addCollection };
}
