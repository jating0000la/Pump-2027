import { Router } from 'express';
import { AppError } from '../../lib/app-error.ts';
import { fuelInEntriesRepository } from './fuel-in-entries.repository.ts';
import { createFuelInEntrySchema, fuelInEntryIdSchema } from './fuel-in-entries.schemas.ts';

export const fuelInEntriesRouter = Router();

fuelInEntriesRouter.get('/', async (_req, res) => {
  const items = await fuelInEntriesRepository.list();
  res.json({ data: items });
});

/** Append a purchase or testing entry to the fuel-in log. */
fuelInEntriesRouter.post('/', async (req, res) => {
  const input = createFuelInEntrySchema.parse(req.body);
  const entry = await fuelInEntriesRepository.create(input);
  res.status(201).json({ data: entry });
});

fuelInEntriesRouter.delete('/:id', async (req, res) => {
  const { id } = fuelInEntryIdSchema.parse(req.params);
  const deleted = await fuelInEntriesRepository.remove(id);

  if (!deleted) {
    throw new AppError(404, 'FUEL_IN_ENTRY_NOT_FOUND', 'Fuel in entry not found');
  }

  res.status(204).send();
});
