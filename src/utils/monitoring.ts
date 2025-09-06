import { Request, Response, NextFunction } from 'express';
import { logger } from './logger';
import { environmentConfig } from '../config/environment';

/**
 * Application monitoring and metrics utilities
 */

interface MetricData {
  timestamp: number;
  value: number;
  labels?: Record<string, string>;
}

interface RequestMetrics {
  totalRequests: number;
  requestsByMethod: Record<string, number>;
  requestsByStatus: Record<string, number>;
  averageResponseTime: number;
  errorRate: number;
}

class MonitoringService {
  private metrics: Map<string, MetricData[]> = new Map();
  private requestMetrics: RequestMetrics = {
    totalRequests: 0,
    requestsByMethod: {},
    requestsByStatus: {},
    averageResponseTime: 0,
    errorRate: 0
  };
  private responseTimes: number[] = [];
  private maxMetricsHistory = 1000;

  /**
   * Record a custom metric
   */
  recordMetric(name: string, value: number, labels?: Record<string, string>): void {
    if (!this.metrics.has(name)) {
      this.metrics.set(name, []);
    }

    const metricArray = this.metrics.get(name)!;
    metricArray.push({
      timestamp: Date.now(),
      value,
      labels
    });

    // Keep only recent metrics
    if (metricArray.length > this.maxMetricsHistory) {
      metricArray.shift();
    }
  }

  /**
   * Get metric data
   */
  getMetric(name: string): MetricData[] {
    return this.metrics.get(name) || [];
  }

  /**
   * Get all metrics
   */
  getAllMetrics(): Record<string, MetricData[]> {
    const result: Record<string, MetricData[]> = {};
    this.metrics.forEach((value, key) => {
      result[key] = value;
    });
    return result;
  }

  /**
   * Get request metrics summary
   */
  getRequestMetrics(): RequestMetrics {
    return { ...this.requestMetrics };
  }

  /**
   * Record request metrics
   */
  recordRequest(method: string, statusCode: number, responseTime: number): void {
    this.requestMetrics.totalRequests++;
    
    // Track by method
    this.requestMetrics.requestsByMethod[method] = 
      (this.requestMetrics.requestsByMethod[method] || 0) + 1;
    
    // Track by status
    const statusGroup = `${Math.floor(statusCode / 100)}xx`;
    this.requestMetrics.requestsByStatus[statusGroup] = 
      (this.requestMetrics.requestsByStatus[statusGroup] || 0) + 1;
    
    // Track response times
    this.responseTimes.push(responseTime);
    if (this.responseTimes.length > this.maxMetricsHistory) {
      this.responseTimes.shift();
    }
    
    // Calculate average response time
    this.requestMetrics.averageResponseTime = 
      this.responseTimes.reduce((sum, time) => sum + time, 0) / this.responseTimes.length;
    
    // Calculate error rate
    const errorRequests = Object.entries(this.requestMetrics.requestsByStatus)
      .filter(([status]) => status.startsWith('4') || status.startsWith('5'))
      .reduce((sum, [, count]) => sum + count, 0);
    
    this.requestMetrics.errorRate = errorRequests / this.requestMetrics.totalRequests;
  }

  /**
   * Get system health status
   */
  getHealthStatus(): {
    status: 'healthy' | 'degraded' | 'unhealthy';
    checks: Record<string, boolean>;
    metrics: {
      uptime: number;
      memoryUsage: NodeJS.MemoryUsage;
      cpuUsage: NodeJS.CpuUsage;
    };
  } {
    const memoryUsage = process.memoryUsage();
    const cpuUsage = process.cpuUsage();
    
    const checks = {
      memoryUsage: memoryUsage.heapUsed / memoryUsage.heapTotal < 0.9,
      errorRate: this.requestMetrics.errorRate < 0.1,
      responseTime: this.requestMetrics.averageResponseTime < 1000
    };
    
    const healthyChecks = Object.values(checks).filter(Boolean).length;
    const totalChecks = Object.keys(checks).length;
    
    let status: 'healthy' | 'degraded' | 'unhealthy';
    if (healthyChecks === totalChecks) {
      status = 'healthy';
    } else if (healthyChecks >= totalChecks / 2) {
      status = 'degraded';
    } else {
      status = 'unhealthy';
    }
    
    return {
      status,
      checks,
      metrics: {
        uptime: process.uptime(),
        memoryUsage,
        cpuUsage
      }
    };
  }

  /**
   * Reset all metrics
   */
  reset(): void {
    this.metrics.clear();
    this.requestMetrics = {
      totalRequests: 0,
      requestsByMethod: {},
      requestsByStatus: {},
      averageResponseTime: 0,
      errorRate: 0
    };
    this.responseTimes = [];
  }
}

// Singleton monitoring service
export const monitoringService = new MonitoringService();

/**
 * Request monitoring middleware
 */
export const requestMonitoring = (req: Request, res: Response, next: NextFunction): void => {
  const startTime = Date.now();
  
  // Override res.end to capture response metrics
  const originalEnd = res.end.bind(res);
  res.end = function(chunk?: any, encoding?: any, cb?: any) {
    const responseTime = Date.now() - startTime;
    
    // Record request metrics
    monitoringService.recordRequest(req.method, res.statusCode, responseTime);
    
    // Call original end method
    return originalEnd(chunk, encoding, cb);
    
    // Log slow requests
    if (responseTime > 1000) {
      logger.warn('Slow request detected', {
        method: req.method,
        url: req.url,
        statusCode: res.statusCode,
        responseTime,
        userAgent: req.headers['user-agent']
      });
    }
    
    // Call original end method
    originalEnd.call(this, chunk, encoding);
  };
  
  next();
};

