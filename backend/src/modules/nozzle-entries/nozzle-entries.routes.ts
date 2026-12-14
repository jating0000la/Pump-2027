import { Router } from 'express';
import { AppError } from '../../lib/app-error.ts';
import { nozzleEntriesRepository } from './nozzle-entries.repository.ts';
import { nozzleEntryIdSchema, upsertNozzleEntrySchema } from './nozzle-entries.schemas.ts';

export const nozzleEntriesRouter = Router();

nozzleEntriesRouter.get('/', async (_req, res) => {
  const items = await nozzleEntriesRepository.list();
  res.json({ data: items });
});

/**
 * Record a nozzle reading for a shift date. The previous reading is derived
 * from the last earlier entry for the same nozzle, and sale qty is computed.
 * Saving the same nozzle + shift date updates the row.
 */
nozzleEntriesRouter.post('/', async (req, res) => {
  const input = upsertNozzleEntrySchema.parse(req.body);
  const entry = await nozzleEntriesRepository.upsert(input);
  res.status(201).json({ data: entry });
});

nozzleEntriesRouter.delete('/:id', async (req, res) => {
  const { id } = nozzleEntryIdSchema.parse(req.params);
  const deleted = await nozzleEntriesRepository.remove(id);

  if (!deleted) {
    throw new AppError(404, 'NOZZLE_ENTRY_NOT_FOUND', 'Nozzle entry not found');
  }

  res.status(204).send();
});
