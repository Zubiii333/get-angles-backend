import rateLimit from 'express-rate-limit';
import { Request, Response } from 'express';
import { createErrorResponse } from '../utils/responses';

/**
 * Rate limiting middleware configurations to prevent API abuse
 */

/**
 * General API rate limiting - applies to all routes
 */
export const generalRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 1000, // Limit each IP to 1000 requests per windowMs
  message: createErrorResponse(
    'RATE_LIMIT_EXCEEDED',
    'Too many requests',
    'You have exceeded the maximum number of requests. Please try again later.'
  ),
  standardHeaders: true, // Return rate limit info in the `RateLimit-*` headers
  legacyHeaders: false, // Disable the `X-RateLimit-*` headers
  handler: (_req: Request, res: Response) => {
    res.status(429).json(
      createErrorResponse(
        'RATE_LIMIT_EXCEEDED',
        'Too many requests',
        'You have exceeded the maximum number of requests. Please try again later.'
      )
    );
  }
});

/**
 * Authentication rate limiting - for login/register endpoints
 */
export const authRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10, // Limit each IP to 10 auth requests per windowMs
  message: createErrorResponse(
    'AUTH_RATE_LIMIT_EXCEEDED',
    'Too many authentication attempts',
    'Too many login/registration attempts. Please try again in 15 minutes.'
  ),
  skipSuccessfulRequests: true, // Don't count successful requests
  handler: (_req: Request, res: Response) => {
    res.status(429).json(
      createErrorResponse(
        'AUTH_RATE_LIMIT_EXCEEDED',
        'Too many authentication attempts',
        'Too many login/registration attempts. Please try again in 15 minutes.'
      )
    );
  }
});

/**
 * Project creation rate limiting - prevent spam project creation
 */
export const projectCreationRateLimit = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 5, // Limit each IP to 5 project creations per hour
  message: createErrorResponse(
    'PROJECT_CREATION_RATE_LIMIT_EXCEEDED',
    'Too many project creations',
    'You can only create 5 projects per hour. Please try again later.'
  ),
  handler: (_req: Request, res: Response) => {
    res.status(429).json(
      createErrorResponse(
        'PROJECT_CREATION_RATE_LIMIT_EXCEEDED',
        'Too many project creations',
        'You can only create 5 projects per hour. Please try again later.'
      )
    );
  }
});

/**
 * Funding rate limiting - prevent rapid funding attempts
 */
export const fundingRateLimit = rateLimit({
  windowMs: 5 * 60 * 1000, // 5 minutes
  max: 10, // Limit each IP to 10 funding attempts per 5 minutes
  message: createErrorResponse(
    'FUNDING_RATE_LIMIT_EXCEEDED',
    'Too many funding attempts',
    'Too many funding attempts. Please wait 5 minutes before trying again.'
  ),
  handler: (_req: Request, res: Response) => {
    res.status(429).json(
      createErrorResponse(
        'FUNDING_RATE_LIMIT_EXCEEDED',
        'Too many funding attempts',
        'Too many funding attempts. Please wait 5 minutes before trying again.'
      )
    );
  }
});

/**
 * File upload rate limiting - prevent abuse of upload endpoints
 */
export const uploadRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 20, // Limit each IP to 20 uploads per 15 minutes
  message: createErrorResponse(
    'UPLOAD_RATE_LIMIT_EXCEEDED',
    'Too many file uploads',
    'Too many file upload attempts. Please try again in 15 minutes.'
  ),
  handler: (_req: Request, res: Response) => {
    res.status(429).json(
      createErrorResponse(
        'UPLOAD_RATE_LIMIT_EXCEEDED',
        'Too many file uploads',
        'Too many file upload attempts. Please try again in 15 minutes.'
      )
    );
  }
});

/**
 * Search rate limiting - prevent abuse of search endpoints
 */
export const searchRateLimit = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute
  max: 30, // Limit each IP to 30 search requests per minute
  message: createErrorResponse(
    'SEARCH_RATE_LIMIT_EXCEEDED',
    'Too many search requests',
    'Too many search requests. Please wait a minute before searching again.'
  ),
  handler: (_req: Request, res: Response) => {
    res.status(429).json(
      createErrorResponse(
        'SEARCH_RATE_LIMIT_EXCEEDED',
        'Too many search requests',
        'Too many search requests. Please wait a minute before searching again.'
      )
    );
  }
});

/**
 * Password reset rate limiting - prevent abuse of password reset
 */
export const passwordResetRateLimit = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 3, // Limit each IP to 3 password reset attempts per hour
  message: createErrorResponse(
    'PASSWORD_RESET_RATE_LIMIT_EXCEEDED',
    'Too many password reset attempts',
    'Too many password reset attempts. Please try again in 1 hour.'
  ),
  handler: (_req: Request, res: Response) => {
    res.status(429).json(
      createErrorResponse(
        'PASSWORD_RESET_RATE_LIMIT_EXCEEDED',
        'Too many password reset attempts',
        'Too many password reset attempts. Please try again in 1 hour.'
      )
    );
  }
});

/**
 * Create a custom rate limiter with specific configuration
 */
export const createCustomRateLimit = (options: {
  windowMs: number;
  max: number;
  message: string;
  errorCode: string;
}) => {
  return rateLimit({
    windowMs: options.windowMs,
    max: options.max,
    message: createErrorResponse(
      options.errorCode,
      options.message,
      `Rate limit: ${options.max} requests per ${options.windowMs / 1000} seconds`
    ),
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req: Request, res: Response) => {
      res.status(429).json(
        createErrorResponse(
          options.errorCode,
          options.message,
          `Rate limit: ${options.max} requests per ${options.windowMs / 1000} seconds`
        )
      );
    }
  });
};

// Export aliases for commonly used rate limiters
export const rateLimitAuth = authRateLimit;
export const rateLimitGeneral = generalRateLimit;
export const rateLimitProjectCreation = projectCreationRateLimit;
export const rateLimitFunding = fundingRateLimit;
export const rateLimitUpload = uploadRateLimit;
export const rateLimitSearch = searchRateLimit;