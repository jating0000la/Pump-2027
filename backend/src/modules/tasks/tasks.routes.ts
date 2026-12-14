import { Router } from 'express';
import { AppError } from '../../lib/app-error.ts';
import { tasksRepository } from './tasks.repository.ts';
import { createTaskSchema, taskIdSchema, updateTaskSchema } from './tasks.schemas.ts';

/**
 * Example CRUD module. Copy this folder as the starting point for a real feature.
 * Express 5 forwards rejected promises to the error handler automatically.
 */
export const tasksRouter = Router();

tasksRouter.get('/', async (_req, res) => {
  const items = await tasksRepository.list();
  res.json({ data: items });
});

tasksRouter.post('/', async (req, res) => {
  const input = createTaskSchema.parse(req.body);
  const task = await tasksRepository.create(input);
  res.status(201).json({ data: task });
});

tasksRouter.get('/:id', async (req, res) => {
  const { id } = taskIdSchema.parse(req.params);
  const task = await tasksRepository.findById(id);

  if (!task) {
    throw new AppError(404, 'TASK_NOT_FOUND', 'Task not found');
  }

  res.json({ data: task });
});

tasksRouter.patch('/:id', async (req, res) => {
  const { id } = taskIdSchema.parse(req.params);
  const input = updateTaskSchema.parse(req.body);
  const task = await tasksRepository.update(id, input);

  if (!task) {
    throw new AppError(404, 'TASK_NOT_FOUND', 'Task not found');
  }

  res.json({ data: task });
});

tasksRouter.delete('/:id', async (req, res) => {
  const { id } = taskIdSchema.parse(req.params);
  const deleted = await tasksRepository.remove(id);

  if (!deleted) {
    throw new AppError(404, 'TASK_NOT_FOUND', 'Task not found');
  }

  res.status(204).send();
});
