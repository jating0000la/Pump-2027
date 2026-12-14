import { desc, eq } from 'drizzle-orm';
import { db } from '../../db/client.ts';
import { tasks, type Task } from '../../db/schema.ts';
import type { CreateTaskInput, UpdateTaskInput } from './tasks.schemas.ts';

export const tasksRepository = {
  async list(): Promise<Task[]> {
    return db.select().from(tasks).orderBy(desc(tasks.createdAt)).limit(100);
  },

  async findById(id: string): Promise<Task | null> {
    const [task] = await db.select().from(tasks).where(eq(tasks.id, id)).limit(1);
    return task ?? null;
  },

  async create(input: CreateTaskInput): Promise<Task> {
    const [task] = await db
      .insert(tasks)
      .values({
        title: input.title,
        description: input.description,
        completed: input.completed ?? false,
      })
      .returning();

    if (!task) {
      throw new Error('Task insert did not return a row');
    }

    return task;
  },

  async update(id: string, input: UpdateTaskInput): Promise<Task | null> {
    const [task] = await db
      .update(tasks)
      .set({ ...input, updatedAt: new Date() })
      .where(eq(tasks.id, id))
      .returning();

    return task ?? null;
  },

  async remove(id: string): Promise<boolean> {
    const [deleted] = await db.delete(tasks).where(eq(tasks.id, id)).returning({ id: tasks.id });
    return deleted !== undefined;
  },
};
