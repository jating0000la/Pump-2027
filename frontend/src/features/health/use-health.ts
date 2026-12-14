import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';

export type HealthResponse = {
  status: 'ok';
  service: string;
  version: string;
  uptime: number;
  timestamp: string;
};

export function useHealth() {
  return useQuery({
    queryKey: ['api-health'],
    queryFn: () => apiFetch<HealthResponse>('/health'),
    refetchInterval: 15_000,
  });
}
