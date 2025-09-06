/**
 * Notification Service - handles notification creation and management
 */

import { DatabaseUtils } from '../utils/database';
import { supabase } from '../config/supabase';
import { 
  Notification, 
  NotificationDatabase, 
  NotificationModel, 
  CreateNotificationRequest,
  NotificationListQuery,
  NotificationListResponse,
  NotificationStats
} from '../models/Notification';

/**
 * Notification Service class
 */
export class NotificationService {
  /**
   * Create a new notification
   */
  static async createNotification(request: CreateNotificationRequest): Promise<Notification | null> {
    try {
      // Validate request
      const validationErrors = NotificationModel.validateCreateRequest(request);
      if (validationErrors.length > 0) {
        console.error('Notification validation failed:', validationErrors);
        return null;
      }

      // Create notification
      const notificationData = NotificationModel.toDatabase({
        userId: request.userId,
        type: request.type,
        title: request.title,
        message: request.message,
        read: false,
        metadata: request.metadata || {},
      });

      const result = await DatabaseUtils.create<NotificationDatabase>('notifications', notificationData);
      
      if (result.error || !result.data) {
        console.error('Failed to create notification:', result.error);
        return null;
      }

      return NotificationModel.fromDatabase(result.data);
    } catch (error) {
      console.error('Error creating notification:', error);
      return null;
    }
  }

  /**
   * Create multiple notifications
   */
  static async createNotifications(requests: CreateNotificationRequest[]): Promise<Notification[]> {
    const notifications: Notification[] = [];

    for (const request of requests) {
      const notification = await this.createNotification(request);
      if (notification) {
        notifications.push(notification);
      }
    }

    return notifications;
  }

  /**
   * Get notifications for a user
   */
  static async getUserNotifications(
    userId: string,
    query: NotificationListQuery = {}
  ): Promise<NotificationListResponse | null> {
    try {
      const { 
        page = 1, 
        limit = 20, 
        type, 
        read, 
        sortBy = 'created_at', 
        sortOrder = 'desc' 
      } = query;

      // Build where conditions
      const where: Record<string, any> = { user_id: userId };
      if (type) where['type'] = type;
      if (read !== undefined) where['read'] = read;

      const result = await DatabaseUtils.findMany<NotificationDatabase>('notifications', {
        select: '*',
        where,
        orderBy: { field: sortBy, direction: sortOrder },
        pagination: { page, limit },
      });

      if (result.error || !result.data) {
        return null;
      }

      // Transform data
      const notifications = result.data.map(NotificationModel.fromDatabase);

      // Get unread count
      const unreadResult = await DatabaseUtils.count('notifications', {
        user_id: userId,
        read: false,
      });

      const unreadCount = unreadResult.data || 0;

      return {
        notifications,
        pagination: result.pagination || {
          page,
          limit,
          total: 0,
          totalPages: 0,
          hasNext: false,
          hasPrev: false,
        },
        unreadCount,
      };
    } catch (error) {
      console.error('Error getting user notifications:', error);
      return null;
    }
  }

  /**
   * Mark notification as read
   */
  static async markAsRead(notificationId: string, userId: string): Promise<boolean> {
    try {
      // Verify notification belongs to user
      const notification = await DatabaseUtils.findById<NotificationDatabase>('notifications', notificationId);
      
      if (notification.error || !notification.data || notification.data.user_id !== userId) {
        return false;
      }

      const result = await DatabaseUtils.updateById<NotificationDatabase>(
        'notifications',
        notificationId,
        { read: true }
      );

      return !result.error;
    } catch (error) {
      console.error('Error marking notification as read:', error);
      return false;
    }
  }

  /**
   * Mark multiple notifications as read
   */
  static async markMultipleAsRead(notificationIds: string[], userId: string): Promise<number> {
    let successCount = 0;

    for (const id of notificationIds) {
      const success = await this.markAsRead(id, userId);
      if (success) {
        successCount++;
      }
    }

    return successCount;
  }

  /**
   * Mark all notifications as read for a user
   */
  static async markAllAsRead(userId: string): Promise<boolean> {
    try {
      // Get all unread notifications for the user
      const unreadResult = await DatabaseUtils.findMany<NotificationDatabase>('notifications', {
        select: 'id',
        where: { user_id: userId, read: false },
      });

      if (unreadResult.error || !unreadResult.data) {
        return false;
      }

      // Mark each as read
      const notificationIds = unreadResult.data.map(n => n.id);
      const successCount = await this.markMultipleAsRead(notificationIds, userId);

      return successCount === notificationIds.length;
    } catch (error) {
      console.error('Error marking all notifications as read:', error);
      return false;
    }
  }

  /**
   * Delete a notification
   */
  static async deleteNotification(notificationId: string, userId: string): Promise<boolean> {
    try {
      // Verify notification belongs to user
      const notification = await DatabaseUtils.findById<NotificationDatabase>('notifications', notificationId);
      
      if (notification.error || !notification.data || notification.data.user_id !== userId) {
        return false;
      }

      const result = await DatabaseUtils.deleteById('notifications', notificationId);
      return !result.error;
    } catch (error) {
      console.error('Error deleting notification:', error);
      return false;
    }
  }

