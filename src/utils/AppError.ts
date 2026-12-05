export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details: unknown;
  public readonly isOperational: boolean;

  constructor(
    statusCode: number,
    code: string,
    message: string,
    details: unknown = null
  ) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.isOperational = true;
    Object.setPrototypeOf(this, new.target.prototype);
  }

  static badRequest(message = 'Bad request', code = 'BAD_REQUEST', details: unknown = null): AppError {
    return new AppError(400, code, message, details);
  }

  static unauthorized(message = 'Unauthorized', code = 'UNAUTHORIZED', details: unknown = null): AppError {
    return new AppError(401, code, message, details);
  }

  static forbidden(message = 'Forbidden', code = 'FORBIDDEN', details: unknown = null): AppError {
    return new AppError(403, code, message, details);
  }

  static notFound(message = 'Resource not found', code = 'NOT_FOUND', details: unknown = null): AppError {
    return new AppError(404, code, message, details);
  }

  static conflict(message = 'Conflict', code = 'CONFLICT', details: unknown = null): AppError {
    return new AppError(409, code, message, details);
  }
}
