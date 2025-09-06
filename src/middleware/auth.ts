import { Request, Response, NextFunction } from 'express';
import { supabase } from '../config/supabase';
import { createErrorResponse } from '../utils/responses';
import { AuthenticationError, AuthorizationError } from '../utils/errors';
import { handleAuthError } from './errorHandler';
import { logger } from '../utils/logger';

// Extend Express Request interface to include user data
declare global {
    namespace Express {
        interface Request {
            user?: {
                id: string;
                email: string;
                userType?: 'creator' | 'funder' | 'both';
                aud: string;
                role?: string | undefined;
            };
        }
    }
}

/**
 * Middleware to validate JWT tokens using Supabase Auth
 * Extracts and validates the Bearer token from Authorization header
 */
export const authenticateToken = async (
    req: Request,
    _res: Response,
    next: NextFunction
): Promise<void> => {
    try {
        const authHeader = req.headers.authorization;
        const token = authHeader && authHeader.split(' ')[1]; // Bearer TOKEN
        const ip = req.ip || req.connection.remoteAddress;

        if (!token) {
            logger.authError('Missing authorization token', undefined, ip);
            throw new AuthenticationError(
                'Access token is required',
                'Authorization header with Bearer token is required'
            );
        }

        // Verify the JWT token with Supabase
        const { data: { user }, error } = await supabase.auth.getUser(token);

        if (error || !user) {
            logger.authError('Token verification failed', user?.id, ip, error || undefined);
            throw new AuthenticationError(
                'Invalid or expired token',
                error?.message
            );
        }

        // Fetch user profile data to get user type
        const { data: profile, error: profileError } = await supabase
            .from('user_profiles')
            .select('user_type')
            .eq('id', user.id)
            .single();

        if (profileError) {
            logger.warn('Error fetching user profile during authentication', {
                userId: user.id,
                error: profileError.message
            });
        }

        // Log successful authentication
        logger.authSuccess('User authenticated successfully', user.id, ip);

        // Attach user information to request object
        req.user = {
            id: user.id,
            email: user.email || '',
            userType: profile?.user_type || 'funder',
            aud: user.aud,
            role: user.role
        };

        next();
    } catch (error) {
        const authError = handleAuthError(error, req);
        next(authError);
    }
};

/**
 * Optional authentication middleware - doesn't fail if no token provided
 * Useful for endpoints that work for both authenticated and anonymous users
 */
export const optionalAuth = async (
    req: Request,
    _res: Response,
    next: NextFunction
): Promise<void> => {
    try {
        const authHeader = req.headers.authorization;
        const token = authHeader && authHeader.split(' ')[1];
        const ip = req.ip || req.connection.remoteAddress;

        if (!token) {
            // No token provided, continue without user data
            next();
            return;
        }

        // Try to verify the token
        const { data: { user }, error } = await supabase.auth.getUser(token);

        if (!error && user) {
            // Fetch user profile data
            const { data: profile } = await supabase
                .from('user_profiles')
                .select('user_type')
                .eq('id', user.id)
                .single();

            req.user = {
                id: user.id,
                email: user.email || '',
                userType: profile?.user_type || 'funder',
                aud: user.aud,
                role: user.role
            };

            logger.debug('Optional auth successful', { userId: user.id }, { ip });
        } else if (error) {
            logger.debug('Optional auth failed, continuing without user', { error: error.message }, { ip });
        }

        next();
    } catch (error) {
        // Log error but don't fail the request
        logger.warn('Optional auth error', { error: (error as Error).message });
        next();
    }
};
/**

 * Authorization middleware for role-based access control
 */

/**
 * Middleware to ensure user is authenticated and has creator role
 */
export const requireCreator = (
    req: Request,
    _res: Response,
    next: NextFunction
): void => {
    if (!req.user) {
        const error = new AuthenticationError(
            'Authentication required',
            'You must be logged in to access this resource'
        );
        next(error);
        return;
    }

    if (req.user.userType !== 'creator' && req.user.userType !== 'both') {
        logger.warn('Creator access denied', {
            userId: req.user.id,
            userType: req.user.userType,
            requiredRole: 'creator'
        });

        const error = new AuthorizationError(
            'Creator access required',
            'You must be a creator to access this resource'
        );
        next(error);
        return;
    }

    next();
};

