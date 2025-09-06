/**
 * Notification model interfaces and types for the crowdfunding platform
 */

export type NotificationType = 
  | 'funding_received'
  | 'goal_reached'
  | 'project_funded'
  | 'project_expired'
  | 'milestone_reached'
  | 'project_update'
  | 'system_announcement';

export interface Notification {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  read: boolean;
  metadata: Record<string, any>;
  createdAt: Date;
}

export interface NotificationDatabase {
  id: string;
  user_id: string;
  type: NotificationType;
  title: string;
  message: string;
  read: boolean;
  metadata: Record<string, any>;
  created_at: string;
}

export interface CreateNotificationRequest {
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  metadata?: Record<string, any>;
}

export interface NotificationListQuery {
  page?: number;
  limit?: number;
  type?: NotificationType;
  read?: boolean;
  sortBy?: 'created_at';
  sortOrder?: 'asc' | 'desc';
}

export interface NotificationListResponse {
  notifications: Notification[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNext: boolean;
    hasPrev: boolean;
  };
  unreadCount: number;
}

export interface NotificationStats {
  total: number;
  unread: number;
  byType: Record<NotificationType, number>;
}

/**
 * Notification templates for different types
 */
export interface NotificationTemplate {
  title: string;
  message: string;
  type: NotificationType;
}

export const NotificationTemplates: Record<string, NotificationTemplate> = {
  FUNDING_RECEIVED: {
    type: 'funding_received',
    title: 'New Funding Received!',
    message: 'Your project "{projectTitle}" received ${amount} from {funderName}.',
  },
  GOAL_REACHED: {
    type: 'goal_reached',
    title: 'Goal Reached!',
    message: 'Congratulations! Your project "{projectTitle}" has reached its funding goal of ${goalAmount}.',
  },
  PROJECT_FUNDED: {
    type: 'project_funded',
    title: 'Project Successfully Funded',
    message: 'The project "{projectTitle}" you supported has been successfully funded!',
  },
  PROJECT_EXPIRED: {
    type: 'project_expired',
    title: 'Project Deadline Reached',
    message: 'The project "{projectTitle}" has reached its deadline.',
  },
  MILESTONE_REACHED: {
    type: 'milestone_reached',
    title: 'Milestone Reached!',
    message: 'Your project "{projectTitle}" has reached {percentage}% of its funding goal!',
  },
  PROJECT_UPDATE: {
    type: 'project_update',
    title: 'Project Update',
    message: 'The project "{projectTitle}" you supported has been updated.',
  },
  SYSTEM_ANNOUNCEMENT: {
    type: 'system_announcement',
    title: 'System Announcement',
    message: 'Important system update or announcement.',
  },
};

/**
 * Utility functions for Notification model
 */
export class NotificationModel {
  /**
   * Convert database notification to Notification interface
   */
  static fromDatabase(dbNotification: NotificationDatabase): Notification {
    return {
      id: dbNotification.id,
      userId: dbNotification.user_id,
      type: dbNotification.type,
      title: dbNotification.title,
      message: dbNotification.message,
      read: dbNotification.read,
      metadata: dbNotification.metadata || {},
      createdAt: new Date(dbNotification.created_at),
    };
  }

  /**
   * Convert Notification interface to database format
   */
  static toDatabase(notification: Partial<Notification>): Partial<NotificationDatabase> {
    const dbNotification: Partial<NotificationDatabase> = {};

    if (notification.id) dbNotification.id = notification.id;
    if (notification.userId) dbNotification.user_id = notification.userId;
    if (notification.type) dbNotification.type = notification.type;
    if (notification.title) dbNotification.title = notification.title;
    if (notification.message) dbNotification.message = notification.message;
    if (notification.read !== undefined) dbNotification.read = notification.read;
    if (notification.metadata) dbNotification.metadata = notification.metadata;

    return dbNotification;
  }

  /**
   * Validate notification type
   */
  static isValidType(type: string): type is NotificationType {
    return [
      'funding_received',
      'goal_reached',
      'project_funded',
      'project_expired',
      'milestone_reached',
      'project_update',
      'system_announcement',
    ].includes(type);
  }

  /**
   * Create notification from template
   */
  static createFromTemplate(
    templateKey: string,
    userId: string,
    variables: Record<string, any>
  ): CreateNotificationRequest {
    const template = NotificationTemplates[templateKey];
    if (!template) {
      throw new Error(`Unknown notification template: ${templateKey}`);
    }

    // Replace variables in title and message
    let title = template.title;
    let message = template.message;

    Object.entries(variables).forEach(([key, value]) => {
      const placeholder = `{${key}}`;
      title = title.replace(new RegExp(placeholder, 'g'), String(value));
      message = message.replace(new RegExp(placeholder, 'g'), String(value));
    });

    return {
      userId,
      type: template.type,
      title,
      message,
      metadata: variables,
    };
  }

  /**
   * Validate create notification request
   */
  static validateCreateRequest(request: CreateNotificationRequest): string[] {
    const errors: string[] = [];

    if (!request.userId || request.userId.trim().length === 0) {
      errors.push('User ID is required');
    }

    if (!request.type || !this.isValidType(request.type)) {
      errors.push('Valid notification type is required');
    }

    if (!request.title || request.title.trim().length === 0) {
      errors.push('Title is required');
    } else if (request.title.length > 200) {
      errors.push('Title must be less than 200 characters');
    }

    if (!request.message || request.message.trim().length === 0) {
      errors.push('Message is required');
    } else if (request.message.length > 1000) {
      errors.push('Message must be less than 1000 characters');
    }

    return errors;
  }

  /**
   * Calculate notification statistics
   */
  static calculateStats(notifications: Notification[]): NotificationStats {
    const total = notifications.length;
    const unread = notifications.filter(n => !n.read).length;
    
    const byType: Record<NotificationType, number> = {
      funding_received: 0,
      goal_reached: 0,
      project_funded: 0,
      project_expired: 0,
      milestone_reached: 0,
      project_update: 0,
      system_announcement: 0,
    };

    notifications.forEach(notification => {
      byType[notification.type] = (byType[notification.type] || 0) + 1;
    });

    return {
      total,
      unread,
      byType,
    };
  }

  /**
   * Check if notification is recent (within last 24 hours)
   */
  static isRecent(notification: Notification): boolean {
    const now = new Date();
    const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    return notification.createdAt > oneDayAgo;
  }

  /**
   * Group notifications by date
   */
  static groupByDate(notifications: Notification[]): { [date: string]: Notification[] } {
    const grouped: { [date: string]: Notification[] } = {};

    notifications.forEach(notification => {
      const date = notification.createdAt.toISOString().split('T')[0];
      if (date) {
        if (!grouped[date]) {
          grouped[date] = [];
        }
        grouped[date]!.push(notification);
      }
    });

    return grouped;
  }

  /**
   * Mark multiple notifications as read
   */
  static markAsRead(notifications: Notification[]): Notification[] {
    return notifications.map(notification => ({
      ...notification,
      read: true,
    }));
  }
}