import { createContext, useContext, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import type { TankRecord } from '../tanks/types';
import type { FuelRateRecord } from '../fuel-rates/types';
import type {
  NozzleEntry,
  FuelInEntry,
  DipTestEntry,
  OpeningStockEntry,
} from '../daily-entry/types';
import type { PaymentCollection } from '../payment-collections/types';
import { useAuth } from '../auth/AuthProvider';
export type Snapshot = {
  tanks: TankRecord[];
  rates: FuelRateRecord[];
  nozzleEntries: NozzleEntry[];
  fuelInEntries: FuelInEntry[];
  dipTests: DipTestEntry[];
  openingStocks: OpeningStockEntry[];
  collections: PaymentCollection[];
};
type Store = Snapshot & {
  save: (resource: string, body: unknown, id?: string) => Promise<void>;
  remove: (resource: string, id: string) => Promise<void>;
};
const Context = createContext<Store | null>(null);
export function DataProvider({ children }: { children: ReactNode }) {
  const { user, reload } = useAuth();
  const cache = useQueryClient();
  const query = useQuery({
    queryKey: ['records', user!.id],
    queryFn: async () => (await apiFetch<{ data: Snapshot }>('/data')).data,
    staleTime: 0,
    refetchOnWindowFocus: true,
    retry: false,
  });
  async function refresh() {
    await cache.invalidateQueries({ queryKey: ['records'] });
  }
  async function save(resource: string, body: unknown, id?: string) {
    await apiFetch(`/${resource}${id ? `/${id}` : ''}`, {
      method: id ? 'PATCH' : 'POST',
      body: JSON.stringify(body),
    });
    await refresh();
  }
  async function remove(resource: string, id: string) {
    await apiFetch(`/${resource}/${id}`, { method: 'DELETE' });
    await refresh();
  }
  if (query.isPending)
    return (
      <main className="site-main">
        <p role="status">Loading records…</p>
      </main>
    );
  if (query.error)
    return (
      <main className="site-main">
        <p role="alert">{query.error.message}</p>
        <button onClick={() => void query.refetch()}>Retry records</button>{' '}
        <button onClick={() => void reload()}>Refresh account access</button>
      </main>
    );
  return <Context.Provider value={{ ...query.data, save, remove }}>{children}</Context.Provider>;
}
export function useData() {
  const data = useContext(Context);
  if (!data) throw new Error('DataProvider missing');
  return data;
}
