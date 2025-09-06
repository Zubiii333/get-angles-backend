/**
 * Project routes for the crowdfunding API
 */

import { Router } from 'express';
import { ProjectController } from '../controllers/projectController';
import { 
  authenticateToken, 
  optionalAuth, 
  requireCreator, 
  requireProjectOwnership 
} from '../middleware/auth';
import { 
  validateUUID, 
  validatePagination,
  validateProjectQuery,
  sanitizeInputs 
} from '../middleware/validation';
import { 
  validateCreateProject, 
  validateUpdateProject 
} from '../middleware/projectValidation';
import { generalRateLimit, projectCreationRateLimit } from '../middleware/rateLimiting';
import { uploadMiddleware } from '../services/uploadService';

const router = Router();

/**
 * GET /api/projects
 * Get projects with filtering and pagination
 * Public endpoint with optional authentication
 */
router.get(
  '/',
  generalRateLimit,
  optionalAuth,
  validatePagination,
  validateProjectQuery,
  ProjectController.getProjects
);

/**
 * GET /api/projects/:id
 * Get project by ID
 * Public endpoint
 */
router.get(
  '/:id',
  generalRateLimit,
  validateUUID('id'),
  ProjectController.getProject
);

/**
 * POST /api/projects
 * Create a new project
 * Requires authentication and creator role
 */
router.post(
  '/',
  projectCreationRateLimit,
  authenticateToken,
  requireCreator,
  sanitizeInputs,
  validateCreateProject,
  ProjectController.createProject
);

/**
 * PUT /api/projects/:id
 * Update project by ID
 * Requires authentication and project ownership
 */
router.put(
  '/:id',
  generalRateLimit,
  authenticateToken,
  validateUUID('id'),
  requireProjectOwnership,
  sanitizeInputs,
  validateUpdateProject,
  ProjectController.updateProject
);

/**
 * DELETE /api/projects/:id
 * Delete project by ID
 * Requires authentication and project ownership
 */
router.delete(
  '/:id',
  generalRateLimit,
  authenticateToken,
  validateUUID('id'),
  requireProjectOwnership,
  ProjectController.deleteProject
);

/**
 * POST /api/projects/:id/media
 * Upload media files for a project
 * Requires authentication and project ownership
 */
router.post(
  '/:id/media',
  generalRateLimit,
  authenticateToken,
  validateUUID('id'),
  uploadMiddleware.array('files', 10), // Allow up to 10 files
  ProjectController.uploadProjectMedia
);

/**
 * DELETE /api/projects/:id/media
 * Delete media files from a project
 * Requires authentication and project ownership
 */
router.delete(
  '/:id/media',
  generalRateLimit,
  authenticateToken,
  validateUUID('id'),
  ProjectController.deleteProjectMedia
);

/**
 * POST /api/projects/:id/cancel
 * Cancel a project
 * Requires authentication and project ownership
 */
router.post(
  '/:id/cancel',
  generalRateLimit,
  authenticateToken,
  validateUUID('id'),
  sanitizeInputs,
  ProjectController.cancelProject
);

/**
 * POST /api/projects/:id/check-status
 * Check and update project status
 * Public endpoint (can be called by anyone)
 */
router.post(
  '/:id/check-status',
  generalRateLimit,
  validateUUID('id'),
  ProjectController.checkProjectStatus
);

/**
 * POST /api/projects/status/update-all
 * Run automated status updates for all projects
 * Requires authentication (could be restricted to admin in production)
 */
router.post(
  '/status/update-all',
  generalRateLimit,
  authenticateToken,
  ProjectController.runStatusUpdates
);

/**
 * GET /api/projects/status/stats
 * Get project status statistics
 * Public endpoint
 */
router.get(
  '/status/stats',
  generalRateLimit,
  ProjectController.getStatusStats
);

/**
 * GET /api/projects/status/pending
 * Get projects needing status updates
 * Requires authentication
 */
router.get(
  '/status/pending',
  generalRateLimit,
  authenticateToken,
  ProjectController.getPendingStatusUpdates
);

export default router;