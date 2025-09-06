/**
 * Notification routes - handles notification-related endpoints
 */

import { Router } from 'express';
import { authenticateToken } from '../middleware/auth';
import {
  getUserNotifications,
  getNotificationStats,
  markNotificationAsRead,
  markMultipleAsRead,
  markAllAsRead,
  deleteNotification,
  getUnreadCount,
} from '../controllers/notificationController';

const router = Router();

// All notification routes require authentication
router.use(authenticateToken);

/**
 * @route GET /api/notifications
 * @desc Get user notifications with pagination and filtering
 * @access Private
 * @query page - Page number (default: 1)
 * @query limit - Items per page (default: 20, max: 50)
 * @query type - Filter by notification type
 * @query read - Filter by read status (true/false)
 * @query sortOrder - Sort order (asc/desc, default: desc)
 */
router.get('/', getUserNotifications);

/**
 * @route GET /api/notifications/stats
 * @desc Get notification statistics for the user
 * @access Private
 */
router.get('/stats', getNotificationStats);

/**
 * @route GET /api/notifications/unread-count
 * @desc Get unread notification count
 * @access Private
 */
router.get('/unread-count', getUnreadCount);

/**
 * @route PUT /api/notifications/:notificationId/read
 * @desc Mark a specific notification as read
 * @access Private
 * @param notificationId - The ID of the notification to mark as read
 */
router.put('/:notificationId/read', markNotificationAsRead);

/**
 * @route PUT /api/notifications/mark-multiple-read
 * @desc Mark multiple notifications as read
 * @access Private
 * @body notificationIds - Array of notification IDs to mark as read
 */
router.put('/mark-multiple-read', markMultipleAsRead);

/**
 * @route PUT /api/notifications/mark-all-read
 * @desc Mark all notifications as read for the user
 * @access Private
 */
router.put('/mark-all-read', markAllAsRead);

/**
 * @route DELETE /api/notifications/:notificationId
 * @desc Delete a specific notification
 * @access Private
 * @param notificationId - The ID of the notification to delete
 */
router.delete('/:notificationId', deleteNotification);

export default router;