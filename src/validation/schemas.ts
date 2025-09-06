/**
 * Zod validation schemas for API requests
 */

import { z } from 'zod';

// Common validation patterns
const uuidSchema = z.string().uuid('Invalid UUID format');
const emailSchema = z.string().email('Invalid email format');
const positiveNumberSchema = z.number().positive('Must be a positive number');
const dateStringSchema = z.string().datetime('Invalid date format');

// User validation schemas
export const userRegistrationSchema = z.object({
  email: emailSchema,
  password: z.string()
    .min(8, 'Password must be at least 8 characters long')
    .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
    .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
    .regex(/\d/, 'Password must contain at least one number'),
  fullName: z.string()
    .min(1, 'Full name is required')
    .max(100, 'Full name must be less than 100 characters')
    .optional(),
  userType: z.enum(['creator', 'funder', 'both']).optional(),
  bio: z.string()
    .max(500, 'Bio must be less than 500 characters')
    .optional()
});

export const userLoginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Password is required')
});

export const userProfileUpdateSchema = z.object({
  fullName: z.string()
    .max(100, 'Full name must be less than 100 characters')
    .optional(),
  avatarUrl: z.string()
    .url('Avatar URL must be a valid URL')
    .max(500, 'Avatar URL must be less than 500 characters')
    .optional()
    .or(z.literal('')), // Allow empty string to clear avatar
  userType: z.enum(['creator', 'funder', 'both']).optional(),
  bio: z.string()
    .max(500, 'Bio must be less than 500 characters')
    .optional()
}).refine(
  (data) => Object.values(data).some(value => value !== undefined),
  { message: 'At least one field must be provided for update' }
);

// Project validation schemas
export const projectCreationSchema = z.object({
  title: z.string()
    .min(1, 'Title is required')
    .max(200, 'Title must be less than 200 characters'),
  description: z.string()
    .min(10, 'Description must be at least 10 characters long')
    .max(5000, 'Description must be less than 5000 characters'),
  goalAmount: positiveNumberSchema
    .max(1000000, 'Goal amount cannot exceed $1,000,000'),
  category: z.string()
    .min(1, 'Category is required')
    .max(50, 'Category must be less than 50 characters'),
  deadline: z.string()
    .datetime('Invalid deadline format')
    .refine(
      (date) => new Date(date) > new Date(),
      { message: 'Deadline must be in the future' }
    )
    .refine(
      (date) => {
        const deadlineDate = new Date(date);
        const maxDate = new Date();
        maxDate.setFullYear(maxDate.getFullYear() + 2); // Max 2 years from now
        return deadlineDate <= maxDate;
      },
      { message: 'Deadline cannot be more than 2 years from now' }
    )
});

export const projectUpdateSchema = z.object({
  title: z.string()
    .min(1, 'Title is required')
    .max(200, 'Title must be less than 200 characters')
    .optional(),
  description: z.string()
    .min(10, 'Description must be at least 10 characters long')
    .max(5000, 'Description must be less than 5000 characters')
    .optional(),
  goalAmount: positiveNumberSchema
    .max(1000000, 'Goal amount cannot exceed $1,000,000')
    .optional(),
  category: z.string()
    .min(1, 'Category is required')
    .max(50, 'Category must be less than 50 characters')
    .optional(),
  deadline: z.string()
    .datetime('Invalid deadline format')
    .refine(
      (date) => new Date(date) > new Date(),
      { message: 'Deadline must be in the future' }
    )
    .refine(
      (date) => {
        const deadlineDate = new Date(date);
        const maxDate = new Date();
        maxDate.setFullYear(maxDate.getFullYear() + 2);
        return deadlineDate <= maxDate;
      },
      { message: 'Deadline cannot be more than 2 years from now' }
    )
    .optional()
}).refine(
  (data) => Object.values(data).some(value => value !== undefined),
  { message: 'At least one field must be provided for update' }
);

// Funding validation schemas
export const fundingCreationSchema = z.object({
  amount: positiveNumberSchema
    .min(1, 'Minimum funding amount is $1')
    .max(50000, 'Maximum funding amount is $50,000 per transaction'),
  paymentMethod: z.string()
    .min(1, 'Payment method is required')
    .max(50, 'Payment method must be less than 50 characters')
});

