/**
 * Global error handling middleware for the crowdfunding API
 */

import { Request, Response, NextFunction } from 'express';
import { 
  AppError, 
  isOperationalError, 
  normalizeError,
  ERROR_CODES,
  ERROR_MESSAGES 
} from '../utils/errors';
import { createErrorResponse } from '../utils/responses';
import { logger } from '../utils/logger';

/**
 * Global error handling middleware
 * This should be the last middleware in the chain
 */
export const globalErrorHandler = (
  error: Error,
  req: Request,
  res: Response,
  _next: NextFunction
): void => {
  // Normalize the error to AppError
  const normalizedError = normalizeError(error);
  
  // Extract request metadata
  const requestId = req.headers['x-request-id'] as string;
  const userId = (req as any).user?.id;
  const ip = req.ip || req.connection.remoteAddress;
  const userAgent = req.headers['user-agent'];

  // Log the error with context
  logger.error(
    `API Error: ${normalizedError.message}`,
    normalizedError,
    {
      url: req.url,
      method: req.method,
      body: req.body,
      query: req.query,
      params: req.params,
      statusCode: normalizedError.statusCode
    },
    {
      requestId,
      userId,
      ip,
      userAgent
    }
  );

  // Don't expose internal errors in production
  const isProduction = process.env['NODE_ENV'] === 'production';
  const shouldExposeDetails = !isProduction || isOperationalError(normalizedError);

  // Create error response
  const errorResponse = createErrorResponse(
    normalizedError.code,
    shouldExposeDetails ? normalizedError.message : ERROR_MESSAGES[normalizedError.code as keyof typeof ERROR_MESSAGES] || 'An error occurred',
    shouldExposeDetails ? normalizedError.details : undefined
  );

  // Add request ID to response for debugging
  if (requestId) {
    (errorResponse as any).requestId = requestId;
  }

  // Send error response
  res.status(normalizedError.statusCode).json(errorResponse);
};

/**
 * Handle 404 errors for unmatched routes
 */
export const notFoundHandler = (req: Request, _res: Response, next: NextFunction): void => {
  const error = new AppError(
    `Route ${req.method} ${req.path} not found`,
    404,
    ERROR_CODES.NOT_FOUND
  );

  logger.warn(
    `404 Not Found: ${req.method} ${req.path}`,
    {
      url: req.url,
      method: req.method,
      ip: req.ip,
      userAgent: req.headers['user-agent']
    },
    {
      requestId: req.headers['x-request-id'] as string
    }
  );

  next(error);
};

/**
 * Handle async errors in route handlers
 */
export const asyncErrorHandler = (fn: Function) => {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
};

/**
 * Authentication error handler
 */
export const handleAuthError = (error: any, req: Request): AppError => {
  const ip = req.ip || req.connection.remoteAddress;
  
  // Handle Supabase auth errors
  if (error.message?.includes('JWT')) {
    logger.authError('JWT token error', undefined, ip, error);
    return new AppError(
      'Invalid or expired authentication token',
      401,
      ERROR_CODES.INVALID_TOKEN
    );
  }

  if (error.message?.includes('expired')) {
    logger.authError('Token expired', undefined, ip, error);
    return new AppError(
      'Authentication token has expired',
      401,
      ERROR_CODES.TOKEN_EXPIRED
    );
  }

  if (error.status === 401 || error.statusCode === 401) {
    logger.authError('Authentication failed', undefined, ip, error);
    return new AppError(
      'Authentication required',
      401,
      ERROR_CODES.AUTHENTICATION_ERROR
    );
  }

  if (error.status === 403 || error.statusCode === 403) {
    logger.authError('Authorization failed', undefined, ip, error);
    return new AppError(
      'Access denied',
      403,
      ERROR_CODES.AUTHORIZATION_ERROR
    );
  }

  return normalizeError(error);
};

/**
 * Database error handler
 */
export const handleDatabaseError = (error: any, operation: string): AppError => {
  logger.databaseError(operation, error);

  // Handle specific database errors
  if (error.code === '23505') { // Unique constraint violation
    return new AppError(
      'Resource already exists',
      409,
      ERROR_CODES.CONFLICT_ERROR,
      true,
      { constraint: error.constraint }
    );
  }

  if (error.code === '23503') { // Foreign key constraint violation
    return new AppError(
      'Referenced resource does not exist',
      400,
      ERROR_CODES.VALIDATION_ERROR,
      true,
      { constraint: error.constraint }
    );
  }

  if (error.code === '23502') { // Not null constraint violation
    return new AppError(
      'Required field is missing',
      400,
      ERROR_CODES.VALIDATION_ERROR,
      true,
      { column: error.column }
    );
  }

  if (error.code === '42P01') { // Undefined table
    return new AppError(
      'Database schema error',
      500,
      ERROR_CODES.DATABASE_ERROR,
      false
    );
  }

  if (error.message?.includes('connection') || error.message?.includes('timeout')) {
    return new AppError(
      'Database connection failed',
      503,
      ERROR_CODES.CONNECTION_ERROR,
      true
    );
  }

  // Generic database error
  return new AppError(
    'Database operation failed',
    500,
    ERROR_CODES.DATABASE_ERROR,
    true,
    { originalError: error.message }
  );
};

/**
 * Payment error handler
 */
export const handlePaymentError = (error: any, amount?: number, userId?: string): AppError => {
  logger.paymentError('Payment processing failed', amount, userId, error);

  if (error.message?.includes('declined')) {
    return new AppError(
      'Payment was declined',
      402,
      ERROR_CODES.PAYMENT_DECLINED
    );
  }

  if (error.message?.includes('timeout')) {
    return new AppError(
      'Payment processing timed out',
      408,
      ERROR_CODES.PAYMENT_TIMEOUT
    );
  }

  if (error.message?.includes('insufficient')) {
    return new AppError(
      'Insufficient funds',
      402,
      ERROR_CODES.INSUFFICIENT_FUNDS
    );
  }

  return new AppError(
    'Payment processing failed',
    402,
    ERROR_CODES.PAYMENT_ERROR,
    true,
    { originalError: error.message }
  );
};

/**
 * File upload error handler
 */
export const handleFileUploadError = (error: any, filename?: string): AppError => {
  logger.error('File upload error', error, { filename });

  if (error.code === 'LIMIT_FILE_SIZE') {
    return new AppError(
      'File size exceeds maximum allowed limit',
      400,
      ERROR_CODES.FILE_TOO_LARGE
    );
  }

  if (error.code === 'LIMIT_UNEXPECTED_FILE') {
    return new AppError(
      'Unexpected file field',
      400,
      ERROR_CODES.FILE_UPLOAD_ERROR
    );
  }

  if (error.message?.includes('file type')) {
    return new AppError(
      'File type not supported',
      400,
      ERROR_CODES.INVALID_FILE_TYPE
    );
  }

  return new AppError(
    'File upload failed',
    400,
    ERROR_CODES.FILE_UPLOAD_ERROR,
    true,
    { originalError: error.message }
  );
};

/**
 * Validation error handler for manual validation
 */
export const handleValidationError = (errors: any[], context?: string): AppError => {
  logger.validationError(
    `Validation failed${context ? ` for ${context}` : ''}`,
    { errors }
  );

  return new AppError(
    'Validation failed',
    400,
    ERROR_CODES.VALIDATION_ERROR,
    true,
    { errors }
  );
};

/**
 * Business logic error handler
 */
export const handleBusinessLogicError = (message: string, code: string, statusCode: number = 400): AppError => {
  return new AppError(message, statusCode, code, true);
};

/**
 * Rate limiting error handler
 */
export const handleRateLimitError = (req: Request): AppError => {
  const ip = req.ip || req.connection.remoteAddress;
  const userAgent = req.headers['user-agent'];
  
  logger.rateLimitExceeded(ip || 'unknown', req.path, userAgent);
  
  return new AppError(
    'Too many requests, please try again later',
    429,
    ERROR_CODES.RATE_LIMIT_ERROR
  );
};

/**
 * Graceful shutdown handler for uncaught errors
 */
export const setupGlobalErrorHandlers = (): void => {
  // Handle uncaught exceptions
  process.on('uncaughtException', (error: Error) => {
    logger.error('Uncaught Exception', error, { fatal: true });
    
    // Give time for logs to be written
    setTimeout(() => {
      process.exit(1);
    }, 1000);
  });

  // Handle unhandled promise rejections
  process.on('unhandledRejection', (reason: any, promise: Promise<any>) => {
    logger.error('Unhandled Rejection', reason instanceof Error ? reason : new Error(String(reason)), {
      promise: promise.toString(),
      fatal: true
    });
    
    // Give time for logs to be written
    setTimeout(() => {
      process.exit(1);
    }, 1000);
  });

  // Handle SIGTERM gracefully
  process.on('SIGTERM', () => {
    logger.info('SIGTERM received, shutting down gracefully');
    process.exit(0);
  });

  // Handle SIGINT gracefully
  process.on('SIGINT', () => {
    logger.info('SIGINT received, shutting down gracefully');
    process.exit(0);
  });
};