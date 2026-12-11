import type { NextFunction, Request, Response } from 'express';
import { DomainError, type DomainErrorCode } from '../domain/errors.ts';
import { AppError } from '../lib/errors.ts';
import { logger } from '../lib/logger.ts';

const DOMAIN_STATUS: Partial<Record<DomainErrorCode, number>> = {
  FORBIDDEN: 403,
  NOT_ASSIGNED_TECHNICIAN: 403,
  REASON_REQUIRED: 400,
};

interface PrismaLikeError {
  name?: string;
  code?: string;
  meta?: { target?: unknown; modelName?: string };
}

function fromPrisma(err: PrismaLikeError): AppError | null {
  if (err.name === 'PrismaClientKnownRequestError') {
    switch (err.code) {
      case 'P2002':
        return new AppError(409, 'CONFLICT', 'A record with these details already exists.', { target: err.meta?.target });
      case 'P2003':
        return new AppError(409, 'CONFLICT', 'This record is linked to other records and cannot be changed this way.');
      case 'P2025':
        return new AppError(404, 'NOT_FOUND', 'Record not found.');
      default:
        return null;
    }
  }
  if (err.name === 'PrismaClientInitializationError' || err.code === 'ECONNREFUSED') {
    return new AppError(503, 'SERVICE_UNAVAILABLE', 'The database is unavailable. Please try again shortly.');
  }
  return null;
}

/** Errors from Express/body-parser that carry a safe 4xx status and message (http-errors with expose). */
function isClientHttpError(err: unknown): err is { status: number; message: string } {
  const e = err as { status?: unknown; expose?: unknown };
  return typeof e?.status === 'number' && e.status >= 400 && e.status < 500 && e.expose === true;
}

export function notFoundHandler(req: Request, res: Response) {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: `No route for ${req.method} ${req.path}` } });
}

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  let appError: AppError;
  if (err instanceof AppError) appError = err;
  else if (err instanceof DomainError) appError = new AppError(DOMAIN_STATUS[err.code] ?? 422, err.code, err.message, err.details);
  else if (err instanceof SyntaxError && 'body' in err) appError = new AppError(400, 'INVALID_JSON', 'Request body is not valid JSON.');
  else if ((err as { type?: string })?.type === 'entity.too.large') appError = new AppError(413, 'PAYLOAD_TOO_LARGE', 'The upload is too large.');
  else if (isClientHttpError(err)) appError = new AppError(err.status, 'BAD_REQUEST', err.message);
  else appError = fromPrisma(err as PrismaLikeError) ?? new AppError(500, 'INTERNAL_ERROR', 'Something went wrong.');

  if (appError.status >= 500) {
    // Log the error message and stack, never the request body (may contain personal data).
    logger.error({ err, method: req.method, path: req.path, userId: req.user?.id }, 'Request failed');
  }
  res.status(appError.status).json({
    error: { code: appError.code, message: appError.message, ...(appError.details ? { details: appError.details } : {}) },
  });
}
