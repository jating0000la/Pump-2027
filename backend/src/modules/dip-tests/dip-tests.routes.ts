import { Router } from 'express';
import { AppError } from '../../lib/app-error.ts';
import { dipTestsRepository } from './dip-tests.repository.ts';
import { createDipTestSchema, dipTestIdSchema } from './dip-tests.schemas.ts';

export const dipTestsRouter = Router();

dipTestsRouter.get('/', async (_req, res) => {
  const items = await dipTestsRepository.list();
  res.json({ data: items });
});

/**
 * Record a dip measurement. The litre volume is derived from the tank
 * diameter, length, and measured dip depth, then stored as a snapshot.
 */
dipTestsRouter.post('/', async (req, res) => {
  const input = createDipTestSchema.parse(req.body);
  const entry = await dipTestsRepository.create(input);
  res.status(201).json({ data: entry });
});

dipTestsRouter.delete('/:id', async (req, res) => {
  const { id } = dipTestIdSchema.parse(req.params);
  const deleted = await dipTestsRepository.remove(id);

  if (!deleted) {
    throw new AppError(404, 'DIP_TEST_NOT_FOUND', 'Dip test not found');
  }

  res.status(204).send();
});
