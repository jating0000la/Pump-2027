import { useCallback, useEffect, useState } from 'react';
import {
  calculateCapacityLiters,
  calculateDipVolumeLiters,
  roundTo,
} from '../tanks/tank-math';
import {
  loadDipTests,
  loadFuelInEntries,
  loadNozzleEntries,
  loadOpeningStocks,
  saveDipTests,
  saveFuelInEntries,
  saveNozzleEntries,
  saveOpeningStocks,
} from './daily-entry-storage';
import { calculateSaleQty, getPreviousReading } from './daily-entry-utils';
import type {
  DipTestDraft,
  DipTestEntry,
  FuelInDraft,
  FuelInEntry,
  NozzleEntry,
  NozzleEntryDraft,
  OpeningStockDraft,
  OpeningStockEntry,
} from './types';

function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }

  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

/**
 * Local-first repository for the Daily Entry screen.
 * Nozzle readings and opening stocks keep one row per key + shift date;
 * saving the same pair updates the row. Fuel-in entries are an append-only log.
 */
export function useDailyEntry() {
  const [nozzleEntries, setNozzleEntries] = useState<NozzleEntry[]>(loadNozzleEntries);
  const [fuelInEntries, setFuelInEntries] = useState<FuelInEntry[]>(loadFuelInEntries);
  const [dipTests, setDipTests] = useState<DipTestEntry[]>(loadDipTests);
  const [openingStocks, setOpeningStocks] = useState<OpeningStockEntry[]>(loadOpeningStocks);

  useEffect(() => {
    saveNozzleEntries(nozzleEntries);
  }, [nozzleEntries]);

  useEffect(() => {
    saveFuelInEntries(fuelInEntries);
  }, [fuelInEntries]);

  useEffect(() => {
    saveDipTests(dipTests);
  }, [dipTests]);

  useEffect(() => {
    saveOpeningStocks(openingStocks);
  }, [openingStocks]);

  const saveNozzleEntry = useCallback((draft: NozzleEntryDraft) => {
    const now = new Date().toISOString();

    setNozzleEntries((current) => {
      const previousReading = getPreviousReading(current, draft.nozzle, draft.shiftDate);
      const saleQty = calculateSaleQty(draft.currentReading, previousReading);
      const existing = current.find(
        (entry) =>
          entry.nozzle.toLowerCase() === draft.nozzle.toLowerCase() &&
          entry.shiftDate === draft.shiftDate,
      );

      if (existing) {
        return current.map((entry) =>
          entry.id === existing.id
            ? {
                ...entry,
                ...draft,
                previousReading,
                saleQty,
                createdAt: now,
              }
            : entry,
        );
      }

      return [
        ...current,
        {
          id: createId('nozzle-entry'),
          ...draft,
          previousReading,
          saleQty,
          createdAt: now,
        },
      ];
    });
  }, []);

  const removeNozzleEntry = useCallback((id: string) => {
    setNozzleEntries((current) => current.filter((entry) => entry.id !== id));
  }, []);

  const addFuelInEntry = useCallback((draft: FuelInDraft) => {
    setFuelInEntries((current) => [
      ...current,
      {
        id: createId('fuel-in'),
        ...draft,
        createdAt: new Date().toISOString(),
      },
    ]);
  }, []);

  const removeFuelInEntry = useCallback((id: string) => {
    setFuelInEntries((current) => current.filter((entry) => entry.id !== id));
  }, []);

  const addDipTest = useCallback((draft: DipTestDraft) => {
    const diameterCm = roundTo(draft.diameterCm, 2);
    const lengthCm = roundTo(draft.lengthCm, 2);
    const dipCm = roundTo(draft.dipCm, 2);

    setDipTests((current) => [
      ...current,
      {
        id: createId('dip-test'),
        ...draft,
        diameterCm,
        lengthCm,
        dipCm,
        dipLiters: roundTo(calculateDipVolumeLiters(diameterCm, lengthCm, dipCm), 3),
        capacityLiters: roundTo(calculateCapacityLiters(diameterCm, lengthCm), 3),
        createdAt: new Date().toISOString(),
      },
    ]);
  }, []);

  const removeDipTest = useCallback((id: string) => {
    setDipTests((current) => current.filter((entry) => entry.id !== id));
  }, []);

  const saveOpeningStock = useCallback((draft: OpeningStockDraft) => {
    const now = new Date().toISOString();

    setOpeningStocks((current) => {
      const existing = current.find(
        (entry) =>
          entry.tank.toLowerCase() === draft.tank.toLowerCase() &&
          entry.shiftDate === draft.shiftDate,
      );

      if (existing) {
        return current.map((entry) =>
          entry.id === existing.id ? { ...entry, ...draft, createdAt: now } : entry,
        );
      }

      return [
        ...current,
        {
          id: createId('opening-stock'),
          ...draft,
          createdAt: now,
        },
      ];
    });
  }, []);

  const removeOpeningStock = useCallback((id: string) => {
    setOpeningStocks((current) => current.filter((entry) => entry.id !== id));
  }, []);

  return {
    nozzleEntries,
    fuelInEntries,
    dipTests,
    openingStocks,
    saveNozzleEntry,
    removeNozzleEntry,
    addFuelInEntry,
    removeFuelInEntry,
    addDipTest,
    removeDipTest,
    saveOpeningStock,
    removeOpeningStock,
  };
}
