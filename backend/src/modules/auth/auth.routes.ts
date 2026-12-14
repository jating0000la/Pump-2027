import { Router } from 'express';
import { z } from 'zod';
import { pool } from '../../db/client.ts';
import { AppError } from '../../lib/app-error.ts';
import { audit, transaction } from '../../lib/transaction.ts';
import {
  changePasswordSchema,
  createUserSchema,
  loginSchema,
  updateUserSchema,
} from './auth.schemas.ts';
import {
  clearSessionCookie,
  createSession,
  csrfToken,
  limitLogin,
  publicUser,
  readSessionCookie,
  requireAdmin,
  requireAuth,
  requireCsrf,
  type UserRow,
} from './auth.service.ts';
import { hashPassword, verifyPassword } from './password.ts';

export const authRouter = Router();
authRouter.use((_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});

authRouter.post('/login', async (req, res) => {
  const input = loginSchema.parse(req.body);
  await limitLogin(req.ip ?? 'unknown', input.username);
  const result = await pool.query<UserRow>('SELECT * FROM users WHERE lower(username)=$1', [
    input.username,
  ]);
  const user = result.rows[0];
  const verified = await verifyPassword(input.password, user?.password_hash ?? null);
  if (!user || !user.active || !verified) {
    await transaction((client) =>
      audit(client, null, 'login_failed', 'user', null, { username: input.username }),
    );
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Username or password is incorrect.');
  }
  res.json({ data: await createSession(user, res, readSessionCookie(req)) });
});

authRouter.get('/me', requireAuth, (req, res) => {
  res.json({ data: { user: req.auth!.user, csrfToken: csrfToken(req.auth!.token) } });
});

authRouter.post('/logout', requireAuth, requireCsrf, async (req, res) => {
  await transaction(async (client) => {
    await client.query('DELETE FROM sessions WHERE token_hash=$1', [req.auth!.tokenHash]);
    await audit(client, req.auth!.user.id, 'logout', 'session');
  });
  clearSessionCookie(res);
  res.status(204).send();
});

authRouter.post('/password', requireAuth, requireCsrf, async (req, res) => {
  const input = changePasswordSchema.parse(req.body);
  await limitLogin(req.ip ?? 'unknown', req.auth!.user.username);
  const result = await pool.query<UserRow>('SELECT * FROM users WHERE id=$1', [req.auth!.user.id]);
  const user = result.rows[0]!;
  if (!(await verifyPassword(input.currentPassword, user.password_hash)))
    throw new AppError(400, 'PASSWORD_INCORRECT', 'Current password is incorrect.');
  if (input.currentPassword === input.newPassword)
    throw new AppError(400, 'PASSWORD_UNCHANGED', 'Choose a different new password.');
  const hash = await hashPassword(input.newPassword);
  const updated = await transaction(async (client) => {
    const changed = await client.query<UserRow>(
      'UPDATE users SET password_hash=$1,must_change_password=false,updated_at=now() WHERE id=$2 AND password_hash=$3 RETURNING *',
      [hash, user.id, user.password_hash],
    );
    if (!changed.rows[0])
      throw new AppError(409, 'USER_CHANGED', 'The account changed. Sign in again.');
    await client.query('DELETE FROM sessions WHERE user_id=$1', [user.id]);
    await audit(client, user.id, 'password_changed', 'user', user.id);
    return changed.rows[0];
  });
  res.json({ data: await createSession(updated, res) });
});

export const usersRouter = Router();
usersRouter.use(requireAuth, requireAdmin);
usersRouter.get('/', async (_req, res) => {
  const result = await pool.query<UserRow>(
    'SELECT id,username,role,permissions,active,must_change_password,created_at FROM users ORDER BY username',
  );
  res.json({
    data: result.rows.map((user) => ({
      ...publicUser(user),
      active: user.active,
      createdAt: user.created_at,
    })),
  });
});
usersRouter.post('/', requireCsrf, async (req, res) => {
  const input = createUserSchema.parse(req.body);
  const hash = await hashPassword(input.password);
  const user = await transaction(async (client) => {
    const result = await client.query<UserRow>(
      'INSERT INTO users(username,password_hash,role,permissions) VALUES($1,$2,$3,$4) RETURNING *',
      [input.username, hash, input.role, input.permissions],
    );
    await audit(client, req.auth!.user.id, 'user_created', 'user', result.rows[0]!.id, {
      username: input.username,
      role: input.role,
      permissions: input.permissions,
    });
    return result.rows[0]!;
  });
  res.status(201).json({ data: { ...publicUser(user), active: user.active } });
});
usersRouter.patch('/:id', requireCsrf, async (req, res) => {
  const id = z.uuid().parse(req.params.id);
  const input = updateUserSchema.parse(req.body);
  if (id === req.auth!.user.id && (!input.active || input.role !== 'admin'))
    throw new AppError(400, 'SELF_LOCKOUT', 'You cannot remove your own administrator access.');
  const hash = input.password ? await hashPassword(input.password) : null;
  const user = await transaction(async (client) => {
    await client.query('SELECT pg_advisory_xact_lock(736027,1)');
    const existing = await client.query<UserRow>('SELECT * FROM users WHERE id=$1 FOR UPDATE', [
      id,
    ]);
    if (!existing.rows[0]) throw new AppError(404, 'USER_NOT_FOUND', 'User not found.');
    if (existing.rows[0].role === 'admin' && (!input.active || input.role !== 'admin')) {
      const count = await client.query<{ count: number }>(
        "SELECT count(*)::int AS count FROM users WHERE role='admin' AND active=true",
      );
      if (count.rows[0]!.count <= 1)
        throw new AppError(400, 'LAST_ADMIN', 'Keep at least one active administrator.');
    }
    const result = await client.query<UserRow>(
      'UPDATE users SET role=$1,permissions=$2,active=$3,password_hash=coalesce($4,password_hash),must_change_password=CASE WHEN $4::text IS NULL THEN must_change_password ELSE true END,updated_at=now() WHERE id=$5 RETURNING *',
      [input.role, input.permissions, input.active, hash, id],
    );
    await client.query('DELETE FROM sessions WHERE user_id=$1', [id]);
    await audit(client, req.auth!.user.id, 'user_updated', 'user', id, {
      role: input.role,
      permissions: input.permissions,
      active: input.active,
      passwordReset: Boolean(hash),
    });
    return result.rows[0]!;
  });
  res.json({ data: { ...publicUser(user), active: user.active } });
});
usersRouter.get('/audit', async (_req, res) => {
  const result = await pool.query(
    'SELECT e.id,e.action,e.entity,e.entity_id AS "entityId",e.details,e.created_at AS "createdAt",u.username FROM audit_events e LEFT JOIN users u ON u.id=e.actor_id ORDER BY e.created_at DESC LIMIT 200',
  );
  res.json({ data: result.rows });
});
