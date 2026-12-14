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

const dimensionSchema = z
  .number()
  .positive('Tank dimension must be greater than 0')
  .max(10_000, 'Tank dimension must be 10,000 cm or less');

export const createDipTestSchema = z
  .object({
    shiftDate: shiftDateSchema,
    tank: z.string().trim().min(1, 'Tank is required').max(120, 'Tank name is too long'),
    fuel: z.string().trim().min(1, 'Fuel is required').max(80, 'Fuel name is too long'),
    diameterCm: dimensionSchema,
    lengthCm: dimensionSchema,
    dipCm: z
      .number()
      .nonnegative('Dip must be zero or greater')
      .max(10_000, 'Dip must be 10,000 cm or less'),
  })
  .refine((value) => value.dipCm <= value.diameterCm, {
    path: ['dipCm'],
    message: 'Dip cannot exceed the tank diameter',
  });

export const dipTestIdSchema = z.object({
  id: z.uuid('Dip test id must be a valid UUID'),
});

export type CreateDipTestInput = z.infer<typeof createDipTestSchema>;
