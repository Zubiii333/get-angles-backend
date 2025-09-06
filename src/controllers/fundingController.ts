/**
 * Funding Controller - handles funding-related HTTP requests
 */

import { Request, Response } from 'express';
import { FundingService } from '../services/fundingService';
import { CreateFundingRequest, FundingListQuery } from '../models/Funding';
import { paymentService } from '../services/paymentService';

/**
 * Funding Controller class
 */
export class FundingController {
  /**
   * Create a new funding transaction
   * POST /api/funding/projects/:projectId/fund
   */
  static async createFunding(req: Request, res: Response): Promise<void> {
    try {
      const { projectId } = req.params;
      const { amount, paymentMethod } = req.body;
      const funderId = req.user?.id;

      // Debug logging for user authentication and role
      console.log('=== FUNDING CONTROLLER DEBUG ===');
      console.log('User:', req.user);
      console.log('User ID:', funderId);
      console.log('User Type:', req.user?.userType);
      console.log('Project ID:', projectId);
      console.log('Amount:', amount);
      console.log('Payment Method:', paymentMethod);

      if (!funderId) {
        console.log('Authentication failed - no user ID');
        res.status(401).json({
          success: false,
          error: {
            code: 'UNAUTHORIZED',
            message: 'Authentication required',
          },
          timestamp: new Date().toISOString(),
        });
        return;
      }

      if (!projectId) {
        res.status(400).json({
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Project ID is required',
          },
          timestamp: new Date().toISOString(),
        });
        return;
      }

      const fundingRequest: CreateFundingRequest = {
        projectId,
        amount: Number(amount),
        paymentMethod,
      };

      console.log('Calling FundingService.createFunding with:', { funderId, fundingRequest });
      const result = await FundingService.createFunding(funderId, fundingRequest);
      console.log('FundingService result:', result);

      if (result.success) {
        res.status(201).json({
          success: true,
          data: {
            funding: result.funding,
            milestones: result.milestones,
          },
          timestamp: new Date().toISOString(),
        });
      } else {
        res.status(400).json({
          success: false,
          error: {
            code: 'FUNDING_ERROR',
            message: result.error || 'Failed to process funding',
          },
          timestamp: new Date().toISOString(),
        });
      }
    } catch (error) {
      console.error('Error in createFunding:', error);
      res.status(500).json({
        success: false,
        error: {
          code: 'INTERNAL_SERVER_ERROR',
          message: 'An unexpected error occurred',
        },
        timestamp: new Date().toISOString(),
      });
    }
  }

  /**
   * Get funding history for the authenticated user
   * GET /api/funding/user/contributions
   */
  static async getUserContributions(req: Request, res: Response): Promise<void> {
    try {
      const funderId = req.user?.id;

      if (!funderId) {
        res.status(401).json({
          success: false,
          error: {
            code: 'UNAUTHORIZED',
            message: 'Authentication required',
          },
          timestamp: new Date().toISOString(),
        });
        return;
      }

      const query: FundingListQuery = {
        page: parseInt(req.query.page as string) || 1,
        limit: parseInt(req.query.limit as string) || 20,
        sortBy: (req.query.sortBy as any) || 'created_at',
        sortOrder: (req.query.sortOrder as any) || 'desc',
      };

      const contributions = await FundingService.getFunderContributions(funderId, query);

      if (contributions) {
        res.json({
          success: true,
          data: contributions,
          timestamp: new Date().toISOString(),
        });
      } else {
        res.status(404).json({
          success: false,
          error: {
            code: 'NOT_FOUND',
            message: 'No contributions found',
          },
          timestamp: new Date().toISOString(),
        });
      }
    } catch (error) {
      console.error('Error in getUserContributions:', error);
      res.status(500).json({
        success: false,
        error: {
          code: 'INTERNAL_SERVER_ERROR',
          message: 'An unexpected error occurred',
        },
        timestamp: new Date().toISOString(),
      });
    }
  }

  /**
   * Get funding summary for a specific project
   * GET /api/funding/projects/:projectId/summary
   */
  static async getProjectFunding(req: Request, res: Response): Promise<void> {
    try {
      const { projectId } = req.params;

      if (!projectId) {
        res.status(400).json({
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Project ID is required',
          },
          timestamp: new Date().toISOString(),
        });
        return;
      }

      const fundingSummary = await FundingService.getProjectFunding(projectId);

      if (fundingSummary) {
        res.json({
          success: true,
          data: fundingSummary,
          timestamp: new Date().toISOString(),
        });
      } else {
        res.status(404).json({
          success: false,
          error: {
            code: 'NOT_FOUND',
            message: 'Project funding data not found',
          },
          timestamp: new Date().toISOString(),
        });
      }
    } catch (error) {
      console.error('Error in getProjectFunding:', error);
      res.status(500).json({
        success: false,
        error: {
          code: 'INTERNAL_SERVER_ERROR',
          message: 'An unexpected error occurred',
        },
        timestamp: new Date().toISOString(),
      });
    }
  }

  /**
   * Get funding list with filters
   * GET /api/funding/list
   */
  static async getFundingList(req: Request, res: Response): Promise<void> {
    try {
      const funderId = req.user?.id;

      if (!funderId) {
        res.status(401).json({
          success: false,
          error: {
            code: 'UNAUTHORIZED',
            message: 'Authentication required',
          },
          timestamp: new Date().toISOString(),
        });
        return;
      }

      const query: FundingListQuery = {
        page: parseInt(req.query.page as string) || 1,
        limit: parseInt(req.query.limit as string) || 20,
        projectId: req.query.projectId as string,
        funderId: req.query.funderId as string || funderId, // Default to current user
        status: req.query.status as any,
        minAmount: req.query.minAmount ? parseFloat(req.query.minAmount as string) : undefined,
        maxAmount: req.query.maxAmount ? parseFloat(req.query.maxAmount as string) : undefined,
        sortBy: (req.query.sortBy as any) || 'created_at',
        sortOrder: (req.query.sortOrder as any) || 'desc',
      };

      const fundingList = await FundingService.getFundingList(query);

      if (fundingList) {
        res.json({
          success: true,
          data: fundingList,
          timestamp: new Date().toISOString(),
        });
      } else {
        res.status(404).json({
          success: false,
          error: {
            code: 'NOT_FOUND',
            message: 'No funding records found',
          },
          timestamp: new Date().toISOString(),
        });
      }
    } catch (error) {
      console.error('Error in getFundingList:', error);
      res.status(500).json({
        success: false,
        error: {
          code: 'INTERNAL_SERVER_ERROR',
          message: 'An unexpected error occurred',
        },
        timestamp: new Date().toISOString(),
      });
    }
  }

  /**
   * Get funding statistics for a project
   * GET /api/funding/projects/:projectId/stats
   */
  static async getProjectFundingStats(req: Request, res: Response): Promise<void> {
    try {
      const { projectId } = req.params;

      if (!projectId) {
        res.status(400).json({
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Project ID is required',
          },
          timestamp: new Date().toISOString(),
        });
        return;
      }

      const stats = await FundingService.getProjectFundingStats(projectId);

      if (stats) {
        res.json({
          success: true,
          data: stats,
          timestamp: new Date().toISOString(),
        });
      } else {
        res.status(404).json({
          success: false,
          error: {
            code: 'NOT_FOUND',
            message: 'Project funding statistics not found',
          },
          timestamp: new Date().toISOString(),
        });
      }
    } catch (error) {
      console.error('Error in getProjectFundingStats:', error);
      res.status(500).json({
        success: false,
        error: {
          code: 'INTERNAL_SERVER_ERROR',
          message: 'An unexpected error occurred',
        },
        timestamp: new Date().toISOString(),
      });
    }
  }

  /**
   * Get funding statistics for the authenticated user
   * GET /api/funding/user/stats
   */
  static async getUserFundingStats(req: Request, res: Response): Promise<void> {
    try {
      const funderId = req.user?.id;

      if (!funderId) {
        res.status(401).json({
          success: false,
          error: {
            code: 'UNAUTHORIZED',
            message: 'Authentication required',
          },
          timestamp: new Date().toISOString(),
        });
        return;
      }

      const stats = await FundingService.getFunderStats(funderId);

      if (stats) {
        res.json({
          success: true,
          data: stats,
          timestamp: new Date().toISOString(),
        });
      } else {
        res.status(404).json({
          success: false,
          error: {
            code: 'NOT_FOUND',
            message: 'User funding statistics not found',
          },
          timestamp: new Date().toISOString(),
        });
      }
    } catch (error) {
      console.error('Error in getUserFundingStats:', error);
      res.status(500).json({
        success: false,
        error: {
          code: 'INTERNAL_SERVER_ERROR',
          message: 'An unexpected error occurred',
        },
        timestamp: new Date().toISOString(),
      });
    }
  }

  /**
   * Get available payment methods
   * GET /api/funding/payment-methods
   */
  static async getPaymentMethods(req: Request, res: Response): Promise<void> {
    try {
      const paymentMethods = paymentService.getPaymentMethods();

      res.json({
        success: true,
        data: paymentMethods,
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      console.error('Error in getPaymentMethods:', error);
      res.status(500).json({
        success: false,
        error: {
          code: 'INTERNAL_SERVER_ERROR',
          message: 'An unexpected error occurred',
        },
        timestamp: new Date().toISOString(),
      });
    }
  }
}