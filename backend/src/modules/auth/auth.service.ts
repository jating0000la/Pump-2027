import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { Request, Response, RequestHandler } from 'express';
import type { QueryResultRow } from 'pg';
import { env } from '../../config/env.ts';
import { pool } from '../../db/client.ts';
import { AppError } from '../../lib/app-error.ts';
import { audit, transaction } from '../../lib/transaction.ts';
import { canAccess, type AuthUser, type Page } from './auth.types.ts';

export const cookieName = env.NODE_ENV === 'production' ? '__Host-pump_session' : 'pump_session';
const cookieOptions = {
  httpOnly: true,
  secure: env.NODE_ENV === 'production',
  sameSite: 'strict' as const,
  path: '/',
};
export const tokenHash = (token: string) => createHash('sha256').update(token).digest('hex');
export const csrfToken = (token: string) =>
  createHmac('sha256', env.AUTH_SECRET).update(token).digest('base64url');

export interface UserRow extends QueryResultRow {
  id: string;
  username: string;
  password_hash: string;
  role: AuthUser['role'];
  permissions: Page[];
  active: boolean;
  must_change_password: boolean;
}

export function publicUser(row: UserRow): AuthUser {
  return {
    id: row.id,
    username: row.username,
    role: row.role,
    permissions: row.permissions,
    mustChangePassword: row.must_change_password,
  };
}

export function readSessionCookie(req: Request): string | null {
  const header = req.headers.cookie;
  if (!header || header.length > 8192) return null;
  const tokens = header
    .split(';')
    .map((part) => part.trim())
    .filter((part) => part.startsWith(`${cookieName}=`));
  if (tokens.length !== 1) return null;
  const token = tokens[0]!.slice(cookieName.length + 1);
  return /^[a-zA-Z0-9_-]{43}$/.test(token) ? token : null;
}

export async function createSession(
  user: UserRow,
  res: Response,
  previousToken: string | null = null,
) {
  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + env.SESSION_HOURS * 3600000);
  await transaction(async (client) => {
    const current = await client.query<UserRow>(
      'SELECT * FROM users WHERE id=$1 AND password_hash=$2 AND active=true FOR UPDATE',
      [user.id, user.password_hash],
    );
    if (!current.rows[0])
      throw new AppError(401, 'INVALID_CREDENTIALS', 'The account changed. Sign in again.');
    user = current.rows[0];
    if (previousToken)
      await client.query('DELETE FROM sessions WHERE token_hash=$1', [tokenHash(previousToken)]);
    await client.query(
      "DELETE FROM sessions WHERE expires_at < now() OR last_seen_at < now() - ($1 * interval '1 minute')",
      [env.SESSION_IDLE_MINUTES],
    );
    await client.query('INSERT INTO sessions(token_hash,user_id,expires_at) VALUES($1,$2,$3)', [
      tokenHash(token),
      user.id,
      expiresAt,
    ]);
    await audit(client, user.id, 'login', 'session');
  });
  res.cookie(cookieName, token, { ...cookieOptions, maxAge: env.SESSION_HOURS * 3600000 });
  return { user: publicUser(user), csrfToken: csrfToken(token) };
}

export function clearSessionCookie(res: Response) {
  res.clearCookie(cookieName, cookieOptions);
}

export const requireAuth: RequestHandler = async (req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  const token = readSessionCookie(req);
  if (!token) throw new AppError(401, 'UNAUTHENTICATED', 'Sign in to continue.');
  const hash = tokenHash(token);
  const result = await pool.query<UserRow>(
    `UPDATE sessions s SET last_seen_at=now() FROM users u
     WHERE s.token_hash=$1 AND s.user_id=u.id AND u.active=true AND s.expires_at>now()
       AND s.last_seen_at>now()-($2 * interval '1 minute') RETURNING u.*`,
    [hash, env.SESSION_IDLE_MINUTES],
  );
  const user = result.rows[0];
  if (!user) {
    clearSessionCookie(res);
    throw new AppError(401, 'SESSION_EXPIRED', 'Your session has expired. Sign in again.');
  }
  req.auth = { user: publicUser(user), token, tokenHash: hash };
  next();
};

export const requireCsrf: RequestHandler = (req, _res, next) => {
  const provided = req.get('X-CSRF-Token') ?? '';
  const expected = req.auth ? csrfToken(req.auth.token) : '';
  if (
    !expected ||
    !/^[A-Za-z0-9_-]{43}$/.test(provided) ||
    !timingSafeEqual(Buffer.from(provided), Buffer.from(expected))
  ) {
    throw new AppError(
      403,
      'CSRF_INVALID',
      'Your security token is invalid. Reload the page and try again.',
    );
  }
  next();
};

export function requirePage(...pages: Page[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.auth) throw new AppError(401, 'UNAUTHENTICATED', 'Sign in to continue.');
    if (req.auth.user.mustChangePassword)
      throw new AppError(
        403,
        'PASSWORD_CHANGE_REQUIRED',
        'Change your temporary password before continuing.',
      );
    if (!pages.some((page) => canAccess(req.auth!.user, page)))
      throw new AppError(403, 'FORBIDDEN', 'You do not have access to this page.');
    next();
  };
}

export const requireAdmin: RequestHandler = (req, _res, next) => {
  if (!req.auth || req.auth.user.role !== 'admin')
    throw new AppError(403, 'FORBIDDEN', 'Administrator access is required.');
  if (req.auth.user.mustChangePassword)
    throw new AppError(403, 'PASSWORD_CHANGE_REQUIRED', 'Change your password before continuing.');
  next();
};

export async function limitLogin(ip: string, username: string) {
  for (const [kind, value, limit] of [
    ['ip', ip, 30],
    ['username', username, 10],
  ] as const) {
    const key = tokenHash(`${kind}:${value}`);
    const result = await pool.query<{ attempts: number }>(
      `INSERT INTO auth_rate_limits(key,attempts,expires_at) VALUES($1,1,now()+interval '15 minutes')
       ON CONFLICT(key) DO UPDATE SET attempts=CASE WHEN auth_rate_limits.expires_at<now() THEN 1 ELSE auth_rate_limits.attempts+1 END,
       expires_at=CASE WHEN auth_rate_limits.expires_at<now() THEN now()+interval '15 minutes' ELSE auth_rate_limits.expires_at END RETURNING attempts`,
      [key],
    );
    if (result.rows[0]!.attempts > limit)
      throw new AppError(
        429,
        'LOGIN_RATE_LIMIT',
        'Too many sign-in attempts. Try again in 15 minutes.',
      );
  }
  await pool.query('DELETE FROM auth_rate_limits WHERE expires_at < now()');
}