/**
 * Middleware to ensure user is authenticated and has funder role
 */
export const requireFunder = (
    req: Request,
    _res: Response,
    next: NextFunction
): void => {
    if (!req.user) {
        const error = new AuthenticationError(
            'Authentication required',
            'You must be logged in to access this resource'
        );
        next(error);
        return;
    }

    if (req.user.userType !== 'funder' && req.user.userType !== 'both') {
        logger.warn('Funder access denied', {
            userId: req.user.id,
            userType: req.user.userType,
            requiredRole: 'funder'
        });

        const error = new AuthorizationError(
            'Funder access required',
            'You must be a funder to access this resource'
        );
        next(error);
        return;
    }

    next();
};

/**
 * Middleware to ensure user is authenticated (any role)
 */
export const requireAuth = (
    req: Request,
    _res: Response,
    next: NextFunction
): void => {
    if (!req.user) {
        const error = new AuthenticationError(
            'Authentication required',
            'You must be logged in to access this resource'
        );
        next(error);
        return;
    }

    next();
};

/**
 * Middleware to check if user owns a resource (for project/profile updates)
 */
export const requireOwnership = (resourceIdParam: string = 'id') => {
    return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
        if (!req.user) {
            res.status(401).json(
                createErrorResponse(
                    'AUTHENTICATION_REQUIRED',
                    'Authentication required',
                    'You must be logged in to access this resource'
                )
            );
            return;
        }

        const resourceId = req.params[resourceIdParam];

        if (!resourceId) {
            res.status(400).json(
                createErrorResponse(
                    'MISSING_RESOURCE_ID',
                    'Resource ID required',
                    `${resourceIdParam} parameter is required`
                )
            );
            return;
        }

        try {
            // Check if the resource belongs to the current user
            // This is a generic check - specific implementations should override this
            // For projects, we'll check creator_id; for profiles, we'll check user id directly

            // If the resource ID matches the user ID (for profile updates)
            if (resourceId === req.user.id) {
                next();
                return;
            }

            // For other resources, we need to check ownership in the database
            // This will be implemented in specific route handlers
            next();
        } catch (error) {
            console.error('Ownership check error:', error);
            res.status(500).json(
                createErrorResponse(
                    'OWNERSHIP_CHECK_ERROR',
                    'Error checking resource ownership',
                    'An error occurred while verifying resource ownership'
                )
            );
        }
    };
};

/**
 * Middleware to check if user owns a specific project
 */
export const requireProjectOwnership = async (
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> => {
    if (!req.user) {
        res.status(401).json(
            createErrorResponse(
                'AUTHENTICATION_REQUIRED',
                'Authentication required',
                'You must be logged in to access this resource'
            )
        );
        return;
    }

    const projectId = req.params['id'];

    if (!projectId) {
        res.status(400).json(
            createErrorResponse(
                'MISSING_PROJECT_ID',
                'Project ID required',
                'Project ID parameter is required'
            )
        );
        return;
    }

    try {
        // Check if the project belongs to the current user
        const { data: project, error } = await supabase
            .from('projects')
            .select('creator_id')
            .eq('id', projectId)
            .single();

        if (error || !project) {
            res.status(404).json(
                createErrorResponse(
                    'PROJECT_NOT_FOUND',
                    'Project not found',
                    'The specified project does not exist'
                )
            );
            return;
        }

        if (project.creator_id !== req.user.id) {
            res.status(403).json(
                createErrorResponse(
                    'INSUFFICIENT_PERMISSIONS',
                    'Project ownership required',
                    'You can only modify your own projects'
                )
            );
            return;
        }

        next();
    } catch (error) {
        console.error('Project ownership check error:', error);
        res.status(500).json(
            createErrorResponse(
                'OWNERSHIP_CHECK_ERROR',
                'Error checking project ownership',
                'An error occurred while verifying project ownership'
            )
        );
    }
};