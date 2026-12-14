import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { config as loadDotenv } from 'dotenv';
import { z } from 'zod';

const backendDir = fileURLToPath(new URL('../..', import.meta.url));

// Works whether the process starts in backend/ (npm, PM2) or the repo root.
loadDotenv({
  path: [path.join(process.cwd(), '.env'), path.join(backendDir, '.env')],
  quiet: true,
});

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().min(1).default('127.0.0.1'),
  PORT: z.coerce.number().int().positive().max(65535).default(4000),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  DB_POOL_MAX: z.coerce.number().int().positive().max(100).default(10),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  AUTH_SECRET: z
    .string()
    .min(43, 'AUTH_SECRET must contain at least 43 characters')
    .default(process.env.NODE_ENV === 'production' ? '' : randomBytes(32).toString('base64url')),
  SESSION_HOURS: z.coerce.number().int().min(1).max(24).default(8),
  SESSION_IDLE_MINUTES: z.coerce.number().int().min(5).max(120).default(30),
  APP_TIMEZONE: z
    .string()
    .default('Asia/Kolkata')
    .refine((zone) => {
      try {
        return Boolean(
          new Intl.DateTimeFormat('en', { timeZone: zone }).resolvedOptions().timeZone,
        );
      } catch {
        return false;
      }
    }, 'Invalid IANA time zone'),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(10).default(1),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration:\n');
  console.error(z.prettifyError(parsed.error));
  process.exit(1);
}

export const env = parsed.data;
if (env.NODE_ENV === 'production' && /REPLACE|CHANGE_ME/i.test(env.AUTH_SECRET))
  throw new Error('Replace AUTH_SECRET with a cryptographically random value before production.');
for (const origin of env.CORS_ORIGIN.split(',').map((value) => value.trim())) {
  const url = new URL(origin);
  if (
    url.origin !== origin ||
    (url.protocol !== 'http:' && url.protocol !== 'https:') ||
    (env.NODE_ENV === 'production' && url.protocol !== 'https:')
  ) {
    throw new Error('CORS_ORIGIN must contain exact origins; production requires HTTPS.');
  }
}
export type Env = typeof env;
