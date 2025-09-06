/**
 * Funding validation middleware
 */

import { Request, Response, NextFunction } from 'express';
import { FundingModel, CreateFundingRequest } from '../models/Funding';

/**
 * Validate funding request middleware
 */
export const validateFundingRequest = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  try {
    const { projectId } = req.params;
    const { amount, paymentMethod } = req.body;

    // Debug logging
    console.log('=== FUNDING VALIDATION DEBUG ===');
    console.log('Project ID:', projectId);
    console.log('Request Body:', req.body);
    console.log('Amount:', amount, 'Type:', typeof amount);
    console.log('Payment Method:', paymentMethod);

    // Create funding request object for validation
    const fundingRequest: CreateFundingRequest = {
      projectId: projectId || '',
      amount: Number(amount),
      paymentMethod,
    };

    console.log('Funding Request Object:', fundingRequest);

    // Validate the request
    const validationErrors = FundingModel.validateCreateRequest(fundingRequest);

    if (validationErrors.length > 0) {
      console.log('Validation Errors:', validationErrors);
      res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid funding request',
          details: validationErrors,
        },
        timestamp: new Date().toISOString(),
      });
      return;
    }

    // Additional validation for payment method if provided
    if (paymentMethod) {
      const validPaymentMethods = ['visa', 'mastercard', 'paypal', 'bank_transfer'];
      console.log('Validating payment method:', paymentMethod, 'Valid methods:', validPaymentMethods);
      if (!validPaymentMethods.includes(paymentMethod)) {
        console.log('Payment method validation failed');
        res.status(400).json({
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Invalid payment method',
            details: [`Payment method must be one of: ${validPaymentMethods.join(', ')}`],
          },
          timestamp: new Date().toISOString(),
        });
        return;
      }
    }

    // Validate project ID format (UUID)
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    console.log('Validating project ID format:', projectId, 'Matches UUID:', uuidRegex.test(projectId || ''));
    if (!uuidRegex.test(projectId || '')) {
      console.log('Project ID validation failed');
      res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid project ID format',
          details: ['Project ID must be a valid UUID'],
        },
        timestamp: new Date().toISOString(),
      });
      return;
    }

    next();
  } catch (error) {
    console.error('Error in funding validation middleware:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'An unexpected error occurred during validation',
      },
      timestamp: new Date().toISOString(),
    });
  }
};

/**
 * Validate funding query parameters middleware
 */
export const validateFundingQuery = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  try {
    const { page, limit, minAmount, maxAmount, sortBy, sortOrder } = req.query;

    // Validate pagination parameters
    if (page && (isNaN(Number(page)) || Number(page) < 1)) {
      res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid page parameter',
          details: ['Page must be a positive integer'],
        },
        timestamp: new Date().toISOString(),
      });
      return;
    }

    if (limit && (isNaN(Number(limit)) || Number(limit) < 1 || Number(limit) > 100)) {
      res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid limit parameter',
          details: ['Limit must be between 1 and 100'],
        },
        timestamp: new Date().toISOString(),
      });
      return;
    }

    // Validate amount filters
    if (minAmount && (isNaN(Number(minAmount)) || Number(minAmount) < 0)) {
      res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid minAmount parameter',
          details: ['minAmount must be a non-negative number'],
        },
        timestamp: new Date().toISOString(),
      });
      return;
    }

    if (maxAmount && (isNaN(Number(maxAmount)) || Number(maxAmount) < 0)) {
      res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid maxAmount parameter',
          details: ['maxAmount must be a non-negative number'],
        },
        timestamp: new Date().toISOString(),
      });
      return;
    }

    if (minAmount && maxAmount && Number(minAmount) > Number(maxAmount)) {
      res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid amount range',
          details: ['minAmount cannot be greater than maxAmount'],
        },
        timestamp: new Date().toISOString(),
      });
      return;
    }

    // Validate sort parameters
    const validSortFields = ['created_at', 'amount'];
    if (sortBy && !validSortFields.includes(sortBy as string)) {
      res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid sortBy parameter',
          details: [`sortBy must be one of: ${validSortFields.join(', ')}`],
        },
        timestamp: new Date().toISOString(),
      });
      return;
    }

    const validSortOrders = ['asc', 'desc'];
    if (sortOrder && !validSortOrders.includes(sortOrder as string)) {
      res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid sortOrder parameter',
          details: [`sortOrder must be one of: ${validSortOrders.join(', ')}`],
        },
        timestamp: new Date().toISOString(),
      });
      return;
    }

    next();
  } catch (error) {
    console.error('Error in funding query validation middleware:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'An unexpected error occurred during validation',
      },
      timestamp: new Date().toISOString(),
    });
  }
};

/**
 * Validate project ID parameter middleware
 */
export const validateProjectId = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  try {
    const { projectId } = req.params;

    if (!projectId) {
      res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Project ID is required',
        },
        timestamp: new Date().toISOString(),
      });
      return;
    }

    // Validate UUID format
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (!uuidRegex.test(projectId)) {
      res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid project ID format',
          details: ['Project ID must be a valid UUID'],
        },
        timestamp: new Date().toISOString(),
      });
      return;
    }

    next();
  } catch (error) {
    console.error('Error in project ID validation middleware:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'An unexpected error occurred during validation',
      },
      timestamp: new Date().toISOString(),
    });
  }
};