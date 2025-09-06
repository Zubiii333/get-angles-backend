/**
 * Project model interfaces and types for the crowdfunding platform
 */

export type ProjectStatus = 'active' | 'funded' | 'expired' | 'cancelled';

export interface Project {
  id: string;
  creatorId: string;
  title: string;
  description: string;
  goalAmount: number;
  currentFunding: number;
  backerCount: number;
  category?: string | undefined;
  deadline: Date;
  status: ProjectStatus;
  imageUrls: string[];
  videoUrl?: string | undefined;
  equityOffered?: number | undefined; // Percentage of equity offered
  createdAt: Date;
  updatedAt: Date;
}

export interface ProjectDatabase {
  id: string;
  creator_id: string;
  title: string;
  description: string;
  goal_amount: number;
  current_funding: number;
  backer_count: number;
  category?: string | undefined;
  deadline: string;
  status: ProjectStatus;
  image_urls: string[];
  video_url?: string | undefined;
  equity_offered?: number | undefined; // Percentage of equity offered
  created_at: string;
  updated_at: string;
}

export interface CreateProjectRequest {
  title: string;
  description: string;
  goalAmount: number;
  category?: string;
  deadline: string; // ISO date string
  imageUrls?: string[];
  videoUrl?: string;
  equityOffered?: number; // Percentage of equity offered
}

export interface UpdateProjectRequest {
  title?: string;
  description?: string;
  goalAmount?: number;
  category?: string;
  deadline?: string; // ISO date string
  imageUrls?: string[];
  videoUrl?: string | null;
  equityOffered?: number; // Percentage of equity offered
  status?: ProjectStatus;
}

export interface ProjectListQuery {
  page?: number;
  limit?: number;
  category?: string;
  status?: ProjectStatus;
  search?: string;
  minGoal?: number;
  maxGoal?: number;
  minDeadline?: string; // ISO date string
  maxDeadline?: string; // ISO date string
  sortBy?: 'created_at' | 'deadline' | 'current_funding' | 'goal_amount' | 'ending_soon' | 'most_funded';
  sortOrder?: 'asc' | 'desc';
}

export interface ProjectListResponse {
  projects: Project[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNext: boolean;
    hasPrev: boolean;
  };
}

export interface ProjectWithCreator extends Project {
  creator: {
    id: string;
    fullName?: string;
    avatarUrl?: string;
  };
}

export interface ProjectStats {
  totalProjects: number;
  activeProjects: number;
  fundedProjects: number;
  expiredProjects: number;
  totalFunding: number;
  averageFunding: number;
}

/**
 * Utility functions for Project model
 */
export class ProjectModel {
  /**
   * Convert database project to Project interface
   */
  static fromDatabase(dbProject: ProjectDatabase): Project {
    return {
      id: dbProject.id,
      creatorId: dbProject.creator_id,
      title: dbProject.title,
      description: dbProject.description,
      goalAmount: Number(dbProject.goal_amount),
      currentFunding: Number(dbProject.current_funding),
      backerCount: dbProject.backer_count,
      category: dbProject.category,
      deadline: new Date(dbProject.deadline),
      status: dbProject.status,
      imageUrls: dbProject.image_urls || [],
      videoUrl: dbProject.video_url,
      equityOffered: dbProject.equity_offered,
      createdAt: new Date(dbProject.created_at),
      updatedAt: new Date(dbProject.updated_at),
    };
  }

  /**
   * Convert Project interface to database format
   */
  static toDatabase(project: Partial<Project>): Partial<ProjectDatabase> {
    const dbProject: Partial<ProjectDatabase> = {};

    if (project.id) dbProject.id = project.id;
    if (project.creatorId) dbProject.creator_id = project.creatorId;
    if (project.title) dbProject.title = project.title;
    if (project.description) dbProject.description = project.description;
    if (project.goalAmount !== undefined) dbProject.goal_amount = project.goalAmount;
    if (project.currentFunding !== undefined) dbProject.current_funding = project.currentFunding;
    if (project.backerCount !== undefined) dbProject.backer_count = project.backerCount;
    if (project.category) dbProject.category = project.category;
    if (project.deadline) {
      const dateString = project.deadline.toISOString().split('T')[0];
      if (dateString) {
        dbProject.deadline = dateString;
      }
    }
    if (project.status) dbProject.status = project.status;
    if (project.imageUrls) dbProject.image_urls = project.imageUrls;
    if (project.videoUrl) dbProject.video_url = project.videoUrl;
    if (project.equityOffered !== undefined) dbProject.equity_offered = project.equityOffered;

    return dbProject;
  }

  /**
   * Validate project status
   */
  static isValidStatus(status: string): status is ProjectStatus {
    return ['active', 'funded', 'expired', 'cancelled'].includes(status);
  }

  /**
   * Check if project is active and can receive funding
   */
  static canReceiveFunding(project: Project): boolean {
    const now = new Date();
    return project.status === 'active' && project.deadline > now;
  }

  /**
   * Check if project has reached its goal
   */
  static hasReachedGoal(project: Project): boolean {
    return project.currentFunding >= project.goalAmount;
  }

  /**
   * Calculate funding progress percentage
   */
  static getFundingProgress(project: Project): number {
    if (project.goalAmount === 0) return 0;
    return Math.min((project.currentFunding / project.goalAmount) * 100, 100);
  }

  /**
   * Calculate days remaining until deadline
   */
  static getDaysRemaining(project: Project): number {
    const now = new Date();
    const deadline = new Date(project.deadline);
    const diffTime = deadline.getTime() - now.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return Math.max(0, diffDays);
  }

  /**
   * Check if project deadline has passed
   */
  static isExpired(project: Project): boolean {
    const now = new Date();
    return project.deadline < now;
  }

  /**
   * Validate create project request
   */
  static validateCreateRequest(request: CreateProjectRequest): string[] {
    const errors: string[] = [];

    if (!request.title || request.title.trim().length === 0) {
      errors.push('Title is required');
    } else if (request.title.length > 200) {
      errors.push('Title must be less than 200 characters');
    }

    if (!request.description || request.description.trim().length === 0) {
      errors.push('Description is required');
    } else if (request.description.length > 5000) {
      errors.push('Description must be less than 5000 characters');
    }

    if (!request.goalAmount || request.goalAmount <= 0) {
      errors.push('Goal amount must be greater than 0');
    } else if (request.goalAmount > 1000000) {
      errors.push('Goal amount must be less than $1,000,000');
    }

    if (!request.deadline) {
      errors.push('Deadline is required');
    } else {
      const deadline = new Date(request.deadline);
      const now = new Date();
      const minDeadline = new Date(now.getTime() + 24 * 60 * 60 * 1000); // 24 hours from now
      const maxDeadline = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000); // 1 year from now

      if (deadline < minDeadline) {
        errors.push('Deadline must be at least 24 hours from now');
      } else if (deadline > maxDeadline) {
        errors.push('Deadline cannot be more than 1 year from now');
      }
    }

    if (request.category && request.category.length > 50) {
      errors.push('Category must be less than 50 characters');
    }

    if (request.imageUrls && request.imageUrls.length > 10) {
      errors.push('Maximum 10 images allowed');
    }

    return errors;
  }
}