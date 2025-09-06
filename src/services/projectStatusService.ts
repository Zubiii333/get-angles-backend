/**
 * Project Status Management Service
 * Handles automated project status updates, expiration, goal achievement, and cancellation
 */

import { supabase } from '../config/supabase';
import { DatabaseUtils } from '../utils/database';
import { ProjectService } from './projectService';
import { NotificationService } from './notificationService';
import { Project, ProjectDatabase, ProjectModel, ProjectStatus } from '../models/Project';

export interface StatusUpdateResult {
  success: boolean;
  updatedProjects: number;
  errors: string[];
}

export interface ProjectStatusUpdate {
  projectId: string;
  oldStatus: ProjectStatus;
  newStatus: ProjectStatus;
  reason: string;
}

export class ProjectStatusService {
  /**
   * Run automated status updates for all projects
   * This should be called periodically (e.g., via cron job)
   */
  static async runAutomatedStatusUpdates(): Promise<StatusUpdateResult> {
    const result: StatusUpdateResult = {
      success: true,
      updatedProjects: 0,
      errors: []
    };

    try {
      // Update expired projects
      const expiredResult = await this.updateExpiredProjects();
      result.updatedProjects += expiredResult.updatedProjects;
      result.errors.push(...expiredResult.errors);

      // Update projects that reached their goal
      const goalResult = await this.updateGoalReachedProjects();
      result.updatedProjects += goalResult.updatedProjects;
      result.errors.push(...goalResult.errors);

      if (result.errors.length > 0) {
        result.success = false;
      }

      console.log(`Status update completed: ${result.updatedProjects} projects updated, ${result.errors.length} errors`);
      return result;
    } catch (error) {
      console.error('Error in automated status updates:', error);
      result.success = false;
      result.errors.push('Unexpected error during status updates');
      return result;
    }
  }

  /**
   * Update projects that have passed their deadline to 'expired' status
   */
  static async updateExpiredProjects(): Promise<StatusUpdateResult> {
    const result: StatusUpdateResult = {
      success: true,
      updatedProjects: 0,
      errors: []
    };

    try {
      const now = new Date();
      const nowString = now.toISOString().split('T')[0]; // YYYY-MM-DD format

      // Find active projects that have passed their deadline
      const { data: expiredProjects, error } = await supabase
        .from('projects')
        .select('*, user_profiles!creator_id(id, full_name)')
        .eq('status', 'active')
        .lt('deadline', nowString);

      if (error) {
        console.error('Error fetching expired projects:', error);
        result.success = false;
        result.errors.push('Failed to fetch expired projects');
        return result;
      }

      if (!expiredProjects || expiredProjects.length === 0) {
        return result;
      }

      // Update each expired project
      for (const dbProject of expiredProjects) {
        try {
          const project = ProjectModel.fromDatabase(dbProject);
          
          // Update project status to expired
          const updateResult = await DatabaseUtils.updateById<ProjectDatabase>(
            'projects',
            project.id,
            { status: 'expired' }
          );

          if (updateResult.error) {
            console.error(`Error updating project ${project.id} to expired:`, updateResult.error);
            result.errors.push(`Failed to update project ${project.title} to expired status`);
            continue;
          }

          result.updatedProjects++;

          // Create notifications for creator and funders
          await this.createStatusChangeNotifications(project, 'expired', 'Project deadline has passed');

          console.log(`Project ${project.title} (${project.id}) marked as expired`);
        } catch (error) {
          console.error(`Error processing expired project ${dbProject.id}:`, error);
          result.errors.push(`Error processing expired project ${dbProject.title || 'Unknown'}`);
        }
      }

      if (result.errors.length > 0) {
        result.success = false;
      }

      return result;
    } catch (error) {
      console.error('Error in updateExpiredProjects:', error);
      result.success = false;
      result.errors.push('Unexpected error updating expired projects');
      return result;
    }
  }

  /**
   * Update projects that have reached their funding goal to 'funded' status
   */
  static async updateGoalReachedProjects(): Promise<StatusUpdateResult> {
    const result: StatusUpdateResult = {
      success: true,
      updatedProjects: 0,
      errors: []
    };

    try {
      // Find active projects that have reached their goal but are not yet marked as funded
      // Get all active projects and filter in JavaScript since Supabase doesn't support column-to-column comparison
      const { data: allActiveProjects, error: fetchError } = await supabase
        .from('projects')
        .select('*, user_profiles!creator_id(id, full_name)')
        .eq('status', 'active');

      let goalReachedProjects: any[] = [];
      let error = fetchError;

      if (!fetchError && allActiveProjects) {
        goalReachedProjects = allActiveProjects.filter(project => 
          project.current_funding >= project.goal_amount
        );
      }

      if (error) {
        console.error('Error fetching goal-reached projects:', error);
        result.success = false;
        result.errors.push('Failed to fetch goal-reached projects');
        return result;
      }

      if (!goalReachedProjects || goalReachedProjects.length === 0) {
        return result;
      }

      // Update each goal-reached project
      for (const dbProject of goalReachedProjects) {
        try {
          const project = ProjectModel.fromDatabase(dbProject);
          
          // Double-check that goal is actually reached (in case of race conditions)
          if (project.currentFunding < project.goalAmount) {
            continue;
          }

          // Update project status to funded
          const updateResult = await DatabaseUtils.updateById<ProjectDatabase>(
            'projects',
            project.id,
            { status: 'funded' }
          );

          if (updateResult.error) {
            console.error(`Error updating project ${project.id} to funded:`, updateResult.error);
            result.errors.push(`Failed to update project ${project.title} to funded status`);
            continue;
          }

          result.updatedProjects++;

          // Create notifications for creator and funders
          await this.createStatusChangeNotifications(project, 'funded', 'Project has reached its funding goal');

          console.log(`Project ${project.title} (${project.id}) marked as funded`);
        } catch (error) {
          console.error(`Error processing goal-reached project ${dbProject.id}:`, error);
          result.errors.push(`Error processing goal-reached project ${dbProject.title || 'Unknown'}`);
        }
      }

      if (result.errors.length > 0) {
        result.success = false;
      }

      return result;
    } catch (error) {
      console.error('Error in updateGoalReachedProjects:', error);
      result.success = false;
      result.errors.push('Unexpected error updating goal-reached projects');
      return result;
    }
  }

