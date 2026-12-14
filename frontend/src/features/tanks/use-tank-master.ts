import { useCallback, useEffect, useState } from 'react';
import { calculateCapacityLiters, calculateRadiusCm, roundTo } from './tank-math';
import { loadTanks, saveTanks } from './tank-storage';
import type { TankDraft, TankRecord } from './types';

function createId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }

  return `tank-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

/**
 * Local-first repository for the Tank Master screen.
 * Swap this hook for API calls when the backend endpoint is ready; the
 * components only depend on the returned shape.
 */
export function useTankMaster() {
  const [tanks, setTanks] = useState<TankRecord[]>(loadTanks);

  useEffect(() => {
    saveTanks(tanks);
  }, [tanks]);

  const addTank = useCallback((draft: TankDraft) => {
    const now = new Date().toISOString();

    const tank: TankRecord = {
      id: createId(),
      ...draft,
      radiusCm: roundTo(calculateRadiusCm(draft.diameterCm)),
      capacityLiters: roundTo(calculateCapacityLiters(draft.diameterCm, draft.lengthCm)),
      createdAt: now,
      updatedAt: now,
    };

    setTanks((current) => [...current, tank]);
  }, []);

  const updateTank = useCallback((id: string, draft: TankDraft) => {
    setTanks((current) =>
      current.map((tank) =>
        tank.id === id
          ? {
              ...tank,
              ...draft,
              radiusCm: roundTo(calculateRadiusCm(draft.diameterCm)),
              capacityLiters: roundTo(calculateCapacityLiters(draft.diameterCm, draft.lengthCm)),
              updatedAt: new Date().toISOString(),
            }
          : tank,
      ),
    );
  }, []);

  const removeTank = useCallback((id: string) => {
    setTanks((current) => current.filter((tank) => tank.id !== id));
  }, []);

  return { tanks, addTank, updateTank, removeTank };
}
