/**
 * Dashboard routes for the crowdfunding API
 */

import { Router } from 'express';
import { DashboardController } from '../controllers/dashboardController';
import { authenticateToken, requireCreator, requireFunder } from '../middleware/auth';
import { generalRateLimit } from '../middleware/rateLimiting';

const router = Router();

/**
 * GET /api/dashboard/creator
 * Get creator dashboard data with project performance metrics
 * Requires authentication and creator role
 */
router.get(
  '/creator',
  generalRateLimit,
  authenticateToken,
  requireCreator,
  DashboardController.getCreatorDashboard
);

/**
 * GET /api/dashboard/creator/projects/:id/funding-history
 * Get funding history for a specific project
 * Requires authentication and project ownership
 */
router.get(
  '/creator/projects/:id/funding-history',
  generalRateLimit,
  authenticateToken,
  requireCreator,
  DashboardController.getProjectFundingHistory
);

/**
 * GET /api/dashboard/creator/notifications
 * Get notifications for the creator
 * Requires authentication and creator role
 */
router.get(
  '/creator/notifications',
  generalRateLimit,
  authenticateToken,
  requireCreator,
  DashboardController.getCreatorNotifications
);

/**
 * PUT /api/dashboard/creator/notifications/:id/read
 * Mark a notification as read
 * Requires authentication and creator role
 */
router.put(
  '/creator/notifications/:id/read',
  generalRateLimit,
  authenticateToken,
  requireCreator,
  DashboardController.markNotificationAsRead
);

/**
 * GET /api/dashboard/funder
 * Get funder dashboard data with contribution summary and funded projects
 * Requires authentication and funder role
 */
router.get(
  '/funder',
  generalRateLimit,
  authenticateToken,
  requireFunder,
  DashboardController.getFunderDashboard
);

/**
 * GET /api/dashboard/funder/contributions
 * Get funder's contribution history with pagination
 * Requires authentication and funder role
 */
router.get(
  '/funder/contributions',
  generalRateLimit,
  authenticateToken,
  requireFunder,
  DashboardController.getFunderContributions
);

/**
 * GET /api/dashboard/funder/notifications
 * Get notifications for the funder
 * Requires authentication and funder role
 */
router.get(
  '/funder/notifications',
  generalRateLimit,
  authenticateToken,
  requireFunder,
  DashboardController.getFunderNotifications
);

/**
 * GET /api/dashboard/funder/projects/:id/progress
 * Get progress information for a funded project
 * Requires authentication and funder role
 */
router.get(
  '/funder/projects/:id/progress',
  generalRateLimit,
  authenticateToken,
  requireFunder,
  DashboardController.getFundedProjectProgress
);

/**
 * PUT /api/dashboard/funder/notifications/:id/read
 * Mark a notification as read (shared endpoint for funders)
 * Requires authentication and funder role
 */
router.put(
  '/funder/notifications/:id/read',
  generalRateLimit,
  authenticateToken,
  requireFunder,
  DashboardController.markNotificationAsRead
);

export default router;