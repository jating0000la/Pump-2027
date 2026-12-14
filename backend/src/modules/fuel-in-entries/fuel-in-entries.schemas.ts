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

export const createFuelInEntrySchema = z
  .object({
    shiftDate: shiftDateSchema,
    tank: z.string().trim().min(1, 'Tank is required').max(120, 'Tank name is too long'),
    fuel: z.string().trim().min(1, 'Fuel is required').max(80, 'Fuel name is too long'),
    qty: z
      .number()
      .positive('Quantity must be greater than 0')
      .max(100_000, 'Quantity must be 1,00,000 L or less')
      .multipleOf(0.001, 'Quantity supports at most 3 decimal places'),
    purpose: z.enum(['Purchase', 'Testing']),
    invoiceNo: z.string().trim().max(60, 'Invoice no is too long').optional(),
    nozzle: z.string().trim().max(60, 'Nozzle is too long').optional(),
  })
  .superRefine((value, ctx) => {
    if (value.purpose === 'Purchase' && !value.invoiceNo) {
      ctx.addIssue({
        code: 'custom',
        path: ['invoiceNo'],
        message: 'Invoice no is required for a purchase',
      });
    }

    if (value.purpose === 'Testing' && !value.nozzle) {
      ctx.addIssue({
        code: 'custom',
        path: ['nozzle'],
        message: 'Nozzle is required for testing',
      });
    }
  });

export const fuelInEntryIdSchema = z.object({
  id: z.uuid('Fuel in entry id must be a valid UUID'),
});

export type CreateFuelInEntryInput = z.infer<typeof createFuelInEntrySchema>;
