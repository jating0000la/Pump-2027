import { useCallback, useEffect, useState } from 'react';
import { loadFuelRates, saveFuelRates } from './fuel-rate-storage';
import type { FuelRateDraft, FuelRateRecord } from './types';

function createId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }

  return `rate-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

/**
 * Local-first repository for the Fuel Rate screen.
 * Swap this hook for API calls when the backend endpoint is ready; the
 * components only depend on the returned shape.
 */
export function useFuelRates() {
  const [rates, setRates] = useState<FuelRateRecord[]>(loadFuelRates);

  useEffect(() => {
    saveFuelRates(rates);
  }, [rates]);

  const saveRate = useCallback((draft: FuelRateDraft) => {
    const now = new Date().toISOString();

    setRates((current) => {
      const existingIndex = current.findIndex(
        (rate) =>
          rate.fuelName.toLowerCase() === draft.fuelName.toLowerCase() &&
          rate.shiftDate === draft.shiftDate,
      );

      if (existingIndex >= 0) {
        return current.map((rate, index) =>
          index === existingIndex
            ? {
                ...rate,
                fuelName: draft.fuelName,
                ratePerLiter: draft.ratePerLiter,
                createdAt: now,
              }
            : rate,
        );
      }

      return [
        ...current,
        {
          id: createId(),
          ...draft,
          createdAt: now,
        },
      ];
    });
  }, []);

  return { rates, saveRate };
}