// Query parameter validation schemas
export const paginationSchema = z.object({
  page: z.string()
    .regex(/^\d+$/, 'Page must be a positive integer')
    .transform(Number)
    .refine(n => n >= 1, 'Page must be at least 1')
    .refine(n => n <= 1000, 'Page cannot exceed 1000')
    .optional()
    .default(1),
  limit: z.string()
    .regex(/^\d+$/, 'Limit must be a positive integer')
    .transform(Number)
    .refine(n => n >= 1, 'Limit must be at least 1')
    .refine(n => n <= 100, 'Limit cannot exceed 100')
    .optional()
    .default(10)
});

export const projectQuerySchema = z.object({
  category: z.string()
    .max(50, 'Category must be less than 50 characters')
    .optional(),
  status: z.enum(['active', 'funded', 'expired', 'cancelled']).optional(),
  search: z.string()
    .max(100, 'Search term must be less than 100 characters')
    .optional(),
  minGoal: z.string()
    .regex(/^\d+(\.\d{1,2})?$/, 'Minimum goal must be a valid number')
    .transform(Number)
    .refine(n => n >= 0, 'Minimum goal must be non-negative')
    .optional(),
  maxGoal: z.string()
    .regex(/^\d+(\.\d{1,2})?$/, 'Maximum goal must be a valid number')
    .transform(Number)
    .refine(n => n >= 0, 'Maximum goal must be non-negative')
    .optional(),
  minDeadline: dateStringSchema.optional(),
  maxDeadline: dateStringSchema.optional(),
  sortBy: z.enum([
    'created_at',
    'deadline',
    'current_funding',
    'goal_amount',
    'ending_soon',
    'most_funded'
  ]).optional(),
  sortOrder: z.enum(['asc', 'desc']).optional()
}).refine(
  (data) => {
    if (data.minGoal !== undefined && data.maxGoal !== undefined) {
      return data.minGoal <= data.maxGoal;
    }
    return true;
  },
  { message: 'Minimum goal cannot be greater than maximum goal' }
).refine(
  (data) => {
    if (data.minDeadline && data.maxDeadline) {
      return new Date(data.minDeadline) <= new Date(data.maxDeadline);
    }
    return true;
  },
  { message: 'Minimum deadline cannot be after maximum deadline' }
);

// Parameter validation schemas
export const uuidParamSchema = z.object({
  id: uuidSchema
});

export const projectIdParamSchema = z.object({
  projectId: uuidSchema
});

// File upload validation schemas
export const fileUploadSchema = z.object({
  fieldname: z.string(),
  originalname: z.string()
    .min(1, 'Filename is required')
    .max(255, 'Filename too long'),
  encoding: z.string(),
  mimetype: z.string()
    .refine(
      (type) => ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'video/mp4', 'video/webm'].includes(type),
      { message: 'File type must be JPEG, PNG, GIF, WebP, MP4, or WebM' }
    ),
  size: z.number()
    .max(50 * 1024 * 1024, 'File size cannot exceed 50MB'), // 50MB limit
  buffer: z.instanceof(Buffer)
});

// Notification validation schemas
export const notificationCreationSchema = z.object({
  userId: uuidSchema,
  type: z.string()
    .min(1, 'Notification type is required')
    .max(50, 'Notification type must be less than 50 characters'),
  title: z.string()
    .min(1, 'Notification title is required')
    .max(200, 'Notification title must be less than 200 characters'),
  message: z.string()
    .min(1, 'Notification message is required')
    .max(1000, 'Notification message must be less than 1000 characters')
});

// Export type definitions for TypeScript
export type UserRegistrationInput = z.infer<typeof userRegistrationSchema>;
export type UserLoginInput = z.infer<typeof userLoginSchema>;
export type UserProfileUpdateInput = z.infer<typeof userProfileUpdateSchema>;
export type ProjectCreationInput = z.infer<typeof projectCreationSchema>;
export type ProjectUpdateInput = z.infer<typeof projectUpdateSchema>;
export type FundingCreationInput = z.infer<typeof fundingCreationSchema>;
export type PaginationInput = z.infer<typeof paginationSchema>;
export type ProjectQueryInput = z.infer<typeof projectQuerySchema>;
export type UuidParamInput = z.infer<typeof uuidParamSchema>;
export type ProjectIdParamInput = z.infer<typeof projectIdParamSchema>;
export type FileUploadInput = z.infer<typeof fileUploadSchema>;
export type NotificationCreationInput = z.infer<typeof notificationCreationSchema>;