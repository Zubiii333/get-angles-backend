import express from 'express';
import path from 'path';
import fs from 'fs/promises';

/**
 * Static file serving middleware for uploaded media
 */

const UPLOAD_DIR = path.join(process.cwd(), 'uploads');

/**
 * Middleware to serve static files with security checks
 */
export const serveStaticFiles = express.static(UPLOAD_DIR, {
  // Set appropriate headers for different file types
  setHeaders: (res, filePath) => {
    const ext = path.extname(filePath).toLowerCase();
    
    // Set cache headers for media files
    res.setHeader('Cache-Control', 'public, max-age=31536000'); // 1 year
    
    // Set appropriate content types
    switch (ext) {
      case '.jpg':
      case '.jpeg':
        res.setHeader('Content-Type', 'image/jpeg');
        break;
      case '.png':
        res.setHeader('Content-Type', 'image/png');
        break;
      case '.webp':
        res.setHeader('Content-Type', 'image/webp');
        break;
      case '.mp4':
        res.setHeader('Content-Type', 'video/mp4');
        break;
      case '.webm':
        res.setHeader('Content-Type', 'video/webm');
        break;
      case '.mov':
        res.setHeader('Content-Type', 'video/quicktime');
        break;
    }
  },
  
  // Only serve files that exist
  fallthrough: false,
  
  // Set max age for browser caching
  maxAge: '1y'
});

/**
 * Custom middleware to handle file serving with additional security
 */
export const secureFileServing = async (
  req: express.Request, 
  res: express.Response, 
  next: express.NextFunction
): Promise<void> => {
  try {
    const requestedPath = req.path;
    
    // Security check: ensure the path doesn't contain directory traversal attempts
    if (requestedPath.includes('..') || requestedPath.includes('~')) {
      res.status(403).json({
        success: false,
        error: {
          code: 'FORBIDDEN_PATH',
          message: 'Access denied',
          details: 'Invalid file path'
        },
        timestamp: new Date().toISOString()
      });
      return;
    }
    
    // Only allow access to files in images/ and videos/ subdirectories
    const allowedPaths = ['/images/', '/videos/'];
    const isAllowedPath = allowedPaths.some(allowedPath => 
      requestedPath.startsWith(allowedPath)
    );
    
    if (!isAllowedPath) {
      res.status(404).json({
        success: false,
        error: {
          code: 'FILE_NOT_FOUND',
          message: 'File not found',
          details: 'The requested file does not exist'
        },
        timestamp: new Date().toISOString()
      });
      return;
    }
    
    // Check if file exists before serving
    const fullPath = path.join(UPLOAD_DIR, requestedPath);
    
    try {
      await fs.access(fullPath);
    } catch (error) {
      res.status(404).json({
        success: false,
        error: {
          code: 'FILE_NOT_FOUND',
          message: 'File not found',
          details: 'The requested file does not exist'
        },
        timestamp: new Date().toISOString()
      });
      return;
    }
    
    // File exists and path is valid, continue to static file serving
    next();
  } catch (error) {
    console.error('Error in secure file serving middleware:', error);
    res.status(500).json({
      success: false,
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'An unexpected error occurred',
        details: 'Please try again later'
      },
      timestamp: new Date().toISOString()
    });
  }
};

/**
 * Initialize upload directories if they don't exist
 */
export async function initializeUploadDirectories(): Promise<void> {
  try {
    const directories = [
      UPLOAD_DIR,
      path.join(UPLOAD_DIR, 'images'),
      path.join(UPLOAD_DIR, 'videos')
    ];
    
    for (const dir of directories) {
      try {
        await fs.access(dir);
      } catch (error) {
        await fs.mkdir(dir, { recursive: true });
        console.log(`Created upload directory: ${dir}`);
      }
    }
  } catch (error) {
    console.error('Error initializing upload directories:', error);
    throw error;
  }
}