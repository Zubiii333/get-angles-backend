/**
 * Project service for handling project-related business logic
 */

import { supabase } from '../config/supabase';
import { DatabaseUtils } from '../utils/database';
import { 
  Project, 
  ProjectDatabase, 
  ProjectModel, 
  CreateProjectRequest, 
  UpdateProjectRequest,
  ProjectListQuery,
  ProjectListResponse,
  ProjectWithCreator
} from '../models/Project';

export class ProjectService {
  /**
   * Create a new project
   */
  static async createProject(
    creatorId: string, 
    projectData: CreateProjectRequest
  ): Promise<{ project: Project | null; error: string | null }> {
    try {
      // Validate the request data
      const validationErrors = ProjectModel.validateCreateRequest(projectData);
      if (validationErrors.length > 0) {
        return {
          project: null,
          error: `Validation failed: ${validationErrors.join(', ')}`
        };
      }

      // Prepare project data for database
      const dbProject = {
        creator_id: creatorId,
        title: projectData.title.trim(),
        description: projectData.description.trim(),
        goal_amount: projectData.goalAmount,
        category: projectData.category?.trim() || undefined,
        deadline: projectData.deadline,
        image_urls: projectData.imageUrls || [],
        video_url: projectData.videoUrl || undefined,
        equity_offered: projectData.equityOffered || undefined,
        status: 'active' as const,
        current_funding: 0,
        backer_count: 0
      };

      const result = await DatabaseUtils.create<ProjectDatabase>('projects', dbProject);

      if (result.error) {
        console.error('Error creating project:', result.error);
        return {
          project: null,
          error: 'Failed to create project'
        };
      }

      if (!result.data) {
        return {
          project: null,
          error: 'Failed to create project'
        };
      }

      const project = ProjectModel.fromDatabase(result.data);
      return { project, error: null };
    } catch (error) {
      console.error('Project creation error:', error);
      return {
        project: null,
        error: 'An unexpected error occurred while creating the project'
      };
    }
  }

  /**
   * Get project by ID
   */
  static async getProjectById(
    projectId: string,
    includeCreator: boolean = false
  ): Promise<{ project: Project | ProjectWithCreator | null; error: string | null }> {
    try {
      let selectFields = '*';
      if (includeCreator) {
        selectFields = '*, user_profiles!creator_id(id, full_name, avatar_url)';
      }

      const result = await DatabaseUtils.findById<ProjectDatabase>(
        'projects', 
        projectId, 
        selectFields
      );

      if (result.error) {
        console.error('Error fetching project:', result.error);
        return {
          project: null,
          error: 'Failed to fetch project'
        };
      }

      if (!result.data) {
        return {
          project: null,
          error: 'Project not found'
        };
      }

      const project = ProjectModel.fromDatabase(result.data);

      if (includeCreator && (result.data as any).user_profiles) {
        const creatorData = (result.data as any).user_profiles;
        const projectWithCreator: ProjectWithCreator = {
          ...project,
          creator: {
            id: creatorData.id,
            fullName: creatorData.full_name,
            avatarUrl: creatorData.avatar_url
          }
        };
        return { project: projectWithCreator, error: null };
      }

      return { project, error: null };
    } catch (error) {
      console.error('Project fetch error:', error);
      return {
        project: null,
        error: 'An unexpected error occurred while fetching the project'
      };
    }
  }

