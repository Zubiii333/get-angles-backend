import { Request, Response, NextFunction } from 'express';
import helmet from 'helmet';
import { logger } from '../utils/logger';

/**
 * Enhanced security middleware for production deployment
 */

/**
 * HTTPS enforcement middleware
 * Redirects HTTP requests to HTTPS in production
 */
export const enforceHTTPS = (req: Request, res: Response, next: NextFunction): void => {
  // Skip HTTPS enforcement in development
  if (process.env['NODE_ENV'] !== 'production') {
    return next();
  }

  // Check if request is already HTTPS
  if (req.secure || req.headers['x-forwarded-proto'] === 'https') {
    return next();
  }

  // Log HTTP access attempt in production
  logger.security('HTTP request redirected to HTTPS', {
    url: req.url,
    method: req.method,
    ip: req.ip,
    userAgent: req.headers['user-agent']
  });

  // Redirect to HTTPS
  const httpsUrl = `https://${req.headers.host}${req.url}`;
  res.redirect(301, httpsUrl);
};

/**
 * Enhanced security headers configuration
 */
export const securityHeaders = helmet({
  // Content Security Policy
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      fontSrc: ["'self'", "https://fonts.gstatic.com"],
      imgSrc: ["'self'", "data:", "https:", "blob:"],
      scriptSrc: ["'self'"],
      objectSrc: ["'none'"],
      mediaSrc: ["'self'", "blob:"],
      frameSrc: ["'none'"],
      connectSrc: ["'self'", process.env['SUPABASE_URL'] || ""],
      upgradeInsecureRequests: process.env['NODE_ENV'] === 'production' ? [] : null,
    },
  },
  
  // HTTP Strict Transport Security
  hsts: {
    maxAge: 31536000, // 1 year
    includeSubDomains: true,
    preload: true
  },
  
  // X-Frame-Options
  frameguard: {
    action: 'deny'
  },
  
  // X-Content-Type-Options
  noSniff: true,
  
  // X-XSS-Protection
  xssFilter: true,
  
  // Referrer Policy
  referrerPolicy: {
    policy: 'strict-origin-when-cross-origin'
  },
  
  // Cross-Origin Resource Policy
  crossOriginResourcePolicy: {
    policy: 'cross-origin'
  },
  
  // Cross-Origin Opener Policy
  crossOriginOpenerPolicy: {
    policy: 'same-origin-allow-popups'
  },
  
  // Cross-Origin Embedder Policy
  crossOriginEmbedderPolicy: false, // Disabled for compatibility
  
  // Hide X-Powered-By header
  hidePoweredBy: true,
  
  // DNS Prefetch Control
  dnsPrefetchControl: {
    allow: false
  }
});

/**
 * Request size limiting middleware
 */
export const requestSizeLimiter = (req: Request, res: Response, next: NextFunction): void => {
  const maxSize = parseInt(process.env['MAX_REQUEST_SIZE'] || '10485760', 10); // 10MB default
  
  if (req.headers['content-length']) {
    const contentLength = parseInt(req.headers['content-length'], 10);
    
    if (contentLength > maxSize) {
      logger.security('Request size limit exceeded', {
        contentLength,
        maxSize,
        url: req.url,
        method: req.method,
        ip: req.ip
      });
      
      res.status(413).json({
        success: false,
        error: {
          code: 'REQUEST_TOO_LARGE',
          message: 'Request entity too large'
        },
        timestamp: new Date().toISOString()
      });
      return;
    }
  }
  
  next();
};

/**
 * IP whitelist middleware for admin endpoints
 */
export const ipWhitelist = (allowedIPs: string[] = []) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    // Skip IP filtering in development
    if (process.env['NODE_ENV'] !== 'production') {
      return next();
    }
    
    if (allowedIPs.length === 0) {
      return next();
    }
    
    const clientIP = req.ip || req.connection.remoteAddress || req.headers['x-forwarded-for'] as string;
    
    if (!allowedIPs.includes(clientIP)) {
      logger.security('IP access denied', {
        clientIP,
        allowedIPs,
        url: req.url,
        method: req.method
      });
      
      res.status(403).json({
        success: false,
        error: {
          code: 'IP_NOT_ALLOWED',
          message: 'Access denied from this IP address'
        },
        timestamp: new Date().toISOString()
      });
      return;
    }
    
    next();
  };
};

/**
 * Request method validation middleware
 */
export const methodValidator = (allowedMethods: string[]) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!allowedMethods.includes(req.method)) {
      logger.security('Method not allowed', {
        method: req.method,
        allowedMethods,
        url: req.url,
        ip: req.ip
      });
      
      res.status(405).json({
        success: false,
        error: {
          code: 'METHOD_NOT_ALLOWED',
          message: `Method ${req.method} not allowed`
        },
        timestamp: new Date().toISOString()
      });
      return;
    }
    
    next();
  };
};

/**
 * Security audit logging middleware
 */
export const securityAuditLogger = (req: Request, res: Response, next: NextFunction): void => {
  // Log security-relevant events
  const securityHeaders = {
    authorization: req.headers.authorization ? '[REDACTED]' : undefined,
    'x-forwarded-for': req.headers['x-forwarded-for'],
    'user-agent': req.headers['user-agent'],
    'x-real-ip': req.headers['x-real-ip']
  };
  
  logger.security('Request received', {
    method: req.method,
    url: req.url,
    ip: req.ip,
    headers: securityHeaders,
    timestamp: new Date().toISOString()
  });
  
  next();
};

/**
 * Suspicious activity detection middleware
 */
export const suspiciousActivityDetector = (req: Request, res: Response, next: NextFunction): void => {
  const suspiciousPatterns = [
    /\.\./,  // Path traversal
    /<script/i,  // XSS attempts
    /union.*select/i,  // SQL injection
    /javascript:/i,  // JavaScript injection
    /vbscript:/i,  // VBScript injection
    /onload=/i,  // Event handler injection
    /onerror=/i,  // Error handler injection
  ];
  
  const checkString = (str: string): boolean => {
    return suspiciousPatterns.some(pattern => pattern.test(str));
  };
  
  const checkObject = (obj: any): boolean => {
    if (typeof obj === 'string') {
      return checkString(obj);
    }
    
    if (Array.isArray(obj)) {
      return obj.some(checkObject);
    }
    
    if (obj && typeof obj === 'object') {
      return Object.values(obj).some(checkObject);
    }
    
    return false;
  };
  
  // Check URL, query parameters, and body for suspicious content
  const suspicious = 
    checkString(req.url) ||
    checkObject(req.query) ||
    checkObject(req.body);
  
  if (suspicious) {
    logger.security('Suspicious activity detected', {
      url: req.url,
      method: req.method,
      ip: req.ip,
      userAgent: req.headers['user-agent'],
      query: req.query,
      body: typeof req.body === 'object' ? '[OBJECT]' : req.body
    });
    
    res.status(400).json({
      success: false,
      error: {
        code: 'SUSPICIOUS_REQUEST',
        message: 'Request contains suspicious content'
      },
      timestamp: new Date().toISOString()
    });
    return;
  }
  
  next();
};