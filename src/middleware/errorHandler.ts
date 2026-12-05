import { NextFunction, Request, Response } from 'express';
import { Prisma } from '@prisma/client';
import { ZodError } from 'zod';
import { env } from '../config/env';
import { AppError } from '../utils/AppError';

interface ErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details: unknown;
  };
}

function sendError(
  res: Response,
  statusCode: number,
  code: string,
  message: string,
  details: unknown = null
): void {
  const payload: ErrorResponse = {
    success: false,
    error: {
      code,
      message,
      details,
    },
  };
  res.status(statusCode).json(payload);
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    sendError(res, err.statusCode, err.code, err.message, err.details);
    return;
  }

  if (err instanceof ZodError) {
    const fieldDetails = err.issues.map((issue) => ({
      path: issue.path.join('.'),
      message: issue.message,
    }));
    sendError(res, 400, 'VALIDATION_ERROR', 'Validation failed', fieldDetails);
    return;
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      sendError(res, 409, 'CONFLICT', 'Resource already exists');
      return;
    }
    if (err.code === 'P2025') {
      sendError(res, 404, 'NOT_FOUND', 'Resource not found');
      return;
    }
    if (err.code === 'P2003') {
      sendError(res, 409, 'CONFLICT', 'Operation violates a foreign key constraint');
      return;
    }
  }

  if (err instanceof Error) {
    if (err.name === 'TokenExpiredError' || err.name === 'JsonWebTokenError') {
      sendError(res, 401, 'UNAUTHORIZED', 'Invalid or expired token');
      return;
    }

    if (err instanceof SyntaxError && 'status' in err && (err as { status?: number }).status === 400) {
      sendError(res, 400, 'BAD_REQUEST', 'Malformed JSON body');
      return;
    }
  }

  console.error('Unexpected error:', err);

  const isDev = env.NODE_ENV === 'development';
  const details = isDev && err instanceof Error ? { stack: err.stack } : null;
  const message = isDev && err instanceof Error ? err.message : 'Internal server error';

  sendError(res, 500, 'INTERNAL_ERROR', message, details);
}
