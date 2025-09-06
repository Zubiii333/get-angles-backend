import { logger } from '../utils/logger';

/**
 * Environment-specific configuration management
 */

export interface EnvironmentConfig {
  // Server configuration
  port: number;
  nodeEnv: 'development' | 'production' | 'test';
  
  // Security configuration
  httpsOnly: boolean;
  trustProxy: boolean;
  corsOrigins: string[];
  
  // Database configuration
  supabaseUrl: string;
  supabaseAnonKey: string;
  
  // File upload configuration
  maxFileSize: number;
  allowedFileTypes: string[];
  uploadPath: string;
  
  // Rate limiting configuration
  rateLimitWindowMs: number;
  rateLimitMaxRequests: number;
  
  // Logging configuration
  logLevel: 'error' | 'warn' | 'info' | 'debug';
  logToFile: boolean;
  logFilePath?: string;
  
  // Payment configuration
  mockPaymentDelay: number;
  mockPaymentSuccessRate: number;
  
  // Security configuration
  maxRequestSize: number;
  sessionTimeout: number;
  
  // Monitoring configuration
  enableMetrics: boolean;
  metricsPort?: number | undefined;
}

/**
 * Load and validate environment configuration
 */
export const loadEnvironmentConfig = (): EnvironmentConfig => {
  const nodeEnv = (process.env['NODE_ENV'] || 'development') as 'development' | 'production' | 'test';
  
  // Validate required environment variables
  const requiredVars = ['SUPABASE_URL', 'SUPABASE_ANON_KEY'];
  const missingVars = requiredVars.filter(varName => !process.env[varName]);
  
  if (missingVars.length > 0) {
    throw new Error(`Missing required environment variables: ${missingVars.join(', ')}`);
  }
  
  const config: EnvironmentConfig = {
    // Server configuration
    port: parseInt(process.env['PORT'] || '3001', 10),
    nodeEnv,
    
    // Security configuration
    httpsOnly: nodeEnv === 'production',
    trustProxy: nodeEnv === 'production',
          corsOrigins: process.env['CORS_ORIGINS'] ? process.env['CORS_ORIGINS'].split(',') : ['http://localhost:5173', 'http://localhost:5174', 'http://localhost:5175', 'http://localhost:5176', 'http://localhost:5177', 'http://localhost:3000'],
    
    // Database configuration
    supabaseUrl: process.env['SUPABASE_URL']!,
    supabaseAnonKey: process.env['SUPABASE_ANON_KEY']!,
    
    // File upload configuration
    maxFileSize: parseInt(process.env['MAX_FILE_SIZE'] || '10485760', 10), // 10MB
    allowedFileTypes: process.env['ALLOWED_FILE_TYPES']?.split(',') || [
      'image/jpeg',
      'image/png',
      'image/gif',
      'video/mp4',
      'video/webm'
    ],
    uploadPath: process.env['UPLOAD_PATH'] || './uploads',
    
    // Rate limiting configuration
    rateLimitWindowMs: parseInt(process.env['RATE_LIMIT_WINDOW_MS'] || '900000', 10), // 15 minutes
    rateLimitMaxRequests: parseInt(process.env['RATE_LIMIT_MAX_REQUESTS'] || '100', 10),
    
    // Logging configuration
    logLevel: (process.env['LOG_LEVEL'] || (nodeEnv === 'production' ? 'info' : 'debug')) as any,
    logToFile: process.env['LOG_TO_FILE'] === 'true' || nodeEnv === 'production',
    logFilePath: process.env['LOG_FILE_PATH'] || './logs/app.log',
    
    // Payment configuration
    mockPaymentDelay: parseInt(process.env['MOCK_PAYMENT_DELAY'] || '1000', 10),
    mockPaymentSuccessRate: parseFloat(process.env['MOCK_PAYMENT_SUCCESS_RATE'] || '0.95'),
    
    // Security configuration
    maxRequestSize: parseInt(process.env['MAX_REQUEST_SIZE'] || '10485760', 10), // 10MB
    sessionTimeout: parseInt(process.env['SESSION_TIMEOUT'] || '28800000', 10), // 8 hours (was 1 hour)
    
    // Monitoring configuration
    enableMetrics: process.env['ENABLE_METRICS'] === 'true' || nodeEnv === 'production',
    metricsPort: process.env['METRICS_PORT'] ? parseInt(process.env['METRICS_PORT'], 10) : undefined
  };
  
  // Validate configuration
  validateConfig(config);
  
  logger.info('Environment configuration loaded', {
    nodeEnv: config.nodeEnv,
    port: config.port,
    httpsOnly: config.httpsOnly,
    corsOrigins: config.corsOrigins,
    logLevel: config.logLevel
  });
  
  return config;
};

/**
 * Validate configuration values
 */
const validateConfig = (config: EnvironmentConfig): void => {
  const errors: string[] = [];
  
  // Validate port
  if (config.port < 1 || config.port > 65535) {
    errors.push('Port must be between 1 and 65535');
  }
  
  // Validate file size limits
  if (config.maxFileSize < 1024 || config.maxFileSize > 100 * 1024 * 1024) {
    errors.push('Max file size must be between 1KB and 100MB');
  }
  
  // Validate rate limiting
  if (config.rateLimitWindowMs < 1000 || config.rateLimitMaxRequests < 1) {
    errors.push('Invalid rate limiting configuration');
  }
  
  // Validate payment configuration
  if (config.mockPaymentSuccessRate < 0 || config.mockPaymentSuccessRate > 1) {
    errors.push('Mock payment success rate must be between 0 and 1');
  }
  
  // Validate URLs
  try {
    new URL(config.supabaseUrl);
  } catch {
    errors.push('Invalid Supabase URL');
  }
  
  if (errors.length > 0) {
    throw new Error(`Configuration validation failed: ${errors.join(', ')}`);
  }
};

/**
 * Get environment-specific database configuration
 */
export const getDatabaseConfig = () => {
  const config = loadEnvironmentConfig();
  
  return {
    url: config.supabaseUrl,
    key: config.supabaseAnonKey,
    options: {
      auth: {
        autoRefreshToken: true,
        persistSession: false
      },
      db: {
        schema: 'public'
      }
    }
  };
};

/**
 * Get environment-specific CORS configuration
 */
export const getCorsConfig = () => {
  const config = loadEnvironmentConfig();
  
  return {
    origin: config.corsOrigins,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-ID'],
    exposedHeaders: ['X-Request-ID'],
    maxAge: 86400 // 24 hours
  };
};

/**
 * Get environment-specific rate limiting configuration
 */
export const getRateLimitConfig = () => {
  const config = loadEnvironmentConfig();
  
  return {
    windowMs: config.rateLimitWindowMs,
    max: config.rateLimitMaxRequests,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      error: {
        code: 'RATE_LIMIT_EXCEEDED',
        message: 'Too many requests from this IP, please try again later'
      },
      timestamp: new Date().toISOString()
    }
  };
};

// Export singleton instance
export const environmentConfig = loadEnvironmentConfig();