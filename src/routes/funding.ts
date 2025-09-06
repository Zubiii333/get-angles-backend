/**
 * Funding routes - handles funding-related API endpoints
 */

import { Router } from 'express';
import { FundingController } from '../controllers/fundingController';
import { authenticateToken } from '../middleware/auth';
import { validateFundingRequest } from '../middleware/fundingValidation';
import { createCustomRateLimit } from '../middleware/rateLimiting';

const router = Router();

/**
 * Apply rate limiting to all funding routes
 * More restrictive for payment operations
 */
const fundingRateLimit = createCustomRateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10, // Limit each IP to 10 funding requests per windowMs
  message: 'Too many funding requests, please try again later',
  errorCode: 'FUNDING_RATE_LIMIT_EXCEEDED',
});

const generalRateLimit = createCustomRateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // Limit each IP to 100 requests per windowMs
  message: 'Too many requests, please try again later',
  errorCode: 'RATE_LIMIT_EXCEEDED',
});

/**
 * @route POST /api/funding/projects/:projectId/fund
 * @desc Create a new funding transaction
 * @access Private
 */
router.post(
  '/projects/:projectId/fund',
  fundingRateLimit,
  authenticateToken,
  validateFundingRequest,
  FundingController.createFunding
);

/**
 * @route GET /api/funding/user/contributions
 * @desc Get funding history for the authenticated user
 * @access Private
 */
router.get(
  '/user/contributions',
  generalRateLimit,
  authenticateToken,
  FundingController.getUserContributions
);

/**
 * @route GET /api/funding/projects/:projectId/summary
 * @desc Get funding summary for a specific project
 * @access Public
 */
router.get(
  '/projects/:projectId/summary',
  generalRateLimit,
  FundingController.getProjectFunding
);

/**
 * @route GET /api/funding/list
 * @desc Get funding list with filters
 * @access Private
 */
router.get(
  '/list',
  generalRateLimit,
  authenticateToken,
  FundingController.getFundingList
);

/**
 * @route GET /api/funding/projects/:projectId/stats
 * @desc Get funding statistics for a project
 * @access Public
 */
router.get(
  '/projects/:projectId/stats',
  generalRateLimit,
  FundingController.getProjectFundingStats
);

/**
 * @route GET /api/funding/user/stats
 * @desc Get funding statistics for the authenticated user
 * @access Private
 */
router.get(
  '/user/stats',
  generalRateLimit,
  authenticateToken,
  FundingController.getUserFundingStats
);

/**
 * @route GET /api/funding/payment-methods
 * @desc Get available payment methods
 * @access Public
 */
router.get(
  '/payment-methods',
  generalRateLimit,
  FundingController.getPaymentMethods
);

export default router;