  /**
   * Get projects with filtering and pagination
   */
  static async getProjects(query: ProjectListQuery): Promise<{
    result: ProjectListResponse | null;
    error: string | null;
  }> {
    try {
      const page = query.page || 1;
      const limit = Math.min(query.limit || 20, 100); // Max 100 items per page
      
      // Build the query with all filters and sorting
      let queryBuilder = supabase
        .from('projects')
        .select('*, user_profiles!creator_id(id, full_name, avatar_url)', { count: 'exact' });

      // Apply filters
      if (query.status) {
        queryBuilder = queryBuilder.eq('status', query.status);
      }

      if (query.category) {
        queryBuilder = queryBuilder.eq('category', query.category);
      }

      if (query.minGoal !== undefined) {
        queryBuilder = queryBuilder.gte('goal_amount', query.minGoal);
      }

      if (query.maxGoal !== undefined) {
        queryBuilder = queryBuilder.lte('goal_amount', query.maxGoal);
      }

      // Apply deadline filtering
      if (query.minDeadline) {
        queryBuilder = queryBuilder.gte('deadline', query.minDeadline);
      }

      if (query.maxDeadline) {
        queryBuilder = queryBuilder.lte('deadline', query.maxDeadline);
      }

      // Apply search
      if (query.search) {
        const searchTerm = query.search.trim();
        if (searchTerm) {
          queryBuilder = queryBuilder.or(
            `title.ilike.%${searchTerm}%,description.ilike.%${searchTerm}%`
          );
        }
      }

      // Apply sorting
      const sortBy = query.sortBy || 'created_at';
      const sortOrder = query.sortOrder || 'desc';
      
      // Handle special sorting options
      if (sortBy === 'ending_soon') {
        // Sort by deadline ascending (soonest first)
        queryBuilder = queryBuilder.order('deadline', { ascending: true });
      } else if (sortBy === 'most_funded') {
        // Sort by current funding descending (highest first)
        queryBuilder = queryBuilder.order('current_funding', { ascending: false });
      } else {
        queryBuilder = queryBuilder.order(sortBy, { ascending: sortOrder === 'asc' });
      }

      // Apply pagination
      const offset = (page - 1) * limit;
      queryBuilder = queryBuilder.range(offset, offset + limit - 1);

      const result = await queryBuilder;

      if (result.error) {
        console.error('Error fetching projects:', result.error);
        return {
          result: null,
          error: 'Failed to fetch projects'
        };
      }

      const projects: ProjectWithCreator[] = (result.data || []).map((dbProject: any) => {
        const project = ProjectModel.fromDatabase(dbProject);
        return {
          ...project,
          creator: {
            id: dbProject.user_profiles.id,
            fullName: dbProject.user_profiles.full_name,
            avatarUrl: dbProject.user_profiles.avatar_url
          }
        };
      });

      const total = result.count || 0;
      const totalPages = Math.ceil(total / limit);

      const response: ProjectListResponse = {
        projects,
        pagination: {
          page,
          limit,
          total,
          totalPages,
          hasNext: page < totalPages,
          hasPrev: page > 1
        }
      };

      return { result: response, error: null };
    } catch (error) {
      console.error('Projects fetch error:', error);
      return {
        result: null,
        error: 'An unexpected error occurred while fetching projects'
      };
    }
  }

  /**
   * Update project
   */
  static async updateProject(
    projectId: string,
    creatorId: string,
    updateData: UpdateProjectRequest
  ): Promise<{ project: Project | null; error: string | null }> {
    try {
      // First verify the project exists and belongs to the creator
      const existingProject = await this.getProjectById(projectId);
      if (existingProject.error || !existingProject.project) {
        return {
          project: null,
          error: existingProject.error || 'Project not found'
        };
      }

      if (existingProject.project.creatorId !== creatorId) {
        return {
          project: null,
          error: 'You can only update your own projects'
        };
      }

      // Prepare update data
      const dbUpdateData: Partial<ProjectDatabase> = {};

      if (updateData.title !== undefined) {
        if (!updateData.title.trim()) {
          return { project: null, error: 'Title cannot be empty' };
        }
        dbUpdateData.title = updateData.title.trim();
      }

      if (updateData.description !== undefined) {
        if (!updateData.description.trim()) {
          return { project: null, error: 'Description cannot be empty' };
        }
        dbUpdateData.description = updateData.description.trim();
      }

      if (updateData.goalAmount !== undefined) {
        if (updateData.goalAmount <= 0) {
          return { project: null, error: 'Goal amount must be greater than 0' };
        }
        dbUpdateData.goal_amount = updateData.goalAmount;
      }

      if (updateData.category !== undefined) {
        dbUpdateData.category = updateData.category?.trim() || undefined;
      }

      if (updateData.deadline !== undefined) {
        const deadline = new Date(updateData.deadline);
        const now = new Date();
        if (deadline <= now) {
          return { project: null, error: 'Deadline must be in the future' };
        }
        dbUpdateData.deadline = updateData.deadline;
      }

      if (updateData.imageUrls !== undefined) {
        dbUpdateData.image_urls = updateData.imageUrls;
      }

      if (updateData.videoUrl !== undefined) {
        dbUpdateData.video_url = updateData.videoUrl || undefined;
      }

      if (updateData.equityOffered !== undefined) {
        dbUpdateData.equity_offered = updateData.equityOffered;
      }

      if (updateData.status !== undefined) {
        if (!ProjectModel.isValidStatus(updateData.status)) {
          return { project: null, error: 'Invalid project status' };
        }
        dbUpdateData.status = updateData.status;
      }

      // Update the project
      const result = await DatabaseUtils.updateById<ProjectDatabase>(
        'projects',
        projectId,
        dbUpdateData
      );

      if (result.error) {
        console.error('Error updating project:', result.error);
        return {
          project: null,
          error: 'Failed to update project'
        };
      }

      if (!result.data) {
        return {
          project: null,
          error: 'Failed to update project'
        };
      }

      const project = ProjectModel.fromDatabase(result.data);
      return { project, error: null };
    } catch (error) {
      console.error('Project update error:', error);
      return {
        project: null,
        error: 'An unexpected error occurred while updating the project'
      };
    }
  }

