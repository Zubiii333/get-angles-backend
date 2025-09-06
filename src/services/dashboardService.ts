/**
 * Dashboard Service - handles dashboard data aggregation and business logic
 */

import { DatabaseUtils } from '../utils/database';
import { ProjectService } from './projectService';
import { FundingService } from './fundingService';
import { NotificationService } from './notificationService';
import { 
  Project, 
  ProjectDatabase, 
  ProjectModel 
} from '../models/Project';
import { 
  FundingDatabase, 
  FundingModel,
  ProjectFundingSummary 
} from '../models/Funding';

export interface CreatorDashboardData {
  overview: {
    totalProjects: number;
    activeProjects: number;
    fundedProjects: number;
    expiredProjects: number;
    totalFundsRaised: number;
    totalBackers: number;
  };
  projects: ProjectWithMetrics[];
  recentFunding: RecentFundingActivity[];
  notifications: {
    unreadCount: number;
    recent: any[];
  };
}

export interface ProjectWithMetrics extends Project {
  metrics: {
    fundsRaised: number;
    backers: number;
    daysRemaining: number;
    fundingProgress: number;
    goalReached: boolean;
    isExpired: boolean;
    recentFundingTrend: 'up' | 'down' | 'stable';
  };
}

export interface RecentFundingActivity {
  id: string;
  projectId: string;
  projectTitle: string;
  amount: number;
  funderName: string;
  createdAt: Date;
}

export interface ProjectFundingHistoryData extends ProjectFundingSummary {
  project: {
    id: string;
    title: string;
    goalAmount: number;
    currentFunding: number;
    status: string;
    deadline: Date;
  };
  milestones: {
    percentage: number;
    amount: number;
    reached: boolean;
    reachedAt: Date | undefined;
  }[];
}

export interface FunderDashboardData {
  overview: {
    totalContributions: number;
    totalProjectsSupported: number;
    activeProjectsSupported: number;
    successfulProjectsSupported: number;
    averageContribution: number;
  };
  fundedProjects: FundedProjectWithProgress[];
  contributionHistory: ContributionHistoryItem[];
  notifications: {
    unreadCount: number;
    recent: any[];
  };
}

export interface FundedProjectWithProgress extends Project {
  contribution: {
    amount: number;
    contributionDate: Date;
    transactionId: string;
  };
  equityReceived: number; // Calculated equity percentage received
  progress: {
    fundingProgress: number;
    goalReached: boolean;
    daysRemaining: number;
    isExpired: boolean;
    finalOutcome?: 'successful' | 'expired' | 'cancelled';
  };
  milestones: {
    percentage: number;
    amount: number;
    reached: boolean;
    reachedAt: Date | undefined;
  }[];
}

export interface ContributionHistoryItem {
  id: string;
  projectId: string;
  projectTitle: string;
  amount: number;
  contributionDate: Date;
  projectStatus: string;
  projectGoalAmount: number;
  projectCurrentFunding: number;
  transactionId: string;
}

/**
 * Dashboard Service class
 */
export class DashboardService {
  /**
   * Get comprehensive creator dashboard data
   */
  static async getCreatorDashboard(creatorId: string): Promise<CreatorDashboardData | null> {
    try {
      // Get creator's projects
      const projectsResult = await ProjectService.getProjectsByCreator(creatorId, {
        limit: 100 // Get all projects for dashboard
      });

      if (!projectsResult.result) {
        return null;
      }

      const projects = projectsResult.result.projects;

      // Calculate overview metrics
      const overview = this.calculateOverviewMetrics(projects);

      // Get detailed project metrics
      const projectsWithMetrics = await this.getProjectsWithMetrics(projects);

      // Get recent funding activity
      const recentFunding = await this.getRecentFundingActivity(creatorId);

      // Get notification summary
      const notifications = await this.getNotificationSummary(creatorId);

      return {
        overview,
        projects: projectsWithMetrics,
        recentFunding,
        notifications
      };
    } catch (error) {
      console.error('Error getting creator dashboard:', error);
      return null;
    }
  }