  /**
   * Get notification statistics for a user
   */
  static async getUserNotificationStats(userId: string): Promise<NotificationStats | null> {
    try {
      const result = await DatabaseUtils.findMany<NotificationDatabase>('notifications', {
        where: { user_id: userId },
      });

      if (result.error || !result.data) {
        return null;
      }

      const notifications = result.data.map(NotificationModel.fromDatabase);
      return NotificationModel.calculateStats(notifications);
    } catch (error) {
      console.error('Error getting notification stats:', error);
      return null;
    }
  }

  /**
   * Clean up old notifications (older than specified days)
   */
  static async cleanupOldNotifications(daysOld: number = 30): Promise<number> {
    try {
      const cutoffDate = new Date(Date.now() - daysOld * 24 * 60 * 60 * 1000);
      const cutoffDateString = cutoffDate.toISOString();
      
      // Use direct Supabase query for date comparison
      const { data: oldNotifications, error } = await supabase
        .from('notifications')
        .select('id')
        .lt('created_at', cutoffDateString);

      if (error) {
        // Check if error is due to table not existing
        if (error.code === 'PGRST205' || 
            error.message?.includes('Could not find the table')) {
          // Table doesn't exist yet, skip cleanup silently
          return 0;
        }
        console.error('Failed to fetch old notifications for cleanup:', error);
        return 0;
      }

      if (!oldNotifications || oldNotifications.length === 0) {
        return 0;
      }

      let deletedCount = 0;

      // Delete each old notification
      for (const notification of oldNotifications) {
        const deleteResult = await DatabaseUtils.deleteById('notifications', notification.id);
        if (!deleteResult.error) {
          deletedCount++;
        }
      }

      console.log(`Cleaned up ${deletedCount} old notifications (older than ${daysOld} days)`);
      return deletedCount;
    } catch (error) {
      console.error('Error cleaning up old notifications:', error);
      return 0;
    }
  }

  /**
   * Clean up read notifications older than specified days
   */
  static async cleanupReadNotifications(daysOld: number = 7): Promise<number> {
    try {
      const cutoffDate = new Date(Date.now() - daysOld * 24 * 60 * 60 * 1000);
      const cutoffDateString = cutoffDate.toISOString();
      
      // Use direct Supabase query for date comparison
      const { data: oldReadNotifications, error } = await supabase
        .from('notifications')
        .select('id')
        .lt('created_at', cutoffDateString)
        .eq('read', true);

      if (error) {
        // Check if error is due to table not existing
        if (error.code === 'PGRST205' || 
            error.message?.includes('Could not find the table')) {
          // Table doesn't exist yet, skip cleanup silently
          return 0;
        }
        console.error('Failed to fetch old read notifications for cleanup:', error);
        return 0;
      }

      if (!oldReadNotifications || oldReadNotifications.length === 0) {
        return 0;
      }

      let deletedCount = 0;

      // Delete each old read notification
      for (const notification of oldReadNotifications) {
        const deleteResult = await DatabaseUtils.deleteById('notifications', notification.id);
        if (!deleteResult.error) {
          deletedCount++;
        }
      }

      console.log(`Cleaned up ${deletedCount} old read notifications (older than ${daysOld} days)`);
      return deletedCount;
    } catch (error) {
      console.error('Error cleaning up old read notifications:', error);
      return 0;
    }
  }

  /**
   * Create funding milestone notification
   */
  static async createFundingMilestoneNotification(
    creatorId: string,
    projectTitle: string,
    percentage: number
  ): Promise<Notification | null> {
    const request = NotificationModel.createFromTemplate(
      'MILESTONE_REACHED',
      creatorId,
      {
        projectTitle,
        percentage,
      }
    );

    return this.createNotification(request);
  }

  /**
   * Create funding received notification
   */
  static async createFundingReceivedNotification(
    creatorId: string,
    projectTitle: string,
    amount: number,
    funderName: string = 'A supporter'
  ): Promise<Notification | null> {
    const request = NotificationModel.createFromTemplate(
      'FUNDING_RECEIVED',
      creatorId,
      {
        projectTitle,
        amount,
        funderName,
      }
    );

    return this.createNotification(request);
  }

  /**
   * Create goal reached notification
   */
  static async createGoalReachedNotification(
    creatorId: string,
    projectTitle: string,
    goalAmount: number
  ): Promise<Notification | null> {
    const request = NotificationModel.createFromTemplate(
      'GOAL_REACHED',
      creatorId,
      {
        projectTitle,
        goalAmount,
      }
    );

    return this.createNotification(request);
  }

  /**
   * Create project funded notification for funders
   */
  static async createProjectFundedNotification(
    funderId: string,
    projectTitle: string
  ): Promise<Notification | null> {
    const request = NotificationModel.createFromTemplate(
      'PROJECT_FUNDED',
      funderId,
      {
        projectTitle,
      }
    );

    return this.createNotification(request);
  }

  /**
   * Create project expired notification
   */
  static async createProjectExpiredNotification(
    userId: string,
    projectTitle: string
  ): Promise<Notification | null> {
    const request = NotificationModel.createFromTemplate(
      'PROJECT_EXPIRED',
      userId,
      {
        projectTitle,
      }
    );

    return this.createNotification(request);
  }
}