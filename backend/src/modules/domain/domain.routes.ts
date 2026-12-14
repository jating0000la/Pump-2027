import { Router } from 'express';
import { z } from 'zod';
import { AppError } from '../../lib/app-error.ts';
import { transaction } from '../../lib/transaction.ts';
import { requireAdmin, requireAuth, requireCsrf } from '../auth/auth.service.ts';
import { importLegacy } from './legacy-import.ts';
import {
  canRead,
  listResource,
  removeResource,
  resources,
  saveResource,
} from './domain.service.ts';

export const domainRouter = Router();
domainRouter.use(requireAuth);
domainRouter.use((req, _res, next) => {
  if (req.auth!.user.mustChangePassword)
    throw new AppError(
      403,
      'PASSWORD_CHANGE_REQUIRED',
      'Change your temporary password before continuing.',
    );
  next();
});

const snapshotKeys = {
  tanks: 'tanks',
  'fuel-rates': 'rates',
  'nozzle-entries': 'nozzleEntries',
  'fuel-in-entries': 'fuelInEntries',
  'dip-tests': 'dipTests',
  'opening-stocks': 'openingStocks',
  'payment-collections': 'collections',
} as const;
domainRouter.post('/import-browser', requireAdmin, requireCsrf, async (req, res) => {
  res
    .status(201)
    .json({ data: await transaction((client) => importLegacy(client, req.body, req.auth!.user)) });
});
domainRouter.get('/data', async (req, res) => {
  const data = await transaction(async (client) => {
    await client.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');
    const result: Record<string, unknown> = {};
    for (const resource of resources)
      result[snapshotKeys[resource]] = canRead(req.auth!.user, resource)
        ? await listResource(client, resource)
        : [];
    return result;
  });
  res.json({ data });
});
domainRouter.get('/:resource', async (req, res) => {
  const resource = z.enum(resources).parse(req.params.resource);
  if (!canRead(req.auth!.user, resource))
    throw new AppError(403, 'FORBIDDEN', 'You do not have access to these records.');
  res.json({ data: await transaction((client) => listResource(client, resource)) });
});
domainRouter.post('/:resource', requireCsrf, async (req, res) => {
  const resource = z.enum(resources).parse(req.params.resource);
  const id = await transaction((client) =>
    saveResource(client, resource, req.body, req.auth!.user),
  );
  res.status(201).json({ data: { id } });
});
domainRouter.patch('/:resource/:id', requireCsrf, async (req, res) => {
  if (req.params.resource !== 'tanks')
    throw new AppError(405, 'METHOD_NOT_ALLOWED', 'This resource does not support editing by id.');
  const id = z.uuid().parse(req.params.id);
  await transaction((client) => saveResource(client, 'tanks', req.body, req.auth!.user, id));
  res.json({ data: { id } });
});
domainRouter.delete('/:resource/:id', requireCsrf, async (req, res) => {
  const resource = z.enum(resources).parse(req.params.resource);
  const id = z.uuid().parse(req.params.id);
  await transaction((client) => removeResource(client, resource, id, req.auth!.user));
  res.status(204).send();
});
