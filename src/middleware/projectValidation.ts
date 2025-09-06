/**
 * Project-specific validation middleware
 */

import { Request, Response, NextFunction } from 'express';
import { createErrorResponse } from '../utils/responses';

/**
 * Validate project creation request
 */
export const validateCreateProject = (
    req: Request,
    res: Response,
    next: NextFunction
): void => {
    const { title, description, goalAmount, category, deadline, imageUrls, videoUrl } = req.body;
    const errors: string[] = [];

    // Required field validation
    if (!title || typeof title !== 'string' || title.trim().length === 0) {
        errors.push('Title is required and must be a non-empty string');
    } else if (title.length > 200) {
        errors.push('Title must be less than 200 characters');
    }

    if (!description || typeof description !== 'string' || description.trim().length === 0) {
        errors.push('Description is required and must be a non-empty string');
    } else if (description.length > 5000) {
        errors.push('Description must be less than 5000 characters');
    }

    if (!goalAmount || typeof goalAmount !== 'number' || goalAmount <= 0) {
        errors.push('Goal amount is required and must be greater than 0');
    } else if (goalAmount > 1000000) {
        errors.push('Goal amount must be less than $1,000,000');
    }

    if (!deadline || typeof deadline !== 'string') {
        errors.push('Deadline is required and must be a valid date string');
    } else {
        const deadlineDate = new Date(deadline);
        const now = new Date();
        const minDeadline = new Date(now.getTime() + 24 * 60 * 60 * 1000); // 24 hours from now
        const maxDeadline = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000); // 1 year from now

        if (isNaN(deadlineDate.getTime())) {
            errors.push('Deadline must be a valid date');
        } else if (deadlineDate < minDeadline) {
            errors.push('Deadline must be at least 24 hours from now');
        } else if (deadlineDate > maxDeadline) {
            errors.push('Deadline cannot be more than 1 year from now');
        }
    }

    // Optional field validation
    if (category !== undefined && (typeof category !== 'string' || category.length > 50)) {
        errors.push('Category must be a string with less than 50 characters');
    }

    if (imageUrls !== undefined) {
        if (!Array.isArray(imageUrls)) {
            errors.push('Image URLs must be an array');
        } else if (imageUrls.length > 10) {
            errors.push('Maximum 10 images allowed');
        } else {
            imageUrls.forEach((url, index) => {
                if (typeof url !== 'string') {
                    errors.push(`Image URL at index ${index} must be a string`);
                }
            });
        }
    }

    if (videoUrl !== undefined && typeof videoUrl !== 'string') {
        errors.push('Video URL must be a string');
    }

    if (errors.length > 0) {
        res.status(400).json(
            createErrorResponse(
                'VALIDATION_ERROR',
                'Invalid project creation data',
                { errors }
            )
        );
        return;
    }

    next();
};

/**
 * Validate project update request
 */
export const validateUpdateProject = (
    req: Request,
    res: Response,
    next: NextFunction
): void => {
    const { title, description, goalAmount, category, deadline, imageUrls, videoUrl, status } = req.body;
    const errors: string[] = [];

    // Check if at least one field is provided for update
    const hasUpdateFields = [title, description, goalAmount, category, deadline, imageUrls, videoUrl, status]
        .some(field => field !== undefined);

    if (!hasUpdateFields) {
        errors.push('At least one field must be provided for update');
    }

    // Optional field validation (only validate if provided)
    if (title !== undefined) {
        if (typeof title !== 'string' || title.trim().length === 0) {
            errors.push('Title must be a non-empty string');
        } else if (title.length > 200) {
            errors.push('Title must be less than 200 characters');
        }
    }

    if (description !== undefined) {
        if (typeof description !== 'string' || description.trim().length === 0) {
            errors.push('Description must be a non-empty string');
        } else if (description.length > 5000) {
            errors.push('Description must be less than 5000 characters');
        }
    }

    if (goalAmount !== undefined) {
        if (typeof goalAmount !== 'number' || goalAmount <= 0) {
            errors.push('Goal amount must be greater than 0');
        } else if (goalAmount > 1000000) {
            errors.push('Goal amount must be less than $1,000,000');
        }
    }

    if (category !== undefined && (typeof category !== 'string' || category.length > 50)) {
        errors.push('Category must be a string with less than 50 characters');
    }

    if (deadline !== undefined) {
        if (typeof deadline !== 'string') {
            errors.push('Deadline must be a valid date string');
        } else {
            const deadlineDate = new Date(deadline);
            const now = new Date();

            if (isNaN(deadlineDate.getTime())) {
                errors.push('Deadline must be a valid date');
            } else if (deadlineDate <= now) {
                errors.push('Deadline must be in the future');
            }
        }
    }

    if (imageUrls !== undefined) {
        if (!Array.isArray(imageUrls)) {
            errors.push('Image URLs must be an array');
        } else if (imageUrls.length > 10) {
            errors.push('Maximum 10 images allowed');
        } else {
            imageUrls.forEach((url, index) => {
                if (typeof url !== 'string') {
                    errors.push(`Image URL at index ${index} must be a string`);
                }
            });
        }
    }

    if (videoUrl !== undefined && typeof videoUrl !== 'string') {
        errors.push('Video URL must be a string');
    }

    if (status !== undefined) {
        const validStatuses = ['active', 'funded', 'expired', 'cancelled'];
        if (!validStatuses.includes(status)) {
            errors.push('Status must be one of: active, funded, expired, cancelled');
        }
    }

    if (errors.length > 0) {
        res.status(400).json(
            createErrorResponse(
                'VALIDATION_ERROR',
                'Invalid project update data',
                { errors }
            )
        );
        return;
    }

    next();
};