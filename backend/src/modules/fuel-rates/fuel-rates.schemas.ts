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

export const upsertFuelRateSchema = z.object({
  shiftDate: shiftDateSchema,
  fuelName: z.string().trim().min(1, 'Fuel name is required').max(80, 'Fuel name is too long'),
  ratePerLiter: z
    .number()
    .positive('Rate must be greater than 0')
    .max(100_000, 'Rate must be 1,00,000 or less')
    .multipleOf(0.01, 'Rate supports at most 2 decimal places'),
});

export const fuelRateIdSchema = z.object({
  id: z.uuid('Fuel rate id must be a valid UUID'),
});

export type UpsertFuelRateInput = z.infer<typeof upsertFuelRateSchema>;
