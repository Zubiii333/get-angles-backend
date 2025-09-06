/**
 * Notification cleanup utility - handles periodic cleanup of old notifications
 */

import { NotificationService } from '../services/notificationService';
import { logger } from './logger';
import { supabase } from '../config/supabase';

/**
 * Configuration for notification cleanup
 */
export interface CleanupConfig {
  /** Days after which all notifications are deleted */
  maxAge: number;
  /** Days after which read notifications are deleted */
  readNotificationMaxAge: number;
  /** Whether to run cleanup automatically */
  autoCleanup: boolean;
  /** Interval in hours for automatic cleanup */
  cleanupIntervalHours: number;
}

/**
 * Default cleanup configuration
 */
const DEFAULT_CONFIG: CleanupConfig = {
  maxAge: 30, // 30 days
  readNotificationMaxAge: 7, // 7 days for read notifications
  autoCleanup: process.env['NODE_ENV'] === 'production', // Only auto-cleanup in production
  cleanupIntervalHours: 24, // Run daily
};

/**
 * Notification cleanup manager
 */
export class NotificationCleanupManager {
  private config: CleanupConfig;
  private cleanupTimer: NodeJS.Timeout | null = null;

  constructor(config: Partial<CleanupConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * Run notification cleanup
   */
  async runCleanup(): Promise<{ totalDeleted: number; readDeleted: number; allDeleted: number }> {
    try {
      // Check if notifications table exists first
      const tableExists = await this.checkTableExists();
      if (!tableExists) {
        logger.debug('Notifications table does not exist - skipping cleanup');
        return { totalDeleted: 0, readDeleted: 0, allDeleted: 0 };
      }

      logger.info('Starting notification cleanup', {
        maxAge: this.config.maxAge,
        readNotificationMaxAge: this.config.readNotificationMaxAge,
      });

      // Clean up old read notifications first
      const readDeleted = await NotificationService.cleanupReadNotifications(
        this.config.readNotificationMaxAge
      );

      // Clean up very old notifications (both read and unread)
      const allDeleted = await NotificationService.cleanupOldNotifications(
        this.config.maxAge
      );

      const totalDeleted = readDeleted + allDeleted;

      // Only log completion if there was actual work done or if tables exist
      if (totalDeleted > 0) {
        logger.info('Notification cleanup completed', {
          totalDeleted,
          readDeleted,
          allDeleted,
          maxAge: this.config.maxAge,
          readNotificationMaxAge: this.config.readNotificationMaxAge,
        });
      } else {
        logger.debug('Notification cleanup completed - no notifications to clean up', {
          maxAge: this.config.maxAge,
          readNotificationMaxAge: this.config.readNotificationMaxAge,
        });
      }

      return { totalDeleted, readDeleted, allDeleted };
    } catch (error) {
      logger.error('Error during notification cleanup', error as Error);
      throw error;
    }
  }

  /**
   * Start automatic cleanup
   */
  startAutoCleanup(): void {
    if (!this.config.autoCleanup) {
      logger.info('Auto cleanup is disabled');
      return;
    }

    if (this.cleanupTimer) {
      logger.warn('Auto cleanup is already running');
      return;
    }

    const intervalMs = this.config.cleanupIntervalHours * 60 * 60 * 1000;

    logger.info('Starting automatic notification cleanup', {
      intervalHours: this.config.cleanupIntervalHours,
      intervalMs,
    });

    // Run initial cleanup
    this.runCleanup().catch(error => {
      logger.error('Error in initial notification cleanup', error as Error);
    });

    // Schedule periodic cleanup
    this.cleanupTimer = setInterval(() => {
      this.runCleanup().catch(error => {
        logger.error('Error in scheduled notification cleanup', error as Error);
      });
    }, intervalMs);
  }

  /**
   * Stop automatic cleanup
   */
  stopAutoCleanup(): void {
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
      this.cleanupTimer = null;
      logger.info('Automatic notification cleanup stopped');
    }
  }

  /**
   * Update cleanup configuration
   */
  updateConfig(newConfig: Partial<CleanupConfig>): void {
    const oldConfig = { ...this.config };
    this.config = { ...this.config, ...newConfig };

    logger.info('Notification cleanup configuration updated', {
      oldConfig,
      newConfig: this.config,
    });

    // Restart auto cleanup if it was running and config changed
    if (this.cleanupTimer && (
      oldConfig.cleanupIntervalHours !== this.config.cleanupIntervalHours ||
      oldConfig.autoCleanup !== this.config.autoCleanup
    )) {
      this.stopAutoCleanup();
      this.startAutoCleanup();
    }
  }

  /**
   * Get current configuration
   */
  getConfig(): CleanupConfig {
    return { ...this.config };
  }

  /**
   * Check if auto cleanup is running
   */
  isAutoCleanupRunning(): boolean {
    return this.cleanupTimer !== null;
  }

  /**
   * Check if the notifications table exists
   */
  private async checkTableExists(): Promise<boolean> {
    try {
      // Try a simple query to check if table exists
      const { error } = await supabase
        .from('notifications')
        .select('id')
        .limit(1);

      // If no error, table exists
      if (!error) {
        return true;
      }

      // Check if error is specifically about table not existing
      if (error.code === 'PGRST205' || 
          error.message?.includes('Could not find the table')) {
        return false;
      }

      // Other errors might indicate table exists but has other issues
      return true;
    } catch (error) {
      logger.debug('Error checking if notifications table exists', error);
      return false;
    }
  }
}

/**
 * Global notification cleanup manager instance
 */
export const notificationCleanupManager = new NotificationCleanupManager();

/**
 * Initialize notification cleanup with custom config
 */
export function initializeNotificationCleanup(config?: Partial<CleanupConfig>): void {
  if (config) {
    notificationCleanupManager.updateConfig(config);
  }
  
  notificationCleanupManager.startAutoCleanup();
}

/**
 * Manual cleanup function for scripts or admin endpoints
 */
export async function runManualCleanup(config?: Partial<CleanupConfig>) {
  const manager = new NotificationCleanupManager(config);
  return await manager.runCleanup();
}