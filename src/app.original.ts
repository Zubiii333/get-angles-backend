// Main application entry point
import express from 'express';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import { secureFileServing, serveStaticFiles, initializeUploadDirectories } from './middleware/staticFiles';
import { 
  globalErrorHandler, 
  notFoundHandler, 
  setupGlobalErrorHandlers,
  handleRateLimitError 
} from './middleware/errorHandler';
import { addRequestId, sanitizeInputs } from './middleware/validation';
import { 
  enforceHTTPS, 
  securityHeaders, 
  requestSizeLimiter, 
  securityAuditLogger,
  suspiciousActivityDetector 
} from './middleware/security';
import { logger } from './utils/logger';
import { initializeNotificationCleanup } from './utils/notificationCleanup';
import { initializeScheduler } from './utils/scheduler';
import { 
  requestMonitoring, 
  startMonitoring, 
  monitoringService,
  exportPrometheusMetrics 
} from './utils/monitoring';
import { 
  environmentConfig, 
  getCorsConfig, 
  getRateLimitConfig 
} from './config/environment';

const app = express();

// Trust proxy if configured (for load balancers, reverse proxies)
if (environmentConfig.trustProxy) {
  app.set('trust proxy', 1);
}

// Setup global error handlers for uncaught exceptions
setupGlobalErrorHandlers();

// Initialize upload directories
initializeUploadDirectories().catch(console.error);

// Initialize notification cleanup
initializeNotificationCleanup();

// Initialize scheduler for automated tasks
initializeScheduler({
  statusUpdateInterval: 60 * 60 * 1000, // 1 hour
  notificationCleanupInterval: 24 * 60 * 60 * 1000, // 24 hours
  enableLogging: true
});

// Start monitoring services
startMonitoring();

// HTTPS enforcement (production only)
app.use(enforceHTTPS);

// Enhanced security headers
app.use(securityHeaders);

// CORS configuration
app.use(cors(getCorsConfig()));

// Request monitoring
app.use(requestMonitoring);

// Security audit logging
app.use(securityAuditLogger);

// Request size limiting
app.use(requestSizeLimiter);

// Suspicious activity detection
app.use(suspiciousActivityDetector);

// Request tracking middleware
app.use(addRequestId);

// Rate limiting with environment-based configuration
const rateLimitConfig = getRateLimitConfig();
const limiter = rateLimit({
  ...rateLimitConfig,
  handler: (req, res) => {
    const error = handleRateLimitError(req);
    res.status(error.statusCode).json({
      success: false,
      error: {
        code: error.code,
        message: error.message
      },
      timestamp: new Date().toISOString()
    });
  }
});
app.use(limiter);

// Body parsing middleware with error handling
app.use(express.json({
  limit: '10mb',
  verify: (_req, _res, buf) => {
    try {
      JSON.parse(buf.toString());
    } catch (error) {
      logger.validationError('Invalid JSON in request body', { error: (error as Error).message });
      throw new Error('Invalid JSON format');
    }
  }
}));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Input sanitization middleware
app.use(sanitizeInputs);

// Static file serving for uploads
app.use('/uploads', secureFileServing, serveStaticFiles);

// Root endpoint - API information
app.get('/', (_req, res) => {
  res.json({
    name: 'Crowdfunding Backend API',
    version: '1.0.0',
    status: 'running',
    endpoints: {
      health: '/health',
      api: '/api',
      dashboard: '/api/dashboard/creator',
      projects: '/api/projects',
      auth: '/api/auth',
      funding: '/api/funding',
      notifications: '/api/notifications'
    },
    timestamp: new Date().toISOString()
  });
});

// Health check endpoint
app.get('/health', (_req, res) => {
  res.json({ status: 'OK', timestamp: new Date().toISOString() });
});

// Detailed health check endpoint
app.get('/health/detailed', (_req, res) => {
  const healthStatus = monitoringService.getHealthStatus();
  res.json({
    ...healthStatus,
    timestamp: new Date().toISOString(),
    version: '1.0.0',
    environment: environmentConfig.nodeEnv
  });
});

// Metrics endpoint (Prometheus format)
app.get('/metrics', (_req, res) => {
  if (!environmentConfig.enableMetrics) {
    res.status(404).json({
      success: false,
      error: {
        code: 'METRICS_DISABLED',
        message: 'Metrics endpoint is disabled'
      }
    });
    return;
  }
  
  res.set('Content-Type', 'text/plain');
  res.send(exportPrometheusMetrics());
});

// Import API routes
import apiRoutes from './routes';

// Mount API routes
app.use('/api', apiRoutes);

// 404 handler for unmatched routes
app.use(notFoundHandler);

// Global error handling middleware (must be last)
app.use(globalErrorHandler);

const PORT = environmentConfig.port;

const server = app.listen(PORT, () => {
  logger.info(`Server started successfully on port ${PORT}`, {
    port: PORT,
    environment: environmentConfig.nodeEnv,
    nodeVersion: process.version,
    httpsOnly: environmentConfig.httpsOnly,
    metricsEnabled: environmentConfig.enableMetrics
  });
});

// Graceful shutdown handling
const gracefulShutdown = (signal: string) => {
  logger.info(`Received ${signal}, starting graceful shutdown...`);
  
  server.close(() => {
    logger.info('HTTP server closed');
    
    // Close database connections, cleanup resources, etc.
    process.exit(0);
  });
  
  // Force close after 10 seconds
  setTimeout(() => {
    logger.error('Forced shutdown after timeout');
    process.exit(1);
  }, 10000);
};

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

export default app;