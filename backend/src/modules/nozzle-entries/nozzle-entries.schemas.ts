import { z } from 'zod';

const shiftDateSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Shift date must use YYYY-MM-DD format')
  .refine((value) => {
    const [yearPart = '', monthPart = '', dayPart = ''] = value.split('-');
    const year = Number(yearPart);
    const month = Number(monthPart);
    const day = Number(dayPart);
    const parsed = new Date(Date.UTC(year, month - 1, day));

    return (
      parsed.getUTCFullYear() === year &&
      parsed.getUTCMonth() === month - 1 &&
      parsed.getUTCDate() === day
    );
  }, 'Shift date must be a real calendar date');

export const upsertNozzleEntrySchema = z.object({
  shiftDate: shiftDateSchema,
  tank: z.string().trim().min(1, 'Tank is required').max(120, 'Tank name is too long'),
  fuel: z.string().trim().min(1, 'Fuel is required').max(80, 'Fuel name is too long'),
  nozzle: z.string().trim().min(1, 'Nozzle is required').max(60, 'Nozzle is too long'),
  currentReading: z
    .number()
    .nonnegative('Reading must be zero or greater')
    .max(99_999_999, 'Reading is too large')
    .multipleOf(0.001, 'Reading supports at most 3 decimal places'),
});

export const nozzleEntryIdSchema = z.object({
  id: z.uuid('Nozzle entry id must be a valid UUID'),
});

export type UpsertNozzleEntryInput = z.infer<typeof upsertNozzleEntrySchema>;
