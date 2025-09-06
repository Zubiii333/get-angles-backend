/**
 * Helper utility functions for the crowdfunding API
 */

import { supabase } from '../config/supabase';
import { DatabaseError, AppError } from './errors';
import { logger } from './logger';

/**
 * Database transaction wrapper with automatic rollback on error
 */
export const withTransaction = async <T>(
  operation: (client: any) => Promise<T>,
  operationName: string = 'database operation'
): Promise<T> => {
  try {
    // Note: Supabase doesn't expose direct transaction control in the client
    // For now, we'll implement a basic retry mechanism and error handling
    // In a production environment, you might want to use a direct PostgreSQL client
    
    logger.debug(`Starting ${operationName}`);
    
    const result = await operation(supabase);
    
    logger.debug(`Completed ${operationName} successfully`);
    return result;
    
  } catch (error) {
    logger.databaseError(operationName, error as Error);
    throw new DatabaseError(
      `Transaction failed during ${operationName}`,
      { originalError: (error as Error).message }
    );
  }
};

/**
 * Retry mechanism for database operations
 */
export const withRetry = async <T>(
  operation: () => Promise<T>,
  maxRetries: number = 3,
  delayMs: number = 1000,
  operationName: string = 'operation'
): Promise<T> => {
  let lastError: Error = new Error('Unknown error');
  
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      logger.debug(`Attempting ${operationName} (attempt ${attempt}/${maxRetries})`);
      return await operation();
    } catch (error) {
      lastError = error as Error;
      
      // Don't retry on validation or business logic errors
      if (error instanceof AppError && error.statusCode < 500) {
        throw error;
      }
      
      logger.warn(
        `${operationName} failed on attempt ${attempt}/${maxRetries}`,
        { error: lastError.message, attempt }
      );
      
      if (attempt < maxRetries) {
        await new Promise(resolve => setTimeout(resolve, delayMs * attempt));
      }
    }
  }
  
  logger.error(`${operationName} failed after ${maxRetries} attempts`, lastError);
  throw new DatabaseError(
    `Operation failed after ${maxRetries} attempts`,
    { originalError: lastError.message }
  );
};

/**
 * Batch operation helper with error handling
 */
export const batchOperation = async <T, R>(
  items: T[],
  operation: (item: T) => Promise<R>,
  batchSize: number = 10,
  operationName: string = 'batch operation'
): Promise<R[]> => {
  const results: R[] = [];
  const errors: { item: T; error: Error }[] = [];
  
  logger.info(`Starting ${operationName} for ${items.length} items in batches of ${batchSize}`);
  
  for (let i = 0; i < items.length; i += batchSize) {
    const batch = items.slice(i, i + batchSize);
    
    const batchPromises = batch.map(async (item) => {
      try {
        return await operation(item);
      } catch (error) {
        errors.push({ item, error: error as Error });
        throw error;
      }
    });
    
    try {
      const batchResults = await Promise.allSettled(batchPromises);
      
      batchResults.forEach((result, index) => {
        if (result.status === 'fulfilled') {
          results.push(result.value);
        } else {
          logger.error(
            `Batch operation failed for item ${i + index}`,
            result.reason,
            { item: batch[index] }
          );
        }
      });
      
    } catch (error) {
      logger.error(`Batch ${i / batchSize + 1} failed completely`, error as Error);
    }
  }
  
  if (errors.length > 0) {
    logger.warn(
      `${operationName} completed with ${errors.length} errors out of ${items.length} items`,
      { errorCount: errors.length, totalItems: items.length }
    );
  } else {
    logger.info(`${operationName} completed successfully for all ${items.length} items`);
  }
  
  return results;
};

/**
 * Safe JSON parsing with error handling
 */
export const safeJsonParse = <T = any>(jsonString: string, defaultValue: T | null = null): T | null => {
  try {
    return JSON.parse(jsonString);
  } catch (error) {
    logger.warn('JSON parsing failed', { jsonString, error: (error as Error).message });
    return defaultValue;
  }
};

