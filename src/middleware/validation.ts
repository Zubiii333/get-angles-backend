import { Request, Response, NextFunction } from 'express';
import { z, ZodError, ZodSchema, ZodIssue } from 'zod';
import { createErrorResponse } from '../utils/responses';
import { logger } from '../utils/logger';
import {
  userRegistrationSchema,
  userLoginSchema,
  userProfileUpdateSchema,
  projectCreationSchema,
  projectUpdateSchema,
  fundingCreationSchema,
  paginationSchema,
  projectQuerySchema,
  projectIdParamSchema,
  fileUploadSchema
} from '../validation/schemas';

/**
 * Generic validation middleware factory using Zod schemas
 */
export const validateSchema = (schema: ZodSchema, target: 'body' | 'query' | 'params' = 'body') => {
  return (req: Request, res: Response, next: NextFunction): void => {
    try {
      const dataToValidate = req[target];
      const validatedData = schema.parse(dataToValidate);
      
      // Replace the original data with validated and transformed data
      req[target] = validatedData;
      
      next();
    } catch (error) {
      if (error instanceof ZodError) {
        const validationErrors = error.issues.map((err: ZodIssue) => ({
          field: err.path.join('.'),
          message: err.message,
          code: err.code
        }));

        logger.validationError(
          `Validation failed for ${target}`,
          { errors: validationErrors, originalData: req[target] },
          req.headers['x-request-id'] as string
        );

        res.status(400).json(
          createErrorResponse(
            'VALIDATION_ERROR',
            `Invalid ${target} data`,
            { errors: validationErrors }
          )
        );
        return;
      }

      // Handle unexpected validation errors
      logger.error('Unexpected validation error', error as Error, { target });
      res.status(500).json(
        createErrorResponse(
          'INTERNAL_SERVER_ERROR',
          'Validation processing failed'
        )
      );
    }
  };
};

/**
 * Specific validation middleware for common use cases
 */
export const validateRegistration = validateSchema(userRegistrationSchema, 'body');

export const validateLogin = validateSchema(userLoginSchema, 'body');

export const validateProfileUpdate = validateSchema(userProfileUpdateSchema, 'body');

// Project validation middleware
export const validateProjectCreation = validateSchema(projectCreationSchema, 'body');
export const validateProjectUpdate = validateSchema(projectUpdateSchema, 'body');

// Funding validation middleware
export const validateFundingCreation = validateSchema(fundingCreationSchema, 'body');

// Query parameter validation middleware
export const validatePagination = validateSchema(paginationSchema, 'query');
export const validateProjectQuery = validateSchema(projectQuerySchema, 'query');

// Parameter validation middleware
export const validateUUID = (paramName: string = 'id') => validateSchema(
  z.object({ [paramName]: z.string().uuid(`Invalid ${paramName} format`) }),
  'params'
);
export const validateProjectId = validateSchema(projectIdParamSchema, 'params');

// File upload validation middleware
export const validateFileUpload = (req: Request, res: Response, next: NextFunction): void => {
  if (!req.file) {
    res.status(400).json(
      createErrorResponse(
        'FILE_UPLOAD_ERROR',
        'No file provided',
        'Please upload a valid file'
      )
    );
    return;
  }

  try {
    fileUploadSchema.parse(req.file);
    next();
  } catch (error) {
    if (error instanceof ZodError) {
      const validationErrors = error.issues.map((err: ZodIssue) => ({
        field: err.path.join('.'),
        message: err.message,
        code: err.code
      }));

      logger.validationError(
        'File upload validation failed',
        { errors: validationErrors, file: req.file },
        req.headers['x-request-id'] as string
      );

      res.status(400).json(
        createErrorResponse(
          'FILE_UPLOAD_ERROR',
          'Invalid file',
          { errors: validationErrors }
        )
      );
      return;
    }

    logger.error('Unexpected file validation error', error as Error);
    res.status(500).json(
      createErrorResponse(
        'INTERNAL_SERVER_ERROR',
        'File validation processing failed'
      )
    );
  }
};

/**
 * Generic request body validation middleware
 */
