import { Router } from 'express';
import { AppError } from '../../lib/app-error.ts';
import { openingStocksRepository } from './opening-stocks.repository.ts';
import {
  openingStockIdSchema,
  upsertOpeningStockSchema,
} from './opening-stocks.schemas.ts';

export const openingStocksRouter = Router();

openingStocksRouter.get('/', async (_req, res) => {
  const items = await openingStocksRepository.list();
  res.json({ data: items });
});

/**
 * Record opening stock for a tank + shift date, or update it when the pair
 * already exists.
 */
openingStocksRouter.post('/', async (req, res) => {
  const input = upsertOpeningStockSchema.parse(req.body);
  const entry = await openingStocksRepository.upsert(input);
  res.status(201).json({ data: entry });
});

openingStocksRouter.delete('/:id', async (req, res) => {
  const { id } = openingStockIdSchema.parse(req.params);
  const deleted = await openingStocksRepository.remove(id);

  if (!deleted) {
    throw new AppError(
      404,
      'OPENING_STOCK_NOT_FOUND',
      'Opening stock entry not found',
    );
  }

  res.status(204).send();
});
