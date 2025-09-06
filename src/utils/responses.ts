/**
 * Response utility functions for consistent API responses
 */

export interface ErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: any;
  };
  timestamp: string;
}

export interface SuccessResponse<T = any> {
  success: true;
  data: T;
  timestamp: string;
}

/**
 * Create a standardized error response
 */
export const createErrorResponse = (
  code: string,
  message: string,
  details?: any
): ErrorResponse => {
  return {
    success: false,
    error: {
      code,
      message,
      details
    },
    timestamp: new Date().toISOString()
  };
};

/**
 * Create a standardized success response
 */
export const createSuccessResponse = <T>(data: T): SuccessResponse<T> => {
  return {
    success: true,
    data,
    timestamp: new Date().toISOString()
  };
};