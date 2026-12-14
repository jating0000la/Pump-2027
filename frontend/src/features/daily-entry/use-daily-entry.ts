import { useData } from '../data/DataProvider';
import type { NozzleEntryDraft, FuelInDraft, DipTestDraft, OpeningStockDraft } from './types';
export function useDailyEntry() {
  const { nozzleEntries, fuelInEntries, dipTests, openingStocks, save, remove } = useData();
  return {
    nozzleEntries,
    fuelInEntries,
    dipTests,
    openingStocks,
    saveNozzleEntry: (draft: NozzleEntryDraft) => save('nozzle-entries', draft),
    removeNozzleEntry: (id: string) => remove('nozzle-entries', id),
    addFuelInEntry: (draft: FuelInDraft) => save('fuel-in-entries', draft),
    removeFuelInEntry: (id: string) => remove('fuel-in-entries', id),
    addDipTest: (draft: DipTestDraft) => save('dip-tests', draft),
    removeDipTest: (id: string) => remove('dip-tests', id),
    saveOpeningStock: (draft: OpeningStockDraft) => save('opening-stocks', draft),
    removeOpeningStock: (id: string) => remove('opening-stocks', id),
  };
}
