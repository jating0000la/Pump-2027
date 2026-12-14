import type { ErrorRequestHandler, Response } from 'express';
import { ZodError } from 'zod';
import { env } from '../config/env.ts';
import { AppError } from '../lib/app-error.ts';
import { logger } from '../lib/logger.ts';

function requestIdOf(res: Response): string | undefined {
  const value = res.getHeader('x-request-id');
  return typeof value === 'string' ? value : undefined;
}

export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  const requestId = requestIdOf(res);

  // The response has already started; we cannot send a JSON error anymore.
  if (res.headersSent) {
    logger.error({ err, requestId }, 'Error occurred after response headers were sent');
    _next(err);
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Request validation failed',
        details: err.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
        requestId,
      },
    });
    return;
  }

  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        ...(err.details === undefined ? {} : { details: err.details }),
        requestId,
      },
    });
    return;
  }

  const databaseCode = (err as { code?: unknown })?.code;
  if (databaseCode === '23505' || databaseCode === '23503' || databaseCode === '23514') {
    res
      .status(409)
      .json({
        error: {
          code: 'DATA_CONFLICT',
          message: 'This change conflicts with an existing record or a data validation rule.',
          requestId,
        },
      });
    return;
  }

  // Malformed JSON is rejected by express.json() before it reaches a route.
  if (err instanceof SyntaxError && 'body' in err) {
    res.status(400).json({
      error: {
        code: 'INVALID_JSON',
        message: 'Request body is not valid JSON',
        requestId,
      },
    });
    return;
  }

  const statusCandidate =
    (err as { status?: unknown; statusCode?: unknown }).status ??
    (err as { statusCode?: unknown }).statusCode;
  const statusCode =
    typeof statusCandidate === 'number' && statusCandidate >= 400 && statusCandidate < 600
      ? statusCandidate
      : 500;

  if (statusCode >= 500) {
    logger.error(
      { err, requestId, method: req.method, url: req.originalUrl },
      'Unhandled request error',
    );
  }

  const message =
    statusCode >= 500 && env.NODE_ENV === 'production'
      ? 'Internal server error'
      : err instanceof Error
        ? err.message
        : 'Internal server error';

  res.status(statusCode).json({
    error: {
      code: statusCode >= 500 ? 'INTERNAL_ERROR' : 'REQUEST_ERROR',
      message,
      requestId,
    },
  });
};