  /**
   * Cancel a project (can only be done by the creator)
   */
  static async cancelProject(
    projectId: string,
    creatorId: string,
    reason?: string
  ): Promise<{ success: boolean; error: string | null; project?: Project }> {
    try {
      // Get the project and verify ownership
      const { project, error: fetchError } = await ProjectService.getProjectById(projectId);
      
      if (fetchError || !project) {
        return {
          success: false,
          error: fetchError || 'Project not found'
        };
      }

      if (project.creatorId !== creatorId) {
        return {
          success: false,
          error: 'You can only cancel your own projects'
        };
      }

      // Check if project can be cancelled
      if (project.status !== 'active') {
        return {
          success: false,
          error: `Cannot cancel a project with status: ${project.status}`
        };
      }

      // Projects with funding cannot be cancelled (business rule)
      if (project.currentFunding > 0) {
        return {
          success: false,
          error: 'Cannot cancel a project that has received funding'
        };
      }

      // Update project status to cancelled
      const updateResult = await DatabaseUtils.updateById<ProjectDatabase>(
        'projects',
        projectId,
        { status: 'cancelled' }
      );

      if (updateResult.error || !updateResult.data) {
        console.error('Error cancelling project:', updateResult.error);
        return {
          success: false,
          error: 'Failed to cancel project'
        };
      }

      const updatedProject = ProjectModel.fromDatabase(updateResult.data);

      // Create notifications
      const notificationReason = reason || 'Project was cancelled by creator';
      await this.createStatusChangeNotifications(updatedProject, 'cancelled', notificationReason);

      console.log(`Project ${project.title} (${projectId}) cancelled by creator`);

      return {
        success: true,
        error: null,
        project: updatedProject
      };
    } catch (error) {
      console.error('Error cancelling project:', error);
      return {
        success: false,
        error: 'An unexpected error occurred while cancelling the project'
      };
    }
  }

  /**
   * Check project status and update if needed (single project)
   */
  static async checkAndUpdateProjectStatus(projectId: string): Promise<{
    success: boolean;
    updated: boolean;
    project?: Project;
    statusChange?: ProjectStatusUpdate;
    error?: string;
  }> {
    try {
      const { project, error } = await ProjectService.getProjectById(projectId);
      
      if (error || !project) {
        return {
          success: false,
          updated: false,
          error: error || 'Project not found'
        };
      }

      const oldStatus = project.status;
      let newStatus = oldStatus;
      let reason = '';

      // Check if project should be expired
      if (project.status === 'active' && ProjectModel.isExpired(project)) {
        newStatus = 'expired';
        reason = 'Project deadline has passed';
      }
      // Check if project should be marked as funded
      else if (project.status === 'active' && ProjectModel.hasReachedGoal(project)) {
        newStatus = 'funded';
        reason = 'Project has reached its funding goal';
      }

      // If no status change needed
      if (newStatus === oldStatus) {
        return {
          success: true,
          updated: false,
          project
        };
      }

      // Update the project status
      const updateResult = await DatabaseUtils.updateById<ProjectDatabase>(
        'projects',
        projectId,
        { status: newStatus }
      );

      if (updateResult.error || !updateResult.data) {
        return {
          success: false,
          updated: false,
          error: 'Failed to update project status'
        };
      }

      const updatedProject = ProjectModel.fromDatabase(updateResult.data);

      // Create notifications
      await this.createStatusChangeNotifications(updatedProject, newStatus, reason);

      const statusChange: ProjectStatusUpdate = {
        projectId,
        oldStatus,
        newStatus,
        reason
      };

      console.log(`Project ${project.title} status updated from ${oldStatus} to ${newStatus}: ${reason}`);

      return {
        success: true,
        updated: true,
        project: updatedProject,
        statusChange
      };
    } catch (error) {
      console.error('Error checking project status:', error);
      return {
        success: false,
        updated: false,
        error: 'An unexpected error occurred while checking project status'
      };
    }
  }

