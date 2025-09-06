/**
 * Notification Controller - handles notification-related HTTP requests
 */

import { Request, Response } from 'express';
import { NotificationService } from '../services/notificationService';
import { NotificationListQuery } from '../models/Notification';
import { logger } from '../utils/logger';
import { createSuccessResponse, createErrorResponse } from '../utils/responses';

/**
 * Get user notifications with pagination and filtering
 */
export const getUserNotifications = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json(createErrorResponse('UNAUTHORIZED', 'User not authenticated'));
      return;
    }

    // Parse query parameters
    const query: NotificationListQuery = {
      page: parseInt(req.query['page'] as string) || 1,
      limit: Math.min(parseInt(req.query['limit'] as string) || 20, 50), // Max 50 per page
      type: req.query['type'] as any,
      read: req.query['read'] === 'true' ? true : req.query['read'] === 'false' ? false : undefined,
      sortBy: 'created_at',
      sortOrder: (req.query['sortOrder'] as 'asc' | 'desc') || 'desc',
    };

    const result = await NotificationService.getUserNotifications(userId, query);

    if (!result) {
      res.status(500).json(createErrorResponse('INTERNAL_ERROR', 'Failed to fetch notifications'));
      return;
    }

    logger.info('User notifications retrieved successfully', {
      userId,
      page: query.page,
      limit: query.limit,
      total: result.pagination.total,
      unreadCount: result.unreadCount,
    });

    res.json(createSuccessResponse(result));
  } catch (error) {
    logger.error('Error getting user notifications', error as Error, null, { userId: req.user?.id });
    res.status(500).json(createErrorResponse('INTERNAL_ERROR', 'Failed to fetch notifications'));
  }
};

/**
 * Get notification statistics for the user
 */
export const getNotificationStats = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json(createErrorResponse('UNAUTHORIZED', 'User not authenticated'));
      return;
    }

    const stats = await NotificationService.getUserNotificationStats(userId);

    if (!stats) {
      res.status(500).json(createErrorResponse('INTERNAL_ERROR', 'Failed to fetch notification statistics'));
      return;
    }

    logger.info('Notification stats retrieved successfully', {
      userId,
      total: stats.total,
      unread: stats.unread,
    });

    res.json(createSuccessResponse(stats));
  } catch (error) {
    logger.error('Error getting notification stats', error as Error, null, { userId: req.user?.id });
    res.status(500).json(createErrorResponse('INTERNAL_ERROR', 'Failed to fetch notification statistics'));
  }
};

/**
 * Mark a notification as read
 */
export const markNotificationAsRead = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json(createErrorResponse('UNAUTHORIZED', 'User not authenticated'));
      return;
    }

    const { notificationId } = req.params;
    if (!notificationId) {
      res.status(400).json(createErrorResponse('VALIDATION_ERROR', 'Notification ID is required'));
      return;
    }

    const success = await NotificationService.markAsRead(notificationId, userId);

    if (!success) {
      res.status(404).json(createErrorResponse('NOT_FOUND', 'Notification not found or access denied'));
      return;
    }

    logger.info('Notification marked as read', {
      userId,
      notificationId,
    });

    res.json(createSuccessResponse({ message: 'Notification marked as read' }));
  } catch (error) {
    logger.error('Error marking notification as read', error as Error, { 
      userId: req.user?.id, 
      notificationId: req.params['notificationId'] 
    });
    res.status(500).json(createErrorResponse('INTERNAL_ERROR', 'Failed to mark notification as read'));
  }
};

/**
 * Mark multiple notifications as read
 */
export const markMultipleAsRead = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json(createErrorResponse('UNAUTHORIZED', 'User not authenticated'));
      return;
    }

    const { notificationIds } = req.body;
    if (!Array.isArray(notificationIds) || notificationIds.length === 0) {
      res.status(400).json(createErrorResponse('VALIDATION_ERROR', 'Array of notification IDs is required'));
      return;
    }

    // Validate that all IDs are strings
    if (!notificationIds.every(id => typeof id === 'string' && id.trim().length > 0)) {
      res.status(400).json(createErrorResponse('VALIDATION_ERROR', 'All notification IDs must be valid strings'));
      return;
    }

    const successCount = await NotificationService.markMultipleAsRead(notificationIds, userId);

    logger.info('Multiple notifications marked as read', {
      userId,
      requested: notificationIds.length,
      successful: successCount,
    });

    res.json(createSuccessResponse({
      message: `${successCount} of ${notificationIds.length} notifications marked as read`,
      successCount,
      totalRequested: notificationIds.length,
    }));
  } catch (error) {
    logger.error('Error marking multiple notifications as read', error as Error, null, { 
      userId: req.user?.id 
    });
    res.status(500).json(createErrorResponse('INTERNAL_ERROR', 'Failed to mark notifications as read'));
  }
};

/**
 * Mark all notifications as read for the user
 */
export const markAllAsRead = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json(createErrorResponse('UNAUTHORIZED', 'User not authenticated'));
      return;
    }

    const success = await NotificationService.markAllAsRead(userId);

    if (!success) {
      res.status(500).json(createErrorResponse('INTERNAL_ERROR', 'Failed to mark all notifications as read'));
      return;
    }

    logger.info('All notifications marked as read', { userId });

    res.json(createSuccessResponse({ message: 'All notifications marked as read' }));
  } catch (error) {
    logger.error('Error marking all notifications as read', error as Error, null, { 
      userId: req.user?.id 
    });
    res.status(500).json(createErrorResponse('INTERNAL_ERROR', 'Failed to mark all notifications as read'));
  }
};

/**
 * Delete a notification
 */
export const deleteNotification = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json(createErrorResponse('UNAUTHORIZED', 'User not authenticated'));
      return;
    }

    const { notificationId } = req.params;
    if (!notificationId) {
      res.status(400).json(createErrorResponse('VALIDATION_ERROR', 'Notification ID is required'));
      return;
    }

    const success = await NotificationService.deleteNotification(notificationId, userId);

    if (!success) {
      res.status(404).json(createErrorResponse('NOT_FOUND', 'Notification not found or access denied'));
      return;
    }

    logger.info('Notification deleted', {
      userId,
      notificationId,
    });

    res.json(createSuccessResponse({ message: 'Notification deleted successfully' }));
  } catch (error) {
    logger.error('Error deleting notification', error as Error, { 
      userId: req.user?.id, 
      notificationId: req.params['notificationId'] 
    });
    res.status(500).json(createErrorResponse('INTERNAL_ERROR', 'Failed to delete notification'));
  }
};

/**
 * Get unread notification count
 */
export const getUnreadCount = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json(createErrorResponse('UNAUTHORIZED', 'User not authenticated'));
      return;
    }

    const result = await NotificationService.getUserNotifications(userId, {
      page: 1,
      limit: 1,
      read: false,
    });

    if (!result) {
      res.status(500).json(createErrorResponse('INTERNAL_ERROR', 'Failed to fetch unread count'));
      return;
    }

    res.json(createSuccessResponse({ 
      unreadCount: result.unreadCount 
    }));
  } catch (error) {
    logger.error('Error getting unread count', error as Error, null, { userId: req.user?.id });
    res.status(500).json(createErrorResponse('INTERNAL_ERROR', 'Failed to fetch unread count'));
  }
};