export const validateRequestBody = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  if (!req.body || Object.keys(req.body).length === 0) {
    logger.validationError(
      'Empty request body',
      { headers: req.headers },
      req.headers['x-request-id'] as string
    );

    res.status(400).json(
      createErrorResponse(
        'EMPTY_REQUEST_BODY',
        'Request body is required',
        'Please provide valid JSON data in the request body'
      )
    );
    return;
  }

  next();
};

/**
 * Sanitize string inputs to prevent XSS attacks
 */
export const sanitizeInputs = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  const sanitizeString = (str: string): string => {
    return str
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#x27;')
      .replace(/\//g, '&#x2F;');
  };

  const sanitizeObject = (obj: any): any => {
    if (typeof obj === 'string') {
      return sanitizeString(obj);
    }

    if (Array.isArray(obj)) {
      return obj.map(sanitizeObject);
    }

    if (obj && typeof obj === 'object') {
      const sanitized: any = {};
      for (const key in obj) {
        if (obj.hasOwnProperty(key)) {
          sanitized[key] = sanitizeObject(obj[key]);
        }
      }
      return sanitized;
    }

    return obj;
  };

  try {
    if (req.body) {
      req.body = sanitizeObject(req.body);
    }

    if (req.query) {
      req.query = sanitizeObject(req.query);
    }

    if (req.params) {
      req.params = sanitizeObject(req.params);
    }

    next();
  } catch (error) {
    logger.error('Input sanitization failed', error as Error, {
      url: req.url,
      method: req.method
    });

    res.status(500).json(
      createErrorResponse(
        'INTERNAL_SERVER_ERROR',
        'Request processing failed'
      )
    );
  }
};

/**
 * Legacy UUID validation (kept for backward compatibility)
 * Use validateUUID() function above for new implementations
 */
export const validateUUIDLegacy = (paramName: string = 'id') => {
  return (req: Request, res: Response, next: NextFunction): void => {
    const uuid = req.params[paramName];
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

    if (!uuid) {
      logger.validationError(
        `Missing ${paramName} parameter`,
        { url: req.url, params: req.params },
        req.headers['x-request-id'] as string
      );

      res.status(400).json(
        createErrorResponse(
          'MISSING_PARAMETER',
          `${paramName} parameter is required`,
          `Please provide a valid ${paramName} in the URL`
        )
      );
      return;
    }

    if (!uuidRegex.test(uuid)) {
      logger.validationError(
        `Invalid ${paramName} format`,
        { uuid, url: req.url },
        req.headers['x-request-id'] as string
      );

      res.status(400).json(
        createErrorResponse(
          'INVALID_UUID',
          `Invalid ${paramName} format`,
          `${paramName} must be a valid UUID`
        )
      );
      return;
    }

    next();
  };
};

/**
 * Legacy pagination validation (kept for backward compatibility)
 * Use validatePagination above for new implementations
 */
export const validatePaginationLegacy = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  const { page, limit } = req.query;
  const errors: string[] = [];

  if (page !== undefined) {
    const pageNum = parseInt(page as string, 10);
    if (isNaN(pageNum) || pageNum < 1) {
      errors.push('Page must be a positive integer');
    } else if (pageNum > 1000) {
      errors.push('Page number cannot exceed 1000');
    }
  }

  if (limit !== undefined) {
    const limitNum = parseInt(limit as string, 10);
    if (isNaN(limitNum) || limitNum < 1) {
      errors.push('Limit must be a positive integer');
    } else if (limitNum > 100) {
      errors.push('Limit cannot exceed 100');
    }
  }

  if (errors.length > 0) {
    logger.validationError(
      'Invalid pagination parameters',
      { errors, query: req.query },
      req.headers['x-request-id'] as string
    );

    res.status(400).json(
      createErrorResponse(
        'VALIDATION_ERROR',
        'Invalid pagination parameters',
        { errors }
      )
    );
    return;
  }

  next();
};

/**
 * Request ID middleware for tracking requests
 */
export const addRequestId = (req: Request, _res: Response, next: NextFunction): void => {
  if (!req.headers['x-request-id']) {
    req.headers['x-request-id'] = `req_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }
  next();
};

/**
 * Async error wrapper for validation middleware
 */
export const asyncValidation = (validationFn: Function) => {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(validationFn(req, res, next)).catch(next);
  };
};

