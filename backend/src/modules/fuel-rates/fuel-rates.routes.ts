import { Router } from 'express';
import { AppError } from '../../lib/app-error.ts';
import { fuelRatesRepository } from './fuel-rates.repository.ts';
import { fuelRateIdSchema, upsertFuelRateSchema } from './fuel-rates.schemas.ts';

export const fuelRatesRouter = Router();

fuelRatesRouter.get('/', async (_req, res) => {
  const items = await fuelRatesRepository.list();
  res.json({ data: items });
});

/** Create the rate for a fuel + shift date, or update it when it already exists. */
fuelRatesRouter.post('/', async (req, res) => {
  const input = upsertFuelRateSchema.parse(req.body);
  const rate = await fuelRatesRepository.upsert(input);
  res.status(201).json({ data: rate });
});

fuelRatesRouter.delete('/:id', async (req, res) => {
  const { id } = fuelRateIdSchema.parse(req.params);
  const deleted = await fuelRatesRepository.remove(id);

  if (!deleted) {
    throw new AppError(404, 'FUEL_RATE_NOT_FOUND', 'Fuel rate not found');
  }

  res.status(204).send();
});