  /**
   * Get funding history for a specific project
   */
  static async getProjectFundingHistory(
    projectId: string, 
    creatorId: string
  ): Promise<ProjectFundingHistoryData | null> {
    try {
      // Verify project ownership
      const projectResult = await ProjectService.getProjectById(projectId);
      if (!projectResult.project || projectResult.project.creatorId !== creatorId) {
        return null;
      }

      const project = projectResult.project;

      // Get funding summary
      const fundingSummary = await FundingService.getProjectFunding(projectId);
      if (!fundingSummary) {
        return null;
      }

      // Calculate milestones
      const milestones = this.calculateProjectMilestones(project, fundingSummary.fundingHistory);

      return {
        ...fundingSummary,
        project: {
          id: project.id,
          title: project.title,
          goalAmount: project.goalAmount,
          currentFunding: project.currentFunding,
          status: project.status,
          deadline: project.deadline
        },
        milestones
      };
    } catch (error) {
      console.error('Error getting project funding history:', error);
      return null;
    }
  }

  /**
   * Calculate overview metrics for creator dashboard
   */
  private static calculateOverviewMetrics(projects: Project[]) {
    const totalProjects = projects.length;
    const activeProjects = projects.filter(p => p.status === 'active').length;
    const fundedProjects = projects.filter(p => p.status === 'funded').length;
    const expiredProjects = projects.filter(p => p.status === 'expired').length;
    const totalFundsRaised = projects.reduce((sum, p) => sum + p.currentFunding, 0);
    const totalBackers = projects.reduce((sum, p) => sum + p.backerCount, 0);

    return {
      totalProjects,
      activeProjects,
      fundedProjects,
      expiredProjects,
      totalFundsRaised,
      totalBackers
    };
  }

  /**
   * Get projects with detailed metrics
   */
  private static async getProjectsWithMetrics(projects: Project[]): Promise<ProjectWithMetrics[]> {
    const projectsWithMetrics: ProjectWithMetrics[] = [];

    for (const project of projects) {
      const metrics = await this.calculateProjectMetrics(project);
      projectsWithMetrics.push({
        ...project,
        metrics
      });
    }

    return projectsWithMetrics;
  }

  /**
   * Calculate detailed metrics for a single project
   */
  private static async calculateProjectMetrics(project: Project) {
    const fundsRaised = project.currentFunding;
    const backers = project.backerCount;
    const daysRemaining = ProjectModel.getDaysRemaining(project);
    const fundingProgress = ProjectModel.getFundingProgress(project);
    const goalReached = ProjectModel.hasReachedGoal(project);
    const isExpired = ProjectModel.isExpired(project);

    // Calculate recent funding trend (last 7 days vs previous 7 days)
    const recentFundingTrend = await this.calculateFundingTrend(project.id);

    return {
      fundsRaised,
      backers,
      daysRemaining,
      fundingProgress,
      goalReached,
      isExpired,
      recentFundingTrend
    };
  }