/**
 * Performance monitoring decorator
 */
export const monitorPerformance = (name: string) => {
  return (target: any, propertyName: string, descriptor: PropertyDescriptor) => {
    const method = descriptor.value;
    
    descriptor.value = async function (...args: any[]) {
      const startTime = Date.now();
      
      try {
        const result = await method.apply(this, args);
        const duration = Date.now() - startTime;
        
        monitoringService.recordMetric(`${name}.duration`, duration);
        monitoringService.recordMetric(`${name}.success`, 1);
        
        return result;
      } catch (error) {
        const duration = Date.now() - startTime;
        
        monitoringService.recordMetric(`${name}.duration`, duration);
        monitoringService.recordMetric(`${name}.error`, 1);
        
        throw error;
      }
    };
    
    return descriptor;
  };
};

/**
 * Database connection monitoring
 */
export const monitorDatabaseConnection = async (): Promise<boolean> => {
  try {
    const startTime = Date.now();
    
    // This would be replaced with actual database health check
    // For now, we'll simulate a database ping
    await new Promise(resolve => setTimeout(resolve, 10));
    
    const duration = Date.now() - startTime;
    monitoringService.recordMetric('database.ping', duration);
    monitoringService.recordMetric('database.status', 1);
    
    return true;
  } catch (error) {
    monitoringService.recordMetric('database.status', 0);
    logger.error('Database connection check failed', error as Error);
    return false;
  }
};

/**
 * Memory usage monitoring
 */
export const monitorMemoryUsage = (): void => {
  const memoryUsage = process.memoryUsage();
  
  monitoringService.recordMetric('memory.heapUsed', memoryUsage.heapUsed);
  monitoringService.recordMetric('memory.heapTotal', memoryUsage.heapTotal);
  monitoringService.recordMetric('memory.external', memoryUsage.external);
  monitoringService.recordMetric('memory.rss', memoryUsage.rss);
  
  // Log memory warnings
  const heapUsagePercent = memoryUsage.heapUsed / memoryUsage.heapTotal;
  if (heapUsagePercent > 0.8) {
    logger.warn('High memory usage detected', {
      heapUsagePercent: Math.round(heapUsagePercent * 100),
      heapUsed: Math.round(memoryUsage.heapUsed / 1024 / 1024),
      heapTotal: Math.round(memoryUsage.heapTotal / 1024 / 1024)
    });
  }
};

/**
 * Start monitoring services
 */
export const startMonitoring = (): void => {
  if (!environmentConfig.enableMetrics) {
    logger.info('Monitoring disabled by configuration');
    return;
  }
  
  logger.info('Starting monitoring services');
  
  // Monitor memory usage every 30 seconds
  setInterval(monitorMemoryUsage, 30000);
  
  // Monitor database connection every 60 seconds
  setInterval(async () => {
    await monitorDatabaseConnection();
  }, 60000);
  
  // Log metrics summary every 5 minutes
  setInterval(() => {
    const metrics = monitoringService.getRequestMetrics();
    const health = monitoringService.getHealthStatus();
    
    logger.info('Metrics summary', {
      totalRequests: metrics.totalRequests,
      averageResponseTime: Math.round(metrics.averageResponseTime),
      errorRate: Math.round(metrics.errorRate * 100),
      healthStatus: health.status,
      uptime: Math.round(health.metrics.uptime)
    });
  }, 300000);
};

/**
 * Stop monitoring services
 */
export const stopMonitoring = (): void => {
  logger.info('Stopping monitoring services');
  // Clear intervals would be implemented here if we stored interval IDs
};

/**
 * Export metrics in Prometheus format (for external monitoring)
 */
export const exportPrometheusMetrics = (): string => {
  const metrics = monitoringService.getAllMetrics();
  const requestMetrics = monitoringService.getRequestMetrics();
  const health = monitoringService.getHealthStatus();
  
  let output = '';
  
  // Request metrics
  output += `# HELP http_requests_total Total number of HTTP requests\n`;
  output += `# TYPE http_requests_total counter\n`;
  output += `http_requests_total ${requestMetrics.totalRequests}\n\n`;
  
  output += `# HELP http_request_duration_ms Average HTTP request duration in milliseconds\n`;
  output += `# TYPE http_request_duration_ms gauge\n`;
  output += `http_request_duration_ms ${requestMetrics.averageResponseTime}\n\n`;
  
  output += `# HELP http_error_rate HTTP error rate\n`;
  output += `# TYPE http_error_rate gauge\n`;
  output += `http_error_rate ${requestMetrics.errorRate}\n\n`;
  
  // System metrics
  output += `# HELP process_uptime_seconds Process uptime in seconds\n`;
  output += `# TYPE process_uptime_seconds gauge\n`;
  output += `process_uptime_seconds ${health.metrics.uptime}\n\n`;
  
  output += `# HELP process_memory_heap_used_bytes Process heap memory used in bytes\n`;
  output += `# TYPE process_memory_heap_used_bytes gauge\n`;
  output += `process_memory_heap_used_bytes ${health.metrics.memoryUsage.heapUsed}\n\n`;
  
  return output;
};