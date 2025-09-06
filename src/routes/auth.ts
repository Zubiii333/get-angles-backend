import { Router } from 'express';
import { register, login, logout, getProfile, updateProfile } from '../controllers/authController';
import { authenticateToken } from '../middleware/auth';
import { validateRegistration, validateLogin, validateProfileUpdate, validateRequestBody, sanitizeInputs } from '../middleware/validation';
import { rateLimitAuth, rateLimitGeneral } from '../middleware/rateLimiting';

const router = Router();

/**
 * Auth routes with validation and rate limiting
 */

// User registration
router.post(
  '/register',
  rateLimitAuth,
  validateRequestBody,
  sanitizeInputs,
  validateRegistration,
  register
);

// User login
router.post(
  '/login',
  rateLimitAuth,
  validateRequestBody,
  sanitizeInputs,
  validateLogin,
  login
);

// User logout (requires authentication)
router.post(
  '/logout',
  rateLimitGeneral,
  authenticateToken,
  logout
);

// Get user profile (requires authentication)
router.get(
  '/profile',
  rateLimitGeneral,
  authenticateToken,
  getProfile
);

// Update user profile (requires authentication)
router.put(
  '/profile',
  rateLimitGeneral,
  validateRequestBody,
  sanitizeInputs,
  validateProfileUpdate,
  authenticateToken,
  updateProfile
);

export default router;