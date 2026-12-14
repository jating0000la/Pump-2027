import { useData } from '../data/DataProvider';
import type { FuelRateDraft } from './types';
export function useFuelRates() {
  const { rates, save } = useData();
  return { rates, saveRate: (draft: FuelRateDraft) => save('fuel-rates', draft) };
}