  /**
   * Delete project
   */
  static async deleteProject(
    projectId: string,
    creatorId: string
  ): Promise<{ success: boolean; error: string | null }> {
    try {
      // First verify the project exists and belongs to the creator
      const existingProject = await this.getProjectById(projectId);
      if (existingProject.error || !existingProject.project) {
        return {
          success: false,
          error: existingProject.error || 'Project not found'
        };
      }

      if (existingProject.project.creatorId !== creatorId) {
        return {
          success: false,
          error: 'You can only delete your own projects'
        };
      }

      // Check if project has any funding
      if (existingProject.project.currentFunding > 0) {
        return {
          success: false,
          error: 'Cannot delete a project that has received funding'
        };
      }

      // Delete the project
      const result = await DatabaseUtils.deleteById('projects', projectId);

      if (result.error) {
        console.error('Error deleting project:', result.error);
        return {
          success: false,
          error: 'Failed to delete project'
        };
      }

      return { success: true, error: null };
    } catch (error) {
      console.error('Project deletion error:', error);
      return {
        success: false,
        error: 'An unexpected error occurred while deleting the project'
      };
    }
  }

  /**
   * Get projects by creator
   */
  static async getProjectsByCreator(
    creatorId: string,
    query: Omit<ProjectListQuery, 'creatorId'> = {}
  ): Promise<{
    result: ProjectListResponse | null;
    error: string | null;
  }> {
    try {
      const page = query.page || 1;
      const limit = Math.min(query.limit || 20, 100); // Max 100 items per page
      
      // Build the query with creator filter
      let queryBuilder = supabase
        .from('projects')
        .select('*, user_profiles!creator_id(id, full_name, avatar_url)', { count: 'exact' })
        .eq('creator_id', creatorId);

      // Apply other filters
      if (query.status) {
        queryBuilder = queryBuilder.eq('status', query.status);
      }

      if (query.category) {
        queryBuilder = queryBuilder.eq('category', query.category);
      }

      if (query.minGoal !== undefined) {
        queryBuilder = queryBuilder.gte('goal_amount', query.minGoal);
      }

      if (query.maxGoal !== undefined) {
        queryBuilder = queryBuilder.lte('goal_amount', query.maxGoal);
      }

      // Apply deadline filtering
      if (query.minDeadline) {
        queryBuilder = queryBuilder.gte('deadline', query.minDeadline);
      }

      if (query.maxDeadline) {
        queryBuilder = queryBuilder.lte('deadline', query.maxDeadline);
      }

      // Apply search
      if (query.search) {
        const searchTerm = query.search.trim();
        if (searchTerm) {
          queryBuilder = queryBuilder.or(
            `title.ilike.%${searchTerm}%,description.ilike.%${searchTerm}%`
          );
        }
      }

      // Apply sorting
      const sortBy = query.sortBy || 'created_at';
      const sortOrder = query.sortOrder || 'desc';
      
      // Handle special sorting options
      if (sortBy === 'ending_soon') {
        // Sort by deadline ascending (soonest first)
        queryBuilder = queryBuilder.order('deadline', { ascending: true });
      } else if (sortBy === 'most_funded') {
        // Sort by current funding descending (highest first)
        queryBuilder = queryBuilder.order('current_funding', { ascending: false });
      } else {
        queryBuilder = queryBuilder.order(sortBy, { ascending: sortOrder === 'asc' });
      }

      // Apply pagination
      const offset = (page - 1) * limit;
      queryBuilder = queryBuilder.range(offset, offset + limit - 1);

      const result = await queryBuilder;

      if (result.error) {
        console.error('Error fetching creator projects:', result.error);
        return {
          result: null,
          error: 'Failed to fetch projects'
        };
      }

      const projects: ProjectWithCreator[] = (result.data || []).map((dbProject: any) => {
        const project = ProjectModel.fromDatabase(dbProject);
        return {
          ...project,
          creator: {
            id: dbProject.user_profiles.id,
            fullName: dbProject.user_profiles.full_name,
            avatarUrl: dbProject.user_profiles.avatar_url
          }
        };
      });

      const total = result.count || 0;
      const totalPages = Math.ceil(total / limit);

      const response: ProjectListResponse = {
        projects,
        pagination: {
          page,
          limit,
          total,
          totalPages,
          hasNext: page < totalPages,
          hasPrev: page > 1
        }
      };

      return { result: response, error: null };
    } catch (error) {
      console.error('Creator projects fetch error:', error);
      return {
        result: null,
        error: 'An unexpected error occurred while fetching projects'
      };
    }
  }
}