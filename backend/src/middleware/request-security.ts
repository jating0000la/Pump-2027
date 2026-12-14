import type { RequestHandler } from 'express';
import { env } from '../config/env.ts';
import { AppError } from '../lib/app-error.ts';

const origins = new Set(env.CORS_ORIGIN.split(',').map((origin) => origin.trim()));
export const requestSecurity: RequestHandler = (req, res, next) => {
  if (req.path.startsWith('/api/')) res.setHeader('Cache-Control', 'no-store');
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  if (
    !origins.has(req.get('Origin') ?? '') ||
    req.get('Sec-Fetch-Site') === 'cross-site' ||
    req.get('X-Pump-Request') !== '1'
  ) {
    throw new AppError(403, 'ORIGIN_FORBIDDEN', 'This request origin is not allowed.');
  }
  if (req.method !== 'DELETE' && !req.is('application/json'))
    throw new AppError(415, 'JSON_REQUIRED', 'Send requests as application/json.');
  next();
};
