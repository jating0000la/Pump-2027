import { useCallback, useState } from 'react';
import { appendPaymentCollection, loadPaymentCollections } from './payment-collection-storage';
import type { PaymentCollection, PaymentCollectionDraft } from './types';

export function usePaymentCollections() {
  const [state, setState] = useState<{ collections: PaymentCollection[]; error: string | null }>(() => {
    try {
      return { collections: loadPaymentCollections(), error: null };
    } catch {
      return { collections: [], error: 'Collection history could not be loaded from this browser. Reopen the page to try again.' };
    }
  });

  const addCollection = useCallback((draft: PaymentCollectionDraft) => {
    const collections = appendPaymentCollection(draft);
    setState({ collections, error: null });
    return collections[0];
  }, []);

  return { ...state, addCollection };
}