  /**
   * Create notifications for status changes
   */
  private static async createStatusChangeNotifications(
    project: Project,
    newStatus: ProjectStatus,
    reason: string
  ): Promise<void> {
    try {
      // Create notification for the creator
      if (newStatus === 'expired') {
        await NotificationService.createProjectExpiredNotification(
          project.creatorId,
          project.title
        );
      } else if (newStatus === 'funded') {
        await NotificationService.createGoalReachedNotification(
          project.creatorId,
          project.title,
          project.goalAmount
        );
      } else if (newStatus === 'cancelled') {
        // Create a generic notification for cancellation
        await NotificationService.createNotification({
          userId: project.creatorId,
          type: 'project_update',
          title: 'Project Cancelled',
          message: `Your project "${project.title}" has been cancelled.`,
          metadata: {
            projectId: project.id,
            projectTitle: project.title,
            reason
          }
        });
      }

      // For funded and expired projects, also notify funders
      if (newStatus === 'funded' || newStatus === 'expired') {
        await this.notifyProjectFunders(project, newStatus, reason);
      }
    } catch (error) {
      console.error('Error creating status change notifications:', error);
    }
  }

  /**
   * Notify all funders of a project about status changes
   */
  private static async notifyProjectFunders(
    project: Project,
    newStatus: ProjectStatus,
    _reason: string
  ): Promise<void> {
    try {
      // Get all funders for this project
      const { data: funders, error } = await supabase
        .from('funding')
        .select('funder_id, user_profiles!funder_id(id, full_name)')
        .eq('project_id', project.id)
        .eq('payment_status', 'completed');

      if (error || !funders) {
        console.error('Error fetching project funders:', error);
        return;
      }

      // Create notifications for each unique funder
      const uniqueFunders = new Map();
      funders.forEach(funding => {
        if (!uniqueFunders.has(funding.funder_id)) {
          uniqueFunders.set(funding.funder_id, funding);
        }
      });

      for (const [funderId, _funding] of uniqueFunders) {
        try {
          if (newStatus === 'funded') {
            await NotificationService.createProjectFundedNotification(
              funderId,
              project.title
            );
          } else if (newStatus === 'expired') {
            await NotificationService.createProjectExpiredNotification(
              funderId,
              project.title
            );
          }
        } catch (error) {
          console.error(`Error creating notification for funder ${funderId}:`, error);
        }
      }
    } catch (error) {
      console.error('Error notifying project funders:', error);
    }
  }

  /**
   * Get projects that need status updates
   */
  static async getProjectsNeedingStatusUpdate(): Promise<{
    expiredProjects: Project[];
    goalReachedProjects: Project[];
    error?: string;
  }> {
    try {
      const now = new Date();
      const nowString = now.toISOString().split('T')[0];

      // Get expired projects
      const { data: expiredData, error: expiredError } = await supabase
        .from('projects')
        .select('*')
        .eq('status', 'active')
        .lt('deadline', nowString);

      // Get goal-reached projects
      const { data: allActiveData, error: goalError } = await supabase
        .from('projects')
        .select('*')
        .eq('status', 'active');

      let goalReachedData: any[] = [];
      if (!goalError && allActiveData) {
        goalReachedData = allActiveData.filter(project => 
          project.current_funding >= project.goal_amount
        );
      }

      if (expiredError || goalError) {
        return {
          expiredProjects: [],
          goalReachedProjects: [],
          error: 'Failed to fetch projects needing status updates'
        };
      }

      const expiredProjects = (expiredData || []).map(ProjectModel.fromDatabase);
      const goalReachedProjects = (goalReachedData || []).map(ProjectModel.fromDatabase);

      return {
        expiredProjects,
        goalReachedProjects
      };
    } catch (error) {
      console.error('Error getting projects needing status update:', error);
      return {
        expiredProjects: [],
        goalReachedProjects: [],
        error: 'An unexpected error occurred'
      };
    }
  }

  /**
   * Get project status statistics
   */
  static async getProjectStatusStats(): Promise<{
    total: number;
    active: number;
    funded: number;
    expired: number;
    cancelled: number;
    error?: string;
  }> {
    try {
      const { data, error } = await supabase
        .from('projects')
        .select('status');

      if (error) {
        return {
          total: 0,
          active: 0,
          funded: 0,
          expired: 0,
          cancelled: 0,
          error: 'Failed to fetch project statistics'
        };
      }

      const stats = {
        total: data?.length || 0,
        active: 0,
        funded: 0,
        expired: 0,
        cancelled: 0
      };

      data?.forEach(project => {
        switch (project.status) {
          case 'active':
            stats.active++;
            break;
          case 'funded':
            stats.funded++;
            break;
          case 'expired':
            stats.expired++;
            break;
          case 'cancelled':
            stats.cancelled++;
            break;
        }
      });

      return stats;
    } catch (error) {
      console.error('Error getting project status stats:', error);
      return {
        total: 0,
        active: 0,
        funded: 0,
        expired: 0,
        cancelled: 0,
        error: 'An unexpected error occurred'
      };
    }
  }
}