  /**
   * Calculate funding trend for a project
   */
  private static async calculateFundingTrend(projectId: string): Promise<'up' | 'down' | 'stable'> {
    try {
      const now = new Date();
      const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      const fourteenDaysAgo = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);

      // Get funding from last 7 days
      const recentFundingResult = await DatabaseUtils.findMany<FundingDatabase>('funding', {
        where: { 
          project_id: projectId, 
          payment_status: 'completed'
        },
        // Would need custom date filtering in real implementation
      });

      if (!recentFundingResult.data) {
        return 'stable';
      }

      const allFunding = recentFundingResult.data.map(FundingModel.fromDatabase);
      
      // Filter by date ranges
      const recentFunding = allFunding.filter(f => f.createdAt >= sevenDaysAgo);
      const previousFunding = allFunding.filter(f => 
        f.createdAt >= fourteenDaysAgo && f.createdAt < sevenDaysAgo
      );

      const recentAmount = recentFunding.reduce((sum, f) => sum + f.amount, 0);
      const previousAmount = previousFunding.reduce((sum, f) => sum + f.amount, 0);

      if (recentAmount > previousAmount * 1.1) return 'up';
      if (recentAmount < previousAmount * 0.9) return 'down';
      return 'stable';
    } catch (error) {
      console.error('Error calculating funding trend:', error);
      return 'stable';
    }
  }

  /**
   * Get recent funding activity for creator's projects
   */
  private static async getRecentFundingActivity(creatorId: string): Promise<RecentFundingActivity[]> {
    try {
      // Get creator's project IDs
      const projectsResult = await DatabaseUtils.findMany<ProjectDatabase>('projects', {
        select: 'id, title',
        where: { creator_id: creatorId },
      });

      if (!projectsResult.data) {
        return [];
      }

      const projectIds = projectsResult.data.map(p => p.id);
      const projectTitles = new Map(projectsResult.data.map(p => [p.id, p.title]));

      // Get recent funding for these projects
      const fundingResult = await DatabaseUtils.findMany<FundingDatabase & {
        user_profiles: { full_name?: string };
      }>('funding', {
        select: `
          *,
          user_profiles:funder_id (
            full_name
          )
        `,
        where: { payment_status: 'completed' },
        orderBy: { field: 'created_at', direction: 'desc' },
        pagination: { page: 1, limit: 10 }
      });

      if (!fundingResult.data) {
        return [];
      }

      // Filter for creator's projects and transform
      const recentActivity: RecentFundingActivity[] = fundingResult.data
        .filter(f => projectIds.includes(f.project_id))
        .map(f => ({
          id: f.id,
          projectId: f.project_id,
          projectTitle: projectTitles.get(f.project_id) || 'Unknown Project',
          amount: Number(f.amount),
          funderName: f.user_profiles?.full_name || 'Anonymous',
          createdAt: new Date(f.created_at)
        }));

      return recentActivity;
    } catch (error) {
      console.error('Error getting recent funding activity:', error);
      return [];
    }
  }

  /**
   * Get notification summary for creator
   */
  private static async getNotificationSummary(creatorId: string) {
    try {
      const notifications = await NotificationService.getUserNotifications(creatorId, {
        page: 1,
        limit: 5,
        sortBy: 'created_at',
        sortOrder: 'desc'
      });

      if (!notifications) {
        return {
          unreadCount: 0,
          recent: []
        };
      }

      return {
        unreadCount: notifications.unreadCount,
        recent: notifications.notifications
      };
    } catch (error) {
      console.error('Error getting notification summary:', error);
      return {
        unreadCount: 0,
        recent: []
      };
    }
  }

  /**
   * Calculate project milestones based on funding history
   */
  private static calculateProjectMilestones(
    project: Project, 
    fundingHistory: { date: string; amount: number; cumulativeAmount: number }[]
  ) {
    const milestones = [25, 50, 75, 100];
    const goalAmount = project.goalAmount;

    return milestones.map(percentage => {
      const milestoneAmount = (goalAmount * percentage) / 100;
      const reached = project.currentFunding >= milestoneAmount;
      
      // Find when milestone was reached
      let reachedAt: Date | undefined;
      if (reached) {
        const milestoneEntry = fundingHistory.find(entry => 
          entry.cumulativeAmount >= milestoneAmount
        );
        if (milestoneEntry) {
          reachedAt = new Date(milestoneEntry.date);
        }
      }

      return {
        percentage,
        amount: milestoneAmount,
        reached,
        reachedAt
      };
    });
  }

  /**
   * Update project status based on current conditions
   */
  static async updateProjectStatus(projectId: string): Promise<boolean> {
    try {
      const projectResult = await ProjectService.getProjectById(projectId);
      if (!projectResult.project) {
        return false;
      }

      const project = projectResult.project;
      let newStatus = project.status;

      // Check if project should be marked as expired
      if (project.status === 'active' && ProjectModel.isExpired(project)) {
        newStatus = 'expired';
      }

      // Check if project should be marked as funded
      if (project.status === 'active' && ProjectModel.hasReachedGoal(project)) {
        newStatus = 'funded';
      }

      // Update status if changed
      if (newStatus !== project.status) {
        const updateResult = await ProjectService.updateProject(
          projectId,
          project.creatorId,
          { status: newStatus }
        );

        if (updateResult.project) {
          // Create status change notification
          if (newStatus === 'funded') {
            await NotificationService.createGoalReachedNotification(
              project.creatorId,
              project.title,
              project.goalAmount
            );
          } else if (newStatus === 'expired') {
            await NotificationService.createProjectExpiredNotification(
              project.creatorId,
              project.title
            );
          }
        }

        return !!updateResult.project;
      }

      return true;
    } catch (error) {
      console.error('Error updating project status:', error);
      return false;
    }
  }

  /**
   * Batch update project statuses for all projects
   */
  static async batchUpdateProjectStatuses(): Promise<number> {
    try {
      // Get all active projects
      const projectsResult = await DatabaseUtils.findMany<ProjectDatabase>('projects', {
        where: { status: 'active' },
      });

      if (!projectsResult.data) {
        return 0;
      }

      let updatedCount = 0;
      for (const dbProject of projectsResult.data) {
        const success = await this.updateProjectStatus(dbProject.id);
        if (success) {
          updatedCount++;
        }
      }

      return updatedCount;
    } catch (error) {
      console.error('Error batch updating project statuses:', error);
      return 0;
    }
  }

  /**
   * Calculate equity received for an investment
   */
  private static calculateEquityReceived(
    investmentAmount: number,
    projectGoalAmount: number,
    projectEquityOffered: number
  ): number {
    console.log('=== EQUITY CALCULATION DEBUG ===');
    console.log('Investment Amount:', investmentAmount, 'Type:', typeof investmentAmount);
    console.log('Project Goal Amount:', projectGoalAmount, 'Type:', typeof projectGoalAmount);
    console.log('Project Equity Offered:', projectEquityOffered, 'Type:', typeof projectEquityOffered);
    
    if (!investmentAmount || !projectGoalAmount || !projectEquityOffered) {
      console.log('Missing values - returning 0');
      return 0;
    }
    if (investmentAmount <= 0 || projectGoalAmount <= 0 || projectEquityOffered <= 0) {
      console.log('Invalid values (<=0) - returning 0');
      return 0;
    }
    
    const equityPerDollar = projectEquityOffered / projectGoalAmount;
    const calculatedEquity = Math.round((investmentAmount * equityPerDollar) * 100) / 100;
    
    console.log('Equity per dollar:', equityPerDollar);
    console.log('Calculated equity:', calculatedEquity);
    console.log('=== END EQUITY CALCULATION ===');
    
    return calculatedEquity; // Round to 2 decimal places
  }

  /**
   * Get comprehensive funder dashboard data
   */
  static async getFunderDashboard(funderId: string): Promise<FunderDashboardData | null> {
    try {
      // Get funder's contributions
      const contributionsResult = await DatabaseUtils.findMany<FundingDatabase>('funding', {
        where: { 
          funder_id: funderId,
          payment_status: 'completed'
        },
        orderBy: { field: 'created_at', direction: 'desc' }
      });

      if (!contributionsResult.data) {
        return null;
      }

      const contributions = contributionsResult.data.map(FundingModel.fromDatabase);

      // Get unique project IDs that the funder has supported
      const projectIds = [...new Set(contributions.map(c => c.projectId))];

      // Get project details for funded projects
      const fundedProjects = await this.getFundedProjectsWithProgress(funderId, projectIds);

      // Calculate overview metrics
      const overview = this.calculateFunderOverviewMetrics(contributions, fundedProjects);

      // Get contribution history
      const contributionHistory = await this.getFunderContributionHistory(funderId);

      // Get notification summary
      const notifications = await this.getNotificationSummary(funderId);

      return {
        overview,
        fundedProjects,
        contributionHistory,
        notifications
      };
    } catch (error) {
      console.error('Error getting funder dashboard:', error);
      return null;
    }
  }

  /**
   * Get funded projects with progress information
   */
  private static async getFundedProjectsWithProgress(
    funderId: string, 
    projectIds: string[]
  ): Promise<FundedProjectWithProgress[]> {
    if (projectIds.length === 0) {
      return [];
    }

    try {
      const fundedProjects: FundedProjectWithProgress[] = [];

      for (const projectId of projectIds) {
        // Get project details
        const projectResult = await ProjectService.getProjectById(projectId);
        if (!projectResult.project) {
          continue;
        }

        const project = projectResult.project;
        console.log('=== PROJECT DATA FOR EQUITY ===');
        console.log('Project:', {
          id: project.id,
          title: project.title,
          goalAmount: project.goalAmount,
          equityOffered: project.equityOffered,
          currentFunding: project.currentFunding
        });

        // Get ALL funder's contributions to this project for total amount calculation
        const allContributionsResult = await DatabaseUtils.findMany<FundingDatabase>('funding', {
          where: { 
            project_id: projectId,
            funder_id: funderId,
            payment_status: 'completed'
          },
          orderBy: { field: 'created_at', direction: 'desc' }
        });

        if (!allContributionsResult.data || allContributionsResult.data.length === 0) {
          continue;
        }

        // Get the latest contribution for date info
        const latestContribution = FundingModel.fromDatabase(allContributionsResult.data[0]!);
        
        // Calculate total contribution amount to this project
        const totalContributionAmount = allContributionsResult.data.reduce((sum, c) => sum + Number(c.amount), 0);
        console.log('Total Contribution Amount:', totalContributionAmount);

        // Calculate progress metrics
        const finalOutcome = this.determineFinalOutcome(project);
        const progress = {
          fundingProgress: ProjectModel.getFundingProgress(project),
          goalReached: ProjectModel.hasReachedGoal(project),
          daysRemaining: ProjectModel.getDaysRemaining(project),
          isExpired: ProjectModel.isExpired(project),
          ...(finalOutcome && { finalOutcome })
        };

        // Get project funding history for milestones
        const fundingSummary = await FundingService.getProjectFunding(projectId);
        const milestones = fundingSummary ? 
          this.calculateProjectMilestones(project, fundingSummary.fundingHistory) : [];

        // Calculate equity received for this investment (based on total contribution)
        const equityReceived = this.calculateEquityReceived(
          totalContributionAmount,
          project.goalAmount,
          project.equityOffered || 0
        );

        fundedProjects.push({
          ...project,
          contribution: {
            amount: totalContributionAmount,
            contributionDate: latestContribution.createdAt,
            transactionId: latestContribution.transactionId || latestContribution.id
          },
          equityReceived,
          progress,
          milestones
        });
      }

      return fundedProjects;
    } catch (error) {
      console.error('Error getting funded projects with progress:', error);
      return [];
    }
  }

  /**
   * Calculate overview metrics for funder dashboard
   */
  private static calculateFunderOverviewMetrics(
    contributions: any[], 
    fundedProjects: FundedProjectWithProgress[]
  ) {
    console.log('Dashboard Metrics Calculation:', {
      contributionsCount: contributions.length,
      contributionsTotal: contributions.reduce((sum, c) => sum + c.amount, 0),
      fundedProjectsCount: fundedProjects.length,
      contributions: contributions.map(c => ({ amount: c.amount, projectId: c.projectId }))
    });

    const totalContributions = contributions.reduce((sum, c) => sum + c.amount, 0);
    const totalProjectsSupported = fundedProjects.length;
    const activeProjectsSupported = fundedProjects.filter(p => p.status === 'active').length;
    const successfulProjectsSupported = fundedProjects.filter(p => 
      p.progress.finalOutcome === 'successful' || p.progress.goalReached
    ).length;
    const averageContribution = totalProjectsSupported > 0 ? 
      totalContributions / totalProjectsSupported : 0;

    const metrics = {
      totalContributions,
      totalProjectsSupported,
      activeProjectsSupported,
      successfulProjectsSupported,
      averageContribution
    };

    console.log('Calculated Overview Metrics:', metrics);
    return metrics;
  }

  /**
   * Get funder's contribution history with project details
   */
  private static async getFunderContributionHistory(funderId: string): Promise<ContributionHistoryItem[]> {
    try {
      const contributionsResult = await DatabaseUtils.findMany<FundingDatabase & {
        projects: ProjectDatabase;
      }>('funding', {
        select: `
          *,
          projects:project_id (
            title,
            goal_amount,
            current_funding,
            status
          )
        `,
        where: { 
          funder_id: funderId,
          payment_status: 'completed'
        },
        orderBy: { field: 'created_at', direction: 'desc' },
        pagination: { page: 1, limit: 50 }
      });

      if (!contributionsResult.data) {
        return [];
      }

      return contributionsResult.data.map(c => ({
        id: c.id,
        projectId: c.project_id,
        projectTitle: c.projects?.title || 'Unknown Project',
        amount: Number(c.amount),
        contributionDate: new Date(c.created_at),
        projectStatus: c.projects?.status || 'unknown',
        projectGoalAmount: Number(c.projects?.goal_amount || 0),
        projectCurrentFunding: Number(c.projects?.current_funding || 0),
        transactionId: c.transaction_id || c.id
      }));
    } catch (error) {
      console.error('Error getting funder contribution history:', error);
      return [];
    }
  }

  /**
   * Determine the final outcome of a project
   */
  private static determineFinalOutcome(project: Project): 'successful' | 'expired' | 'cancelled' | undefined {
    if (project.status === 'funded') {
      return 'successful';
    }
    if (project.status === 'expired') {
      return 'expired';
    }
    if (project.status === 'cancelled') {
      return 'cancelled';
    }
    return undefined;
  }
}