/**
 * Dashboard Controller - handles creator and funder dashboard endpoints
 */

import { Request, Response } from 'express';
import { DashboardService } from '../services/dashboardService';
import { NotificationService } from '../services/notificationService';
import { DatabaseUtils } from '../utils/database';
import { FundingDatabase, FundingModel } from '../models/Funding';
import { ProjectDatabase } from '../models/Project';
import { ProjectService } from '../services/projectService';
import { FundingService } from '../services/fundingService';
import { ProjectModel } from '../models/Project';

// Use the global Express Request interface which already has user defined

export class DashboardController {
  /**
   * Get creator dashboard data
   * GET /api/dashboard/creator
   */
  static async getCreatorDashboard(req: Request, res: Response): Promise<Response> {
    try {
      if (!req.user) {
        return res.status(401).json({
          success: false,
          error: {
            code: 'UNAUTHORIZED',
            message: 'Authentication required'
          },
          timestamp: new Date().toISOString()
        });
      }

      const creatorId = req.user.id;
      const dashboardData = await DashboardService.getCreatorDashboard(creatorId);

      if (!dashboardData) {
        return res.status(500).json({
          success: false,
          error: {
            code: 'INTERNAL_SERVER_ERROR',
            message: 'Failed to fetch dashboard data'
          },
          timestamp: new Date().toISOString()
        });
      }

      return res.json({
        success: true,
        data: dashboardData,
        timestamp: new Date().toISOString()
      });
    } catch (error) {
      console.error('Creator dashboard error:', error);
      return res.status(500).json({
        success: false,
        error: {
          code: 'INTERNAL_SERVER_ERROR',
          message: 'An unexpected error occurred'
        },
        timestamp: new Date().toISOString()
      });
    }
  }

  /**
   * Get funding history for a specific project
   * GET /api/dashboard/creator/projects/:id/funding-history
   */
  static async getProjectFundingHistory(req: Request, res: Response): Promise<Response> {
    try {
      if (!req.user) {
        return res.status(401).json({
          success: false,
          error: {
            code: 'UNAUTHORIZED',
            message: 'Authentication required'
          },
          timestamp: new Date().toISOString()
        });
      }

      const projectId = req.params['id'];
      const creatorId = req.user.id;

      if (!projectId) {
        return res.status(400).json({
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Project ID is required'
          },
          timestamp: new Date().toISOString()
        });
      }

      const fundingHistory = await DashboardService.getProjectFundingHistory(projectId, creatorId);

      if (!fundingHistory) {
        return res.status(404).json({
          success: false,
          error: {
            code: 'NOT_FOUND',
            message: 'Project not found or access denied'
          },
          timestamp: new Date().toISOString()
        });
      }

      return res.json({
        success: true,
        data: fundingHistory,
        timestamp: new Date().toISOString()
      });
    } catch (error) {
      console.error('Project funding history error:', error);
      return res.status(500).json({
        success: false,
        error: {
          code: 'INTERNAL_SERVER_ERROR',
          message: 'An unexpected error occurred'
        },
        timestamp: new Date().toISOString()
      });
    }
  }

  /**
   * Get creator notifications
   * GET /api/dashboard/creator/notifications
   */
  static async getCreatorNotifications(req: Request, res: Response): Promise<Response> {
    try {
      if (!req.user) {
        return res.status(401).json({
          success: false,
          error: {
            code: 'UNAUTHORIZED',
            message: 'Authentication required'
          },
          timestamp: new Date().toISOString()
        });
      }

      const creatorId = req.user.id;
      const page = parseInt(req.query['page'] as string) || 1;
      const limit = Math.min(parseInt(req.query['limit'] as string) || 20, 50);
      const type = req.query['type'] as string;
      const readParam = req.query['read'];
      const read = readParam === 'true' ? true : readParam === 'false' ? false : undefined;

      const queryOptions: any = {
        page,
        limit,
        type: type as any, // Type assertion for now
      };
      
      if (read !== undefined) {
        queryOptions.read = read;
      }

      const notifications = await NotificationService.getUserNotifications(creatorId, queryOptions);

      if (!notifications) {
        return res.status(500).json({
          success: false,
          error: {
            code: 'INTERNAL_SERVER_ERROR',
            message: 'Failed to fetch notifications'
          },
          timestamp: new Date().toISOString()
        });
      }

      return res.json({
        success: true,
        data: notifications,
        timestamp: new Date().toISOString()
      });
    } catch (error) {
      console.error('Creator notifications error:', error);
      return res.status(500).json({
        success: false,
        error: {
          code: 'INTERNAL_SERVER_ERROR',
          message: 'An unexpected error occurred'
        },
        timestamp: new Date().toISOString()
      });
    }
  }

  /**
   * Mark notification as read
   * PUT /api/dashboard/creator/notifications/:id/read
   */
  static async markNotificationAsRead(req: Request, res: Response): Promise<Response> {
    try {
      if (!req.user) {
        return res.status(401).json({
          success: false,
          error: {
            code: 'UNAUTHORIZED',
            message: 'Authentication required'
          },
          timestamp: new Date().toISOString()
        });
      }

      const notificationId = req.params['id'];
      const userId = req.user.id;

      if (!notificationId) {
        return res.status(400).json({
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Notification ID is required'
          },
          timestamp: new Date().toISOString()
        });
      }

      const success = await NotificationService.markAsRead(notificationId, userId);

      if (!success) {
        return res.status(404).json({
          success: false,
          error: {
            code: 'NOT_FOUND',
            message: 'Notification not found or access denied'
          },
          timestamp: new Date().toISOString()
        });
      }

      return res.json({
        success: true,
        message: 'Notification marked as read',
        timestamp: new Date().toISOString()
      });
    } catch (error) {
      console.error('Mark notification as read error:', error);
      return res.status(500).json({
        success: false,
        error: {
          code: 'INTERNAL_SERVER_ERROR',
          message: 'An unexpected error occurred'
        },
        timestamp: new Date().toISOString()
      });
    }
  }

  /**
   * Get funder dashboard data
   * GET /api/dashboard/funder
   */
  static async getFunderDashboard(req: Request, res: Response): Promise<Response> {
    try {
      if (!req.user) {
        return res.status(401).json({
          success: false,
          error: {
            code: 'UNAUTHORIZED',
            message: 'Authentication required'
          },
          timestamp: new Date().toISOString()
        });
      }

      const funderId = req.user.id;
      const dashboardData = await DashboardService.getFunderDashboard(funderId);

      if (!dashboardData) {
        return res.status(500).json({
          success: false,
          error: {
            code: 'INTERNAL_SERVER_ERROR',
            message: 'Failed to fetch dashboard data'
          },
          timestamp: new Date().toISOString()
        });
      }

      return res.json({
        success: true,
        data: dashboardData,
        timestamp: new Date().toISOString()
      });
    } catch (error) {
      console.error('Funder dashboard error:', error);
      return res.status(500).json({
        success: false,
        error: {
          code: 'INTERNAL_SERVER_ERROR',
          message: 'An unexpected error occurred'
        },
        timestamp: new Date().toISOString()
      });
    }
  }

  /**
   * Get funder's contribution history
   * GET /api/dashboard/funder/contributions
   */
  static async getFunderContributions(req: Request, res: Response): Promise<Response> {
    try {
      if (!req.user) {
        return res.status(401).json({
          success: false,
          error: {
            code: 'UNAUTHORIZED',
            message: 'Authentication required'
          },
          timestamp: new Date().toISOString()
        });
      }

      const funderId = req.user.id;
      const page = parseInt(req.query['page'] as string) || 1;
      const limit = Math.min(parseInt(req.query['limit'] as string) || 20, 50);

      // Get contributions with pagination
      const contributionsResult = await DatabaseUtils.findMany<FundingDatabase & {
        projects: ProjectDatabase;
      }>('funding', {
        select: `
          *,
          projects:project_id (
            title,
            goal_amount,
            current_funding,
            status,
            deadline
          )
        `,
        where: { 
          funder_id: funderId,
          payment_status: 'completed'
        },
        orderBy: { field: 'created_at', direction: 'desc' },
        pagination: { page, limit }
      });

      if (!contributionsResult.data) {
        return res.status(500).json({
          success: false,
          error: {
            code: 'INTERNAL_SERVER_ERROR',
            message: 'Failed to fetch contributions'
          },
          timestamp: new Date().toISOString()
        });
      }

      const contributions = contributionsResult.data.map(c => ({
        id: c.id,
        projectId: c.project_id,
        projectTitle: c.projects?.title || 'Unknown Project',
        amount: Number(c.amount),
        contributionDate: new Date(c.created_at),
        projectStatus: c.projects?.status || 'unknown',
        projectGoalAmount: Number(c.projects?.goal_amount || 0),
        projectCurrentFunding: Number(c.projects?.current_funding || 0),
        projectDeadline: c.projects?.deadline ? new Date(c.projects.deadline) : null,
        transactionId: c.transaction_id || c.id
      }));

      return res.json({
        success: true,
        data: {
          contributions,
          pagination: {
            page,
            limit,
            total: contributionsResult.count || 0,
            totalPages: Math.ceil((contributionsResult.count || 0) / limit)
          }
        },
        timestamp: new Date().toISOString()
      });
    } catch (error) {
      console.error('Funder contributions error:', error);
      return res.status(500).json({
        success: false,
        error: {
          code: 'INTERNAL_SERVER_ERROR',
          message: 'An unexpected error occurred'
        },
        timestamp: new Date().toISOString()
      });
    }
  }

  /**
   * Get funder notifications
   * GET /api/dashboard/funder/notifications
   */
  static async getFunderNotifications(req: Request, res: Response): Promise<Response> {
    try {
      if (!req.user) {
        return res.status(401).json({
          success: false,
          error: {
            code: 'UNAUTHORIZED',
            message: 'Authentication required'
          },
          timestamp: new Date().toISOString()
        });
      }

      const funderId = req.user.id;
      const page = parseInt(req.query['page'] as string) || 1;
      const limit = Math.min(parseInt(req.query['limit'] as string) || 20, 50);
      const type = req.query['type'] as string;
      const readParam = req.query['read'];
      const read = readParam === 'true' ? true : readParam === 'false' ? false : undefined;

      const queryOptions: any = {
        page,
        limit,
        type: type as any,
      };
      
      if (read !== undefined) {
        queryOptions.read = read;
      }

      const notifications = await NotificationService.getUserNotifications(funderId, queryOptions);

      if (!notifications) {
        return res.status(500).json({
          success: false,
          error: {
            code: 'INTERNAL_SERVER_ERROR',
            message: 'Failed to fetch notifications'
          },
          timestamp: new Date().toISOString()
        });
      }

      return res.json({
        success: true,
        data: notifications,
        timestamp: new Date().toISOString()
      });
    } catch (error) {
      console.error('Funder notifications error:', error);
      return res.status(500).json({
        success: false,
        error: {
          code: 'INTERNAL_SERVER_ERROR',
          message: 'An unexpected error occurred'
        },
        timestamp: new Date().toISOString()
      });
    }
  }

  /**
   * Get project progress for a funded project
   * GET /api/dashboard/funder/projects/:id/progress
   */
  static async getFundedProjectProgress(req: Request, res: Response): Promise<Response> {
    try {
      if (!req.user) {
        return res.status(401).json({
          success: false,
          error: {
            code: 'UNAUTHORIZED',
            message: 'Authentication required'
          },
          timestamp: new Date().toISOString()
        });
      }

      const projectId = req.params['id'];
      const funderId = req.user.id;

      if (!projectId) {
        return res.status(400).json({
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Project ID is required'
          },
          timestamp: new Date().toISOString()
        });
      }

      // Verify that the funder has contributed to this project
      const contributionResult = await DatabaseUtils.findMany<FundingDatabase>('funding', {
        where: { 
          project_id: projectId,
          funder_id: funderId,
          payment_status: 'completed'
        },
        pagination: { page: 1, limit: 1 }
      });

      if (!contributionResult.data || contributionResult.data.length === 0) {
        return res.status(403).json({
          success: false,
          error: {
            code: 'ACCESS_DENIED',
            message: 'You have not contributed to this project'
          },
          timestamp: new Date().toISOString()
        });
      }

      // Get project details
      const projectResult = await ProjectService.getProjectById(projectId);
      if (!projectResult.project) {
        return res.status(404).json({
          success: false,
          error: {
            code: 'NOT_FOUND',
            message: 'Project not found'
          },
          timestamp: new Date().toISOString()
        });
      }

      const project = projectResult.project;

      // Get funding summary for milestones
      const fundingSummary = await FundingService.getProjectFunding(projectId);
      const milestones = fundingSummary ? 
        DashboardService['calculateProjectMilestones'](project, fundingSummary.fundingHistory) : [];

      // Calculate progress
      const progress = {
        fundingProgress: ProjectModel.getFundingProgress(project),
        goalReached: ProjectModel.hasReachedGoal(project),
        daysRemaining: ProjectModel.getDaysRemaining(project),
        isExpired: ProjectModel.isExpired(project),
        finalOutcome: DashboardService['determineFinalOutcome'](project)
      };

      const contribution = FundingModel.fromDatabase(contributionResult.data[0]!);

      return res.json({
        success: true,
        data: {
          project: {
            id: project.id,
            title: project.title,
            description: project.description,
            goalAmount: project.goalAmount,
            currentFunding: project.currentFunding,
            backerCount: project.backerCount,
            status: project.status,
            deadline: project.deadline,
            imageUrls: project.imageUrls
          },
          contribution: {
            amount: contribution.amount,
            contributionDate: contribution.createdAt,
            transactionId: contribution.transactionId || contribution.id
          },
          progress,
          milestones
        },
        timestamp: new Date().toISOString()
      });
    } catch (error) {
      console.error('Funded project progress error:', error);
      return res.status(500).json({
        success: false,
        error: {
          code: 'INTERNAL_SERVER_ERROR',
          message: 'An unexpected error occurred'
        },
        timestamp: new Date().toISOString()
      });
    }
  }
}