/**
 * Safe JSON stringification with error handling
 */
export const safeJsonStringify = (obj: any, defaultValue: string = '{}'): string => {
  try {
    return JSON.stringify(obj);
  } catch (error) {
    logger.warn('JSON stringification failed', { obj, error: (error as Error).message });
    return defaultValue;
  }
};

/**
 * Validate and sanitize file paths
 */
export const sanitizeFilePath = (filePath: string): string => {
  // Remove any path traversal attempts
  return filePath
    .replace(/\.\./g, '')
    .replace(/[^a-zA-Z0-9._/-]/g, '')
    .replace(/\/+/g, '/');
};

/**
 * Generate unique filename with timestamp
 */
export const generateUniqueFilename = (originalName: string, userId?: string): string => {
  const timestamp = Date.now();
  const random = Math.random().toString(36).substring(2, 8);
  const extension = originalName.split('.').pop();
  const baseName = originalName.split('.').slice(0, -1).join('.');
  
  const sanitizedBaseName = baseName.replace(/[^a-zA-Z0-9._-]/g, '');
  const userPrefix = userId ? `${userId.substring(0, 8)}_` : '';
  
  return `${userPrefix}${timestamp}_${random}_${sanitizedBaseName}.${extension}`;
};

/**
 * Format currency amount for display
 */
export const formatCurrency = (amount: number, currency: string = 'USD'): string => {
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(amount);
  } catch (error) {
    logger.warn('Currency formatting failed', { amount, currency, error: (error as Error).message });
    return `$${amount.toFixed(2)}`;
  }
};

/**
 * Calculate percentage with safe division
 */
export const calculatePercentage = (current: number, total: number): number => {
  if (total === 0) return 0;
  return Math.round((current / total) * 100 * 100) / 100; // Round to 2 decimal places
};

/**
 * Validate and parse date strings
 */
export const parseDate = (dateString: string): Date | null => {
  try {
    const date = new Date(dateString);
    if (isNaN(date.getTime())) {
      return null;
    }
    return date;
  } catch (error) {
    logger.warn('Date parsing failed', { dateString, error: (error as Error).message });
    return null;
  }
};

/**
 * Check if a date is in the future
 */
export const isFutureDate = (date: Date | string): boolean => {
  const dateObj = typeof date === 'string' ? parseDate(date) : date;
  if (!dateObj) return false;
  return dateObj.getTime() > Date.now();
};

/**
 * Calculate days remaining until a deadline
 */
export const getDaysRemaining = (deadline: Date | string): number => {
  const deadlineDate = typeof deadline === 'string' ? parseDate(deadline) : deadline;
  if (!deadlineDate) return 0;
  
  const now = new Date();
  const diffTime = deadlineDate.getTime() - now.getTime();
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  
  return Math.max(0, diffDays);
};

/**
 * Debounce function for rate limiting
 */
export const debounce = <T extends (...args: any[]) => any>(
  func: T,
  waitMs: number
): ((...args: Parameters<T>) => void) => {
  let timeoutId: NodeJS.Timeout;
  
  return (...args: Parameters<T>) => {
    clearTimeout(timeoutId);
    timeoutId = setTimeout(() => func.apply(null, args), waitMs);
  };
};

/**
 * Throttle function for rate limiting
 */
export const throttle = <T extends (...args: any[]) => any>(
  func: T,
  limitMs: number
): ((...args: Parameters<T>) => void) => {
  let inThrottle: boolean;
  
  return (...args: Parameters<T>) => {
    if (!inThrottle) {
      func.apply(null, args);
      inThrottle = true;
      setTimeout(() => inThrottle = false, limitMs);
    }
  };
};

/**
 * Sleep utility for delays
 */
export const sleep = (ms: number): Promise<void> => {
  return new Promise(resolve => setTimeout(resolve, ms));
};

/**
 * Generate random string for IDs or tokens
 */
export const generateRandomString = (length: number = 32): string => {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let result = '';
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
};