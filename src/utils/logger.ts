/**
 * Logging utility for the crowdfunding API
 */

export enum LogLevel {
  ERROR = 'error',
  WARN = 'warn',
  INFO = 'info',
  DEBUG = 'debug'
}

export interface LogEntry {
  level: LogLevel;
  message: string;
  timestamp: string;
  context?: any;
  error?: Error;
  userId?: string;
  requestId?: string;
  ip?: string | undefined;
  userAgent?: string | undefined;
}

class Logger {
  private isDevelopment: boolean;

  constructor() {
    this.isDevelopment = process.env['NODE_ENV'] !== 'production';
  }

  private formatLogEntry(entry: LogEntry): string {
    const { level, message, timestamp, context, error, userId, requestId, ip, userAgent } = entry;
    
    let logMessage = `[${timestamp}] ${level.toUpperCase()}: ${message}`;
    
    if (requestId) {
      logMessage += ` | RequestID: ${requestId}`;
    }
    
    if (userId) {
      logMessage += ` | UserID: ${userId}`;
    }
    
    if (ip) {
      logMessage += ` | IP: ${ip}`;
    }
    
    if (context) {
      logMessage += ` | Context: ${JSON.stringify(context)}`;
    }
    
    if (error) {
      logMessage += ` | Error: ${error.message}`;
      if (this.isDevelopment && error.stack) {
        logMessage += ` | Stack: ${error.stack}`;
      }
    }
    
    if (userAgent && this.isDevelopment) {
      logMessage += ` | UserAgent: ${userAgent}`;
    }
    
    return logMessage;
  }

  private log(entry: LogEntry): void {
    const formattedMessage = this.formatLogEntry(entry);
    
    switch (entry.level) {
      case LogLevel.ERROR:
        console.error(formattedMessage);
        break;
      case LogLevel.WARN:
        console.warn(formattedMessage);
        break;
      case LogLevel.INFO:
        console.info(formattedMessage);
        break;
      case LogLevel.DEBUG:
        if (this.isDevelopment) {
          console.debug(formattedMessage);
        }
        break;
      default:
        console.log(formattedMessage);
    }
  }

  error(message: string, error?: Error, context?: any, metadata?: Partial<LogEntry>): void {
    this.log({
      level: LogLevel.ERROR,
      message,
      timestamp: new Date().toISOString(),
      error,
      context,
      ...metadata
    });
  }

  warn(message: string, context?: any, metadata?: Partial<LogEntry>): void {
    this.log({
      level: LogLevel.WARN,
      message,
      timestamp: new Date().toISOString(),
      context,
      ...metadata
    });
  }

  info(message: string, context?: any, metadata?: Partial<LogEntry>): void {
    this.log({
      level: LogLevel.INFO,
      message,
      timestamp: new Date().toISOString(),
      context,
      ...metadata
    });
  }

  debug(message: string, context?: any, metadata?: Partial<LogEntry>): void {
    this.log({
      level: LogLevel.DEBUG,
      message,
      timestamp: new Date().toISOString(),
      context,
      ...metadata
    });
  }

  // Specific logging methods for common scenarios
  authError(message: string, userId?: string, ip?: string, error?: Error): void {
    this.error(`Authentication Error: ${message}`, error, null, {
      userId,
      ip
    });
  }

  authSuccess(message: string, userId: string, ip?: string): void {
    this.info(`Authentication Success: ${message}`, null, {
      userId,
      ip
    });
  }

  databaseError(operation: string, error: Error, context?: any): void {
    this.error(`Database Error during ${operation}`, error, context);
  }

  validationError(message: string, validationDetails: any, requestId?: string): void {
    this.warn(`Validation Error: ${message}`, validationDetails, {
      requestId
    });
  }

  paymentError(message: string, amount?: number, userId?: string, error?: Error): void {
    this.error(`Payment Error: ${message}`, error, {
      amount,
      userId
    });
  }

  securityWarning(message: string, ip?: string, userAgent?: string, context?: any): void {
    this.warn(`Security Warning: ${message}`, context, {
      ip,
      userAgent
    });
  }

  apiRequest(method: string, path: string, statusCode: number, responseTime: number, userId?: string, ip?: string): void {
    const message = `${method} ${path} - ${statusCode} (${responseTime}ms)`;
    
    if (statusCode >= 400) {
      this.warn(`API Request Failed: ${message}`, null, { userId, ip });
    } else {
      this.info(`API Request: ${message}`, null, { userId, ip });
    }
  }

  fileUpload(filename: string, size: number, userId?: string, success: boolean = true): void {
    const message = `File ${success ? 'uploaded' : 'upload failed'}: ${filename} (${size} bytes)`;
    
    if (success) {
      this.info(message, null, { userId });
    } else {
      this.error(message, undefined, null, { userId });
    }
  }

  rateLimitExceeded(ip: string, endpoint: string, userAgent?: string): void {
    this.warn(`Rate limit exceeded for ${endpoint}`, null, {
      ip,
      userAgent
    });
  }

  /**
   * Log security events
   */
  security(message: string, metadata?: any): void {
    this.warn(`SECURITY: ${message}`, metadata);
  }
}

// Create singleton logger instance
export const logger = new Logger();

// Export logger as default
export default logger;