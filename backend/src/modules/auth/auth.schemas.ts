import { z } from 'zod';
import { PAGES } from './auth.types.ts';

export const usernameSchema = z
  .string()
  .trim()
  .regex(
    /^[a-zA-Z0-9][a-zA-Z0-9_.-]{2,39}$/,
    'Use 3–40 letters, numbers, dots, underscores, or hyphens',
  )
  .transform((value) => value.toLowerCase());
export const passwordSchema = z
  .string()
  .min(15, 'Use at least 15 characters')
  .max(128, 'Use at most 128 characters');
export const loginSchema = z
  .object({ username: usernameSchema, password: z.string().min(1).max(128) })
  .strict();
export const createUserSchema = z
  .object({
    username: usernameSchema,
    password: passwordSchema,
    role: z.enum(['admin', 'collector']),
    permissions: z
      .array(z.enum(PAGES))
      .max(PAGES.length)
      .transform((value) => [...new Set(value)]),
  })
  .strict();
export const updateUserSchema = createUserSchema
  .omit({ username: true, password: true })
  .extend({ active: z.boolean(), password: passwordSchema.optional() })
  .strict();
export const changePasswordSchema = z
  .object({ currentPassword: z.string().min(1).max(128), newPassword: passwordSchema })
  .strict();
