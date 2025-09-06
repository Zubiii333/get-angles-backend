/**
 * Scheduler utility for running periodic tasks
 * Handles automated project status updates and other scheduled operations
 */

import { ProjectStatusService } from '../services/projectStatusService';
import { NotificationService } from '../services/notificationService';

export interface SchedulerConfig {
  statusUpdateInterval: number; // in milliseconds
  notificationCleanupInterval: number; // in milliseconds
  enableLogging: boolean;
}

export class Scheduler {
  private static instance: Scheduler;
  private statusUpdateTimer: NodeJS.Timeout | null = null;
  private notificationCleanupTimer: NodeJS.Timeout | null = null;
  private config: SchedulerConfig;
  private isRunning = false;

  private constructor(config: SchedulerConfig) {
    this.config = config;
  }

  /**
   * Get singleton instance of scheduler
   */
  static getInstance(config?: SchedulerConfig): Scheduler {
    if (!Scheduler.instance) {
      const defaultConfig: SchedulerConfig = {
        statusUpdateInterval: 60 * 60 * 1000, // 1 hour
        notificationCleanupInterval: 24 * 60 * 60 * 1000, // 24 hours
        enableLogging: true
      };
      Scheduler.instance = new Scheduler(config || defaultConfig);
    }
    return Scheduler.instance;
  }

  /**
   * Start the scheduler
   */
  start(): void {
    if (this.isRunning) {
      console.log('Scheduler is already running');
      return;
    }

    this.isRunning = true;
    this.log('Starting scheduler...');

    // Start status update timer
    this.statusUpdateTimer = setInterval(async () => {
      await this.runStatusUpdates();
    }, this.config.statusUpdateInterval);

    // Start notification cleanup timer
    this.notificationCleanupTimer = setInterval(async () => {
      await this.runNotificationCleanup();
    }, this.config.notificationCleanupInterval);

    // Run initial status update
    setTimeout(async () => {
      await this.runStatusUpdates();
    }, 5000); // Wait 5 seconds after startup

    this.log(`Scheduler started with status update interval: ${this.config.statusUpdateInterval}ms`);
  }

  /**
   * Stop the scheduler
   */
  stop(): void {
    if (!this.isRunning) {
      console.log('Scheduler is not running');
      return;
    }

    this.isRunning = false;
    this.log('Stopping scheduler...');

    if (this.statusUpdateTimer) {
      clearInterval(this.statusUpdateTimer);
      this.statusUpdateTimer = null;
    }

    if (this.notificationCleanupTimer) {
      clearInterval(this.notificationCleanupTimer);
      this.notificationCleanupTimer = null;
    }

    this.log('Scheduler stopped');
  }

  /**
   * Check if scheduler is running
   */
  isSchedulerRunning(): boolean {
    return this.isRunning;
  }

  /**
   * Run status updates manually
   */
  async runStatusUpdates(): Promise<void> {
    try {
      this.log('Running automated project status updates...');
      
      const result = await ProjectStatusService.runAutomatedStatusUpdates();
      
      if (result.success) {
        this.log(`Status updates completed: ${result.updatedProjects} projects updated`);
      } else {
        this.log(`Status updates completed with errors: ${result.updatedProjects} projects updated, ${result.errors.length} errors`);
        if (this.config.enableLogging) {
          result.errors.forEach(error => console.error('Status update error:', error));
        }
      }
    } catch (error) {
      console.error('Error running status updates:', error);
    }
  }

  /**
   * Run notification cleanup manually
   */
  async runNotificationCleanup(): Promise<void> {
    try {
      this.log('Running notification cleanup...');
      
      // Clean up old notifications (older than 30 days)
      const oldCleanupCount = await NotificationService.cleanupOldNotifications(30);
      
      // Clean up read notifications (older than 7 days)
      const readCleanupCount = await NotificationService.cleanupReadNotifications(7);
      
      this.log(`Notification cleanup completed: ${oldCleanupCount} old notifications, ${readCleanupCount} read notifications cleaned up`);
    } catch (error) {
      console.error('Error running notification cleanup:', error);
    }
  }

  /**
   * Update scheduler configuration
   */
  updateConfig(newConfig: Partial<SchedulerConfig>): void {
    this.config = { ...this.config, ...newConfig };
    
    if (this.isRunning) {
      this.log('Restarting scheduler with new configuration...');
      this.stop();
      this.start();
    }
  }

  /**
   * Get current configuration
   */
  getConfig(): SchedulerConfig {
    return { ...this.config };
  }

  /**
   * Get scheduler status
   */
  getStatus(): {
    isRunning: boolean;
    config: SchedulerConfig;
    nextStatusUpdate: Date | null;
    nextNotificationCleanup: Date | null;
  } {
    const now = new Date();
    
    return {
      isRunning: this.isRunning,
      config: this.config,
      nextStatusUpdate: this.isRunning 
        ? new Date(now.getTime() + this.config.statusUpdateInterval)
        : null,
      nextNotificationCleanup: this.isRunning
        ? new Date(now.getTime() + this.config.notificationCleanupInterval)
        : null
    };
  }

  /**
   * Log message if logging is enabled
   */
  private log(message: string): void {
    if (this.config.enableLogging) {
      console.log(`[Scheduler] ${new Date().toISOString()}: ${message}`);
    }
  }
}

/**
 * Initialize and start the scheduler
 * This should be called when the application starts
 */
export function initializeScheduler(config?: Partial<SchedulerConfig>): Scheduler {
  const defaultConfig: SchedulerConfig = {
    statusUpdateInterval: 60 * 60 * 1000, // 1 hour
    notificationCleanupInterval: 24 * 60 * 60 * 1000, // 24 hours
    enableLogging: true
  };
  
  const fullConfig = { ...defaultConfig, ...config };
  const scheduler = Scheduler.getInstance(fullConfig);
  
  // Start the scheduler
  scheduler.start();
  
  // Handle graceful shutdown
  process.on('SIGINT', () => {
    console.log('Received SIGINT, stopping scheduler...');
    scheduler.stop();
    process.exit(0);
  });

  process.on('SIGTERM', () => {
    console.log('Received SIGTERM, stopping scheduler...');
    scheduler.stop();
    process.exit(0);
  });

  return scheduler;
}

/**
 * Get the scheduler instance (must be initialized first)
 */
export function getScheduler(): Scheduler | null {
  try {
    return Scheduler.getInstance();
  } catch {
    return null;
  }
}