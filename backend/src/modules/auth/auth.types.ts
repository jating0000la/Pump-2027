export const PAGES = [
  'tank-master',
  'daily-entry',
  'fuel-rate',
  'stock-report',
  'payment-collection',
  'payment-collection-report',
] as const;
export type Page = (typeof PAGES)[number];
export type AuthUser = {
  id: string;
  username: string;
  role: 'admin' | 'collector';
  permissions: Page[];
  mustChangePassword: boolean;
};

declare global {
  namespace Express {
    interface Request {
      auth?: { user: AuthUser; token: string; tokenHash: string };
    }
  }
}

export function canAccess(user: AuthUser, page: Page): boolean {
  return user.role === 'admin' || user.permissions.includes(page);
}
