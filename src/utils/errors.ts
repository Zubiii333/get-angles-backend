/**
 * Custom error classes for the crowdfunding API
 */

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly isOperational: boolean;
  public readonly details?: any;

  constructor(
    message: string,
    statusCode: number = 500,
    code: string = 'INTERNAL_SERVER_ERROR',
    isOperational: boolean = true,
    details?: any
  ) {
    super(message);
    
    this.statusCode = statusCode;
    this.code = code;
    this.isOperational = isOperational;
    this.details = details;

    // Maintains proper stack trace for where our error was thrown
    Error.captureStackTrace(this, this.constructor);
  }
}

export class ValidationError extends AppError {
  constructor(message: string, details?: any) {
    super(message, 400, 'VALIDATION_ERROR', true, details);
  }
}

export class AuthenticationError extends AppError {
  constructor(message: string = 'Authentication failed', details?: any) {
    super(message, 401, 'AUTHENTICATION_ERROR', true, details);
  }
}

export class AuthorizationError extends AppError {
  constructor(message: string = 'Access denied', details?: any) {
    super(message, 403, 'AUTHORIZATION_ERROR', true, details);
  }
}

export class NotFoundError extends AppError {
  constructor(message: string = 'Resource not found', details?: any) {
    super(message, 404, 'NOT_FOUND', true, details);
  }
}

export class ConflictError extends AppError {
  constructor(message: string = 'Resource conflict', details?: any) {
    super(message, 409, 'CONFLICT_ERROR', true, details);
  }
}

export class DatabaseError extends AppError {
  constructor(message: string = 'Database operation failed', details?: any) {
    super(message, 500, 'DATABASE_ERROR', true, details);
  }
}

export class PaymentError extends AppError {
  constructor(message: string = 'Payment processing failed', details?: any) {
    super(message, 402, 'PAYMENT_ERROR', true, details);
  }
}

export class RateLimitError extends AppError {
  constructor(message: string = 'Too many requests', details?: any) {
    super(message, 429, 'RATE_LIMIT_ERROR', true, details);
  }
}

export class FileUploadError extends AppError {
  constructor(message: string = 'File upload failed', details?: any) {
    super(message, 400, 'FILE_UPLOAD_ERROR', true, details);
  }
}

/**
 * Error code mappings for consistent error handling
 */
export const ERROR_CODES = {
  // Authentication & Authorization
  AUTHENTICATION_ERROR: 'AUTHENTICATION_ERROR',
  AUTHORIZATION_ERROR: 'AUTHORIZATION_ERROR',
  INVALID_TOKEN: 'INVALID_TOKEN',
  TOKEN_EXPIRED: 'TOKEN_EXPIRED',
  
  // Validation
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  INVALID_UUID: 'INVALID_UUID',
  MISSING_PARAMETER: 'MISSING_PARAMETER',
  EMPTY_REQUEST_BODY: 'EMPTY_REQUEST_BODY',
  
  // Resources
  NOT_FOUND: 'NOT_FOUND',
  USER_NOT_FOUND: 'USER_NOT_FOUND',
  PROJECT_NOT_FOUND: 'PROJECT_NOT_FOUND',
  FUNDING_NOT_FOUND: 'FUNDING_NOT_FOUND',
  
  // Business Logic
  CONFLICT_ERROR: 'CONFLICT_ERROR',
  PROJECT_EXPIRED: 'PROJECT_EXPIRED',
  INSUFFICIENT_FUNDS: 'INSUFFICIENT_FUNDS',
  FUNDING_LIMIT_EXCEEDED: 'FUNDING_LIMIT_EXCEEDED',
  
  // Database
  DATABASE_ERROR: 'DATABASE_ERROR',
  CONNECTION_ERROR: 'CONNECTION_ERROR',
  TRANSACTION_FAILED: 'TRANSACTION_FAILED',
  
  // File Operations
  FILE_UPLOAD_ERROR: 'FILE_UPLOAD_ERROR',
  FILE_TOO_LARGE: 'FILE_TOO_LARGE',
  INVALID_FILE_TYPE: 'INVALID_FILE_TYPE',
  
  // Payment
  PAYMENT_ERROR: 'PAYMENT_ERROR',
  PAYMENT_DECLINED: 'PAYMENT_DECLINED',
  PAYMENT_TIMEOUT: 'PAYMENT_TIMEOUT',
  
  // Rate Limiting
  RATE_LIMIT_ERROR: 'RATE_LIMIT_ERROR',
  
  // Server
  INTERNAL_SERVER_ERROR: 'INTERNAL_SERVER_ERROR',
  SERVICE_UNAVAILABLE: 'SERVICE_UNAVAILABLE'
} as const;

