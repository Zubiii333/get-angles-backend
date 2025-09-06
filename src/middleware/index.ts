/**
 * Middleware exports for easy importing
 */

// Authentication and authorization middleware
export {
  authenticateToken,
  optionalAuth,
  requireCreator,
  requireFunder,
  requireAuth,
  requireOwnership,
  requireProjectOwnership
} from './auth';

// Rate limiting middleware
export {
  generalRateLimit,
  authRateLimit,
  projectCreationRateLimit,
  fundingRateLimit,
  uploadRateLimit,
  searchRateLimit,
  passwordResetRateLimit,
  createCustomRateLimit
} from './rateLimiting';

// Validation middleware
export {
  validateRegistration,
  validateLogin,
  validateProfileUpdate,
  validateRequestBody,
  sanitizeInputs,
  validateUUID,
  validatePagination
} from './validation';

// Project validation middleware
export {
  validateCreateProject,
  validateUpdateProject
} from './projectValidation';