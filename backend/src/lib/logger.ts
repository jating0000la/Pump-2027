import pino from 'pino';
import { env } from '../config/env.ts';

export const logger = pino({
  level: env.LOG_LEVEL,
  base: { service: 'pump-api' },
  timestamp: pino.stdTimeFunctions.isoTime,
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'req.headers["x-csrf-token"]',
      'res.headers["set-cookie"]',
      'password',
      'passwordHash',
      'currentPassword',
      'newPassword',
    ],
    censor: '[redacted]',
  },
  transport:
    env.NODE_ENV === 'development'
      ? {
          target: 'pino-pretty',
          options: {
            colorize: true,
            translateTime: 'SYS:HH:mm:ss',
            ignore: 'pid,hostname,service',
            singleLine: true,
          },
        }
      : undefined,
});