/**
 * User-friendly error messages
 */
export const ERROR_MESSAGES = {
  [ERROR_CODES.AUTHENTICATION_ERROR]: 'Please log in to access this resource',
  [ERROR_CODES.AUTHORIZATION_ERROR]: 'You do not have permission to perform this action',
  [ERROR_CODES.INVALID_TOKEN]: 'Your session has expired. Please log in again',
  [ERROR_CODES.TOKEN_EXPIRED]: 'Your session has expired. Please log in again',
  
  [ERROR_CODES.VALIDATION_ERROR]: 'The provided data is invalid',
  [ERROR_CODES.INVALID_UUID]: 'Invalid identifier format',
  [ERROR_CODES.MISSING_PARAMETER]: 'Required parameter is missing',
  [ERROR_CODES.EMPTY_REQUEST_BODY]: 'Request body cannot be empty',
  
  [ERROR_CODES.NOT_FOUND]: 'The requested resource was not found',
  [ERROR_CODES.USER_NOT_FOUND]: 'User account not found',
  [ERROR_CODES.PROJECT_NOT_FOUND]: 'Project not found',
  [ERROR_CODES.FUNDING_NOT_FOUND]: 'Funding record not found',
  
  [ERROR_CODES.CONFLICT_ERROR]: 'This action conflicts with existing data',
  [ERROR_CODES.PROJECT_EXPIRED]: 'This project has expired and cannot be modified',
  [ERROR_CODES.INSUFFICIENT_FUNDS]: 'Insufficient funds for this transaction',
  [ERROR_CODES.FUNDING_LIMIT_EXCEEDED]: 'Funding amount exceeds the allowed limit',
  
  [ERROR_CODES.DATABASE_ERROR]: 'A database error occurred. Please try again',
  [ERROR_CODES.CONNECTION_ERROR]: 'Unable to connect to the database',
  [ERROR_CODES.TRANSACTION_FAILED]: 'Transaction could not be completed',
  
  [ERROR_CODES.FILE_UPLOAD_ERROR]: 'File upload failed',
  [ERROR_CODES.FILE_TOO_LARGE]: 'File size exceeds the maximum allowed limit',
  [ERROR_CODES.INVALID_FILE_TYPE]: 'File type is not supported',
  
  [ERROR_CODES.PAYMENT_ERROR]: 'Payment processing failed',
  [ERROR_CODES.PAYMENT_DECLINED]: 'Payment was declined',
  [ERROR_CODES.PAYMENT_TIMEOUT]: 'Payment processing timed out',
  
  [ERROR_CODES.RATE_LIMIT_ERROR]: 'Too many requests. Please try again later',
  
  [ERROR_CODES.INTERNAL_SERVER_ERROR]: 'An unexpected error occurred',
  [ERROR_CODES.SERVICE_UNAVAILABLE]: 'Service is temporarily unavailable'
} as const;

/**
 * Check if an error is operational (expected) or programming error
 */
export const isOperationalError = (error: Error): boolean => {
  if (error instanceof AppError) {
    return error.isOperational;
  }
  return false;
};

/**
 * Convert unknown errors to AppError instances
 */
export const normalizeError = (error: unknown): AppError => {
  if (error instanceof AppError) {
    return error;
  }

  if (error instanceof Error) {
    // Handle specific known error types
    if (error.message.includes('JWT')) {
      return new AuthenticationError('Invalid or expired token');
    }
    
    if (error.message.includes('duplicate key') || error.message.includes('unique constraint')) {
      return new ConflictError('Resource already exists');
    }
    
    if (error.message.includes('foreign key') || error.message.includes('violates')) {
      return new ValidationError('Invalid reference to related resource');
    }
    
    if (error.message.includes('connection') || error.message.includes('timeout')) {
      return new DatabaseError('Database connection failed');
    }

    // Generic error conversion
    return new AppError(
      error.message || 'An unexpected error occurred',
      500,
      ERROR_CODES.INTERNAL_SERVER_ERROR,
      false
    );
  }

  // Handle non-Error objects
  if (typeof error === 'string') {
    return new AppError(error, 500, ERROR_CODES.INTERNAL_SERVER_ERROR, false);
  }

  return new AppError(
    'An unexpected error occurred',
    500,
    ERROR_CODES.INTERNAL_SERVER_ERROR,
    false
  );
};