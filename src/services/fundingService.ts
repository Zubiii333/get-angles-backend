/**
 * Funding Service - handles funding transactions and related business logic
 */

import { DatabaseUtils } from '../utils/database';
import { supabase, supabaseAdmin } from '../config/supabase';
import { paymentService, PaymentRequest } from './paymentService';
import { 
  Funding, 
  FundingDatabase, 
  FundingModel, 
  CreateFundingRequest,
  FundingListQuery,
  FundingListResponse,
  FunderContributionSummary,
  ProjectFundingSummary,
  FundingWithProject,
  FundingWithFunder
} from '../models/Funding';
import { Project, ProjectDatabase, ProjectModel } from '../models/Project';
import { NotificationModel, CreateNotificationRequest } from '../models/Notification';
import { NotificationService } from './notificationService';

export interface FundingMilestone {
  percentage: number;
  reached: boolean;
  amount: number;
}

export interface FundingResult {
  success: boolean;
  funding?: Funding;
  error?: string;
  milestones?: FundingMilestone[];
}

/**
 * Funding Service class
 */
export class FundingService {
  /**
   * Initiate a funding transaction
   */
  static async createFunding(
    funderId: string,
    request: CreateFundingRequest
  ): Promise<FundingResult> {
    try {
      // Validate request
      const validationErrors = FundingModel.validateCreateRequest(request);
      if (validationErrors.length > 0) {
        return {
          success: false,
          error: validationErrors.join(', '),
        };
      }

      // Get project details
      const projectResult = await DatabaseUtils.findById<ProjectDatabase>('projects', request.projectId);
      if (projectResult.error || !projectResult.data) {
        return {
          success: false,
          error: 'Project not found',
        };
      }

      const project = ProjectModel.fromDatabase(projectResult.data);

      // Check if project can receive funding
      if (!ProjectModel.canReceiveFunding(project)) {
        return {
          success: false,
          error: 'Project is not accepting funding (expired or not active)',
        };
      }

      // Verify funder exists in user_profiles table
      console.log('=== FUNDER VERIFICATION DEBUG ===');
      const funderResult = await DatabaseUtils.findById<any>('user_profiles', funderId);
      console.log('Funder verification result:', funderResult);
      if (funderResult.error || !funderResult.data) {
        console.log('Funder not found in user_profiles table:', funderId);
        return {
          success: false,
          error: 'User profile not found',
        };
      }

      // Create pending funding record with explicit UUID generation
      console.log('=== FUNDING RECORD CREATION DEBUG ===');
      const fundingData = {
        project_id: request.projectId,
        funder_id: funderId,
        amount: request.amount,
        payment_status: 'pending' as const,
      };
      console.log('Funding data to create:', fundingData);
      console.log('Project ID type:', typeof request.projectId, 'Value:', request.projectId);
      console.log('Funder ID type:', typeof funderId, 'Value:', funderId);

      const createResult = await DatabaseUtils.create<FundingDatabase>('funding', fundingData);
      console.log('Create funding result:', createResult);
      
      if (createResult.error || !createResult.data) {
        console.log('Failed to create funding record:', createResult.error);
        return {
          success: false,
          error: 'Failed to create funding record',
        };
      }
      console.log('Funding record created successfully');

      const funding = FundingModel.fromDatabase(createResult.data);

      // Process payment
      const paymentRequest: PaymentRequest = {
        amount: request.amount,
        paymentMethod: request.paymentMethod,
      };

      const paymentResult = await paymentService.processPayment(paymentRequest);

      // Update funding record with payment result
      let updatedFunding: Funding;
      if (paymentResult.success) {
        const updateResult = await DatabaseUtils.updateById<FundingDatabase>(
          'funding',
          funding.id,
          {
            payment_status: 'completed',
            transaction_id: paymentResult.transactionId,
          }
        );

        if (updateResult.error || !updateResult.data) {
          return {
            success: false,
            error: 'Payment succeeded but failed to update funding record',
          };
        }

        updatedFunding = FundingModel.fromDatabase(updateResult.data);

        // Update project funding totals
        console.log('=== UPDATING PROJECT FUNDING ===');
        const updateProjectResult = await this.updateProjectFunding(project.id, request.amount);
        if (!updateProjectResult.success) {
          console.error('Failed to update project funding totals');
          // Continue anyway - funding was successful, project update is secondary
        } else {
          console.log('Project funding totals updated successfully');
          
          // Add small delay to ensure database consistency
          await new Promise(resolve => setTimeout(resolve, 100));
          
          // Verify the update was successful by fetching the updated project
          console.log('=== VERIFYING PROJECT UPDATE ===');
          const verifyResult = await DatabaseUtils.findById<ProjectDatabase>('projects', project.id);
          if (verifyResult.data) {
            console.log('Updated project funding:', verifyResult.data.current_funding);
            console.log('Updated project backer count:', verifyResult.data.backer_count);
          }
        }

        console.log('=== FUNDING COMPLETED SUCCESSFULLY ===');

        // Check for milestones and create notifications (non-blocking)
        let milestones: FundingMilestone[] = [];
        try {
          console.log('=== MILESTONE CHECK DEBUG ===');
          milestones = await this.checkFundingMilestones(project, request.amount);
          console.log('Milestones result:', milestones);
          
          console.log('=== NOTIFICATION CREATION DEBUG ===');
          await this.createFundingNotifications(project, updatedFunding, milestones);
          console.log('Notifications created successfully');
        } catch (error) {
          console.error('Non-critical error in milestones/notifications:', error);
          // Don't fail the entire transaction for milestone/notification errors
        }

        console.log('=== FUNDING SUCCESS ===');
        return {
          success: true,
          funding: updatedFunding,
          milestones,
        };
      } else {
        const updateResult = await DatabaseUtils.updateById<FundingDatabase>(
          'funding',
          funding.id,
          {
            payment_status: 'failed',
          }
        );

        if (updateResult.error || !updateResult.data) {
          return {
            success: false,
            error: 'Payment failed and failed to update funding record',
          };
        }

        updatedFunding = FundingModel.fromDatabase(updateResult.data);

        return {
          success: false,
          funding: updatedFunding,
          error: paymentResult.error || 'Payment processing failed',
        };
      }
    } catch (error) {
      console.error('Error creating funding:', error);
      return {
        success: false,
        error: 'Internal server error',
      };
    }
  }

  /**
   * Get funding history for a user
   */
  static async getFunderContributions(
    funderId: string,
    query: FundingListQuery = {}
  ): Promise<FunderContributionSummary | null> {
    try {
      const { page = 1, limit = 20, sortBy = 'created_at', sortOrder = 'desc' } = query;

      // Get funding records with project details
      const fundingResult = await DatabaseUtils.findMany<FundingDatabase & {
        projects: ProjectDatabase;
      }>('funding', {
        select: `
          *,
          projects:project_id (
            id,
            title,
            image_urls,
            status,
            goal_amount,
            current_funding
          )
        `,
        where: { 
          funder_id: funderId,
          payment_status: 'completed'
        },
        orderBy: { field: sortBy, direction: sortOrder },
        pagination: { page, limit },
      });

      if (fundingResult.error || !fundingResult.data) {
        return null;
      }

      // Transform data
      const contributions: FundingWithProject[] = fundingResult.data.map(item => ({
        ...FundingModel.fromDatabase(item),
        project: {
          id: item.projects.id,
          title: item.projects.title,
          imageUrls: item.projects.image_urls || [],
          status: item.projects.status,
          goalAmount: Number(item.projects.goal_amount),
          currentFunding: Number(item.projects.current_funding),
        },
      }));

      // Calculate totals
      const totalContributed = contributions.reduce((sum, c) => sum + c.amount, 0);
      const totalProjects = new Set(contributions.map(c => c.projectId)).size;

      return {
        totalContributed,
        totalProjects,
        contributions,
      };
    } catch (error) {
      console.error('Error getting funder contributions:', error);
      return null;
    }
  }

  /**
   * Get funding summary for a project
   */
  static async getProjectFunding(projectId: string): Promise<ProjectFundingSummary | null> {
    try {
      // Get funding records with funder details
      const fundingResult = await DatabaseUtils.findMany<FundingDatabase & {
        user_profiles: { id: string; full_name?: string; avatar_url?: string };
      }>('funding', {
        select: `
          *,
          user_profiles:funder_id (
            id,
            full_name,
            avatar_url
          )
        `,
        where: { 
          project_id: projectId,
          payment_status: 'completed'
        },
        orderBy: { field: 'created_at', direction: 'desc' },
      });

      if (fundingResult.error || !fundingResult.data) {
        return null;
      }

      // Transform data
      const contributions: FundingWithFunder[] = fundingResult.data.map(item => ({
        ...FundingModel.fromDatabase(item),
        funder: {
          id: item.user_profiles.id,
          fullName: item.user_profiles.full_name,
          avatarUrl: item.user_profiles.avatar_url,
        },
      }));

      // Calculate totals
      const totalRaised = contributions.reduce((sum, c) => sum + c.amount, 0);
      const totalBackers = new Set(contributions.map(c => c.funderId)).size;

      // Calculate funding history for charts
      const fundingHistory = FundingModel.calculateCumulativeFunding(
        contributions.map(c => ({
          id: c.id,
          projectId: c.projectId,
          funderId: c.funderId,
          amount: c.amount,
          paymentStatus: c.paymentStatus,
          transactionId: c.transactionId,
          createdAt: c.createdAt,
        }))
      );

      return {
        totalRaised,
        totalBackers,
        contributions,
        fundingHistory,
      };
    } catch (error) {
      console.error('Error getting project funding:', error);
      return null;
    }
  }

  /**
   * Get funding list with filters
   */
  static async getFundingList(query: FundingListQuery): Promise<FundingListResponse | null> {
    try {
      const { 
        page = 1, 
        limit = 20, 
        projectId, 
        funderId, 
        status, 
        minAmount, 
        maxAmount,
        sortBy = 'created_at', 
        sortOrder = 'desc' 
      } = query;

      // Build where conditions
      const where: Record<string, any> = {};
      if (projectId) where.project_id = projectId;
      if (funderId) where.funder_id = funderId;
      if (status) where.payment_status = status;

      let fundingQuery = DatabaseUtils.query('funding')
        .select('*')
        .orderBy(sortBy, sortOrder)
        .limit(limit)
        .offset((page - 1) * limit);

      // Apply where conditions
      Object.entries(where).forEach(([key, value]) => {
        fundingQuery = fundingQuery.where(`${key} eq ${value}`);
      });

      // Apply amount filters (would need custom SQL for range queries)
      const result = await fundingQuery.execute<FundingDatabase>();

      if (result.error || !result.data) {
        return null;
      }

      // Filter by amount range if specified
      let filteredData = result.data;
      if (minAmount !== undefined || maxAmount !== undefined) {
        filteredData = result.data.filter(item => {
          const amount = Number(item.amount);
          if (minAmount !== undefined && amount < minAmount) return false;
          if (maxAmount !== undefined && amount > maxAmount) return false;
          return true;
        });
      }

      // Transform data
      const funding = filteredData.map(FundingModel.fromDatabase);

      // Calculate pagination (simplified)
      const total = filteredData.length;
      const totalPages = Math.ceil(total / limit);

      return {
        funding,
        pagination: {
          page,
          limit,
          total,
          totalPages,
          hasNext: page < totalPages,
          hasPrev: page > 1,
        },
      };
    } catch (error) {
      console.error('Error getting funding list:', error);
      return null;
    }
  }

