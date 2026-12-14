import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { apiFetch, setCsrfToken } from '../../lib/api';

export const PAGE_LABELS = {
  'tank-master': 'Tank Master',
  'daily-entry': 'Daily Entry',
  'fuel-rate': 'Fuel Rate',
  'stock-report': 'Stock Report',
  'payment-collection': 'Payment Collection',
  'payment-collection-report': 'Collection Report',
} as const;
export type Page = keyof typeof PAGE_LABELS;
export type User = {
  id: string;
  username: string;
  role: 'admin' | 'collector';
  permissions: Page[];
  mustChangePassword: boolean;
};
type Session = { user: User; csrfToken: string };
type Auth = {
  user: User | null;
  loading: boolean;
  error: string;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  reload: () => Promise<void>;
  can: (page: Page) => boolean;
};
const Context = createContext<Auth | null>(null);
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const cache = useQueryClient();
  const apply = useCallback(
    (session: Session) => {
      setCsrfToken(session.csrfToken);
      setUser(session.user);
      cache.clear();
      setError('');
    },
    [cache],
  );
  const clear = useCallback(() => {
    setCsrfToken('');
    setUser(null);
    cache.clear();
  }, [cache]);
  async function reload() {
    setLoading(true);
    try {
      apply((await apiFetch<{ data: Session }>('/auth/me')).data);
    } catch (err) {
      clear();
      if (!(err instanceof Error && 'status' in err && err.status === 401))
        setError('Cannot connect to the server. Please retry.');
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    let active = true;
    apiFetch<{ data: Session }>('/auth/me')
      .then((result) => {
        if (active) apply(result.data);
      })
      .catch((err) => {
        if (active) {
          clear();
          if (err.status !== 401) setError('Cannot connect to the server. Please retry.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    const expired = () => clear();
    window.addEventListener('session-expired', expired);
    return () => {
      active = false;
      window.removeEventListener('session-expired', expired);
    };
  }, [apply, clear]);
  const login = async (username: string, password: string) =>
    apply(
      (
        await apiFetch<{ data: Session }>('/auth/login', {
          method: 'POST',
          body: JSON.stringify({ username, password }),
        })
      ).data,
    );
  const logout = async () => {
    await apiFetch('/auth/logout', { method: 'POST', body: '{}' });
    clear();
  };
  const changePassword = async (currentPassword: string, newPassword: string) =>
    apply(
      (
        await apiFetch<{ data: Session }>('/auth/password', {
          method: 'POST',
          body: JSON.stringify({ currentPassword, newPassword }),
        })
      ).data,
    );
  return (
    <Context.Provider
      value={{
        user,
        loading,
        error,
        login,
        logout,
        changePassword,
        reload,
        can: (page) => Boolean(user && (user.role === 'admin' || user.permissions.includes(page))),
      }}
    >
      {children}
    </Context.Provider>
  );
}
export function useAuth() {
  const auth = useContext(Context);
  if (!auth) throw new Error('AuthProvider missing');
  return auth;
}
