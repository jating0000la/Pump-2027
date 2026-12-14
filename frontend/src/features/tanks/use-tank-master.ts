import { useData } from '../data/DataProvider';
import type { TankDraft } from './types';
export function useTankMaster() {
  const { tanks, save, remove } = useData();
  return {
    tanks,
    addTank: (draft: TankDraft) => save('tanks', draft),
    updateTank: (id: string, draft: TankDraft) => save('tanks', draft, id),
    removeTank: (id: string) => remove('tanks', id),
  };
}