  /**
   * Update project funding totals
   */
  private static async updateProjectFunding(projectId: string, amount: number): Promise<{ success: boolean }> {
    try {
      console.log('=== UPDATE PROJECT FUNDING DEBUG ===');
      console.log('Project ID:', projectId);
      console.log('Amount to add:', amount);

      // Get current project data
      const projectResult = await DatabaseUtils.findById<ProjectDatabase>('projects', projectId);
      console.log('Project fetch result:', projectResult);
      
      if (projectResult.error || !projectResult.data) {
        console.log('Failed to fetch project data:', projectResult.error);
        return { success: false };
      }

      const currentFunding = Number(projectResult.data.current_funding);
      const backerCount = projectResult.data.backer_count || 0;

      console.log('Current funding:', currentFunding);
      console.log('Current backer count:', backerCount);
      console.log('New funding total:', currentFunding + amount);
      console.log('New backer count:', backerCount + 1);

      // Update project with new totals
      const updateData = {
        current_funding: currentFunding + amount,
        backer_count: backerCount + 1,
      };
      console.log('Update data:', updateData);

      // Use direct Supabase admin update to bypass RLS
      const { error: updateError } = await supabaseAdmin
        .from('projects')
        .update(updateData)
        .eq('id', projectId);

      console.log('Update error:', updateError);
      const success = !updateError;
      console.log('Update success:', success);

      if (success) {
        console.log('=== VERIFYING PROJECT UPDATE ===');
        // Verify the update by fetching the project again
        const verifyResult = await DatabaseUtils.findById<ProjectDatabase>('projects', projectId);
        if (verifyResult.data) {
          console.log('Updated project funding:', verifyResult.data.current_funding);
          console.log('Updated project backer count:', verifyResult.data.backer_count);
        } else {
          console.log('Failed to verify project update:', verifyResult.error);
        }
      }

      return { success };
    } catch (error) {
      console.error('Error updating project funding:', error);
      return { success: false };
    }
  }

  /**
   * Check funding milestones
   */
  private static async checkFundingMilestones(
    project: Project, 
    newAmount: number
  ): Promise<FundingMilestone[]> {
    const milestones = [25, 50, 75, 100]; // Percentage milestones
    const results: FundingMilestone[] = [];

    const previousFunding = project.currentFunding;
    const newFunding = previousFunding + newAmount;
    const goalAmount = project.goalAmount;

    for (const percentage of milestones) {
      const milestoneAmount = (goalAmount * percentage) / 100;
      const wasReached = previousFunding >= milestoneAmount;
      const isNowReached = newFunding >= milestoneAmount;

      results.push({
        percentage,
        reached: !wasReached && isNowReached, // Newly reached
        amount: milestoneAmount,
      });
    }

    return results;
  }

  /**
   * Create notifications for funding events
   */
  private static async createFundingNotifications(
    project: Project,
    funding: Funding,
    milestones: FundingMilestone[]
  ): Promise<void> {
    try {
      // Notification for project creator about new funding
      await NotificationService.createFundingReceivedNotification(
        project.creatorId,
        project.title,
        funding.amount,
        'A supporter' // Would get actual name from user profile
      );

      // Milestone notifications
      for (const milestone of milestones) {
        if (milestone.reached) {
          if (milestone.percentage === 100) {
            // Goal reached notification
            await NotificationService.createGoalReachedNotification(
              project.creatorId,
              project.title,
              project.goalAmount
            );
          } else {
            // Milestone reached notification
            await NotificationService.createFundingMilestoneNotification(
              project.creatorId,
              project.title,
              milestone.percentage
            );
          }
        }
      }
    } catch (error) {
      console.error('Error creating funding notifications:', error);
      // Don't throw error - notifications are not critical for funding success
    }
  }

  /**
   * Get funding statistics for a project
   */
  static async getProjectFundingStats(projectId: string) {
    try {
      const fundingResult = await DatabaseUtils.findMany<FundingDatabase>('funding', {
        where: { project_id: projectId, payment_status: 'completed' },
      });

      if (fundingResult.error || !fundingResult.data) {
        return null;
      }

      const funding = fundingResult.data.map(FundingModel.fromDatabase);
      return FundingModel.calculateStats(funding);
    } catch (error) {
      console.error('Error getting project funding stats:', error);
      return null;
    }
  }

  /**
   * Get funding statistics for a funder
   */
  static async getFunderStats(funderId: string) {
    try {
      const fundingResult = await DatabaseUtils.findMany<FundingDatabase>('funding', {
        where: { funder_id: funderId, payment_status: 'completed' },
      });

      if (fundingResult.error || !fundingResult.data) {
        return null;
      }

      const funding = fundingResult.data.map(FundingModel.fromDatabase);
      return FundingModel.calculateStats(funding);
    } catch (error) {
      console.error('Error getting funder stats:', error);
      return null;
    }
  }
}