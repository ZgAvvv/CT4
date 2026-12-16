import { ERROR_CODES } from './constants.js';

export class AppError extends Error {
  public readonly code: string;
  public readonly statusCode: number;
  public readonly details?: unknown;

  constructor(message: string, code: string, statusCode: number, details?: unknown) {
    super(message);
    this.name = this.constructor.name;
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
    Error.captureStackTrace(this, this.constructor);
  }
}

export class ValidationError extends AppError {
  constructor(message = 'Validation failed', details?: unknown) {
    super(message, ERROR_CODES.VALIDATION_ERROR, 400, details);
  }
}

export class AuthenticationError extends AppError {
  constructor(message = 'Authentication required') {
    super(message, ERROR_CODES.AUTHENTICATION_REQUIRED, 401);
  }
}

export class AuthorizationError extends AppError {
  constructor(message = 'Access denied') {
    super(message, ERROR_CODES.AUTHORIZATION_FAILED, 403);
  }
}

export class NotFoundError extends AppError {
  constructor(resource = 'Resource') {
    super(`${resource} not found`, ERROR_CODES.RESOURCE_NOT_FOUND, 404);
  }
}

export class ConflictError extends AppError {
  constructor(message = 'Resource conflict') {
    super(message, ERROR_CODES.RESOURCE_CONFLICT, 409);
  }
}

export class InternalError extends AppError {
  constructor(message = 'Internal server error', details?: unknown) {
    super(message, ERROR_CODES.INTERNAL_ERROR, 500, details);
  }
}

export class ServiceUnavailableError extends AppError {
  constructor(message = 'Service temporarily unavailable') {
    super(message, ERROR_CODES.SERVICE_UNAVAILABLE, 503);
  }
}

export class RateLimitedError extends AppError {
  constructor(message = 'Too many requests', retryAfter?: number) {
    super(message, ERROR_CODES.RATE_LIMITED, 429, { retryAfter });
  }
}

export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError;
}

export function toAppError(error: unknown): AppError {
  if (isAppError(error)) return error;
  if (error instanceof Error) return new InternalError(error.message);
  return new InternalError('Unknown error');
}
