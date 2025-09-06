/**
 * Project controller for handling project-related HTTP requests
 */

import { Request, Response } from 'express';
import { ProjectService } from '../services/projectService';
import { ProjectStatusService } from '../services/projectStatusService';
import { uploadFiles, deleteFiles } from '../services/uploadService';
import { createSuccessResponse, createErrorResponse } from '../utils/responses';
import { CreateProjectRequest, UpdateProjectRequest, ProjectListQuery } from '../models/Project';

export class ProjectController {
  /**
   * Create a new project
   * POST /api/projects
   */
  static async createProject(req: Request, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json(
          createErrorResponse(
            'AUTHENTICATION_REQUIRED',
            'Authentication required',
            'You must be logged in to create a project'
          )
        );
        return;
      }

      // Check if user is a creator
      if (req.user.userType !== 'creator' && req.user.userType !== 'both') {
        res.status(403).json(
          createErrorResponse(
            'INSUFFICIENT_PERMISSIONS',
            'Creator access required',
            'You must be a creator to create projects'
          )
        );
        return;
      }

      const projectData: CreateProjectRequest = req.body;
      const { project, error } = await ProjectService.createProject(req.user.id, projectData);

      if (error || !project) {
        res.status(400).json(
          createErrorResponse(
            'PROJECT_CREATION_FAILED',
            error || 'Failed to create project',
            'Please check your project data and try again'
          )
        );
        return;
      }

      res.status(201).json(createSuccessResponse(project));
    } catch (error) {
      console.error('Create project error:', error);
      res.status(500).json(
        createErrorResponse(
          'INTERNAL_SERVER_ERROR',
          'An unexpected error occurred',
          'Please try again later'
        )
      );
    }
  }

  /**
   * Get project by ID
   * GET /api/projects/:id
   */
  static async getProject(req: Request, res: Response): Promise<void> {
    try {
      const projectId = req.params['id'];
      
      if (!projectId) {
        res.status(400).json(
          createErrorResponse(
            'MISSING_PROJECT_ID',
            'Project ID is required',
            'Please provide a valid project ID'
          )
        );
        return;
      }

      const { project, error } = await ProjectService.getProjectById(projectId, true);

      if (error) {
        if (error === 'Project not found') {
          res.status(404).json(
            createErrorResponse(
              'PROJECT_NOT_FOUND',
              'Project not found',
              'The specified project does not exist'
            )
          );
        } else {
          res.status(500).json(
            createErrorResponse(
              'PROJECT_FETCH_FAILED',
              error,
              'Failed to retrieve project'
            )
          );
        }
        return;
      }

      if (!project) {
        res.status(404).json(
          createErrorResponse(
            'PROJECT_NOT_FOUND',
            'Project not found',
            'The specified project does not exist'
          )
        );
        return;
      }

      res.json(createSuccessResponse(project));
    } catch (error) {
      console.error('Get project error:', error);
      res.status(500).json(
        createErrorResponse(
          'INTERNAL_SERVER_ERROR',
          'An unexpected error occurred',
          'Please try again later'
        )
      );
    }
  }

  /**
   * Get projects with filtering and pagination
   * GET /api/projects
   */
  static async getProjects(req: Request, res: Response): Promise<void> {
    try {
      const page = req.query['page'] ? parseInt(req.query['page'] as string, 10) : 1;
      const limit = req.query['limit'] ? parseInt(req.query['limit'] as string, 10) : 20;
      
      const query: ProjectListQuery = {
        page,
        limit,
        ...(req.query['category'] && { category: req.query['category'] as string }),
        ...(req.query['status'] && { status: req.query['status'] as any }),
        ...(req.query['search'] && { search: req.query['search'] as string }),
        ...(req.query['minGoal'] && { minGoal: parseFloat(req.query['minGoal'] as string) }),
        ...(req.query['maxGoal'] && { maxGoal: parseFloat(req.query['maxGoal'] as string) }),
        ...(req.query['minDeadline'] && { minDeadline: req.query['minDeadline'] as string }),
        ...(req.query['maxDeadline'] && { maxDeadline: req.query['maxDeadline'] as string }),
        sortBy: (req.query['sortBy'] as any) || 'created_at',
        sortOrder: (req.query['sortOrder'] as any) || 'desc'
      };

      // Validate pagination parameters
      if (page < 1) {
        res.status(400).json(
          createErrorResponse(
            'INVALID_PAGINATION',
            'Invalid page number',
            'Page number must be greater than 0'
          )
        );
        return;
      }

      if (limit < 1 || limit > 100) {
        res.status(400).json(
          createErrorResponse(
            'INVALID_PAGINATION',
            'Invalid limit',
            'Limit must be between 1 and 100'
          )
        );
        return;
      }

      const { result, error } = await ProjectService.getProjects(query);

      if (error || !result) {
        res.status(500).json(
          createErrorResponse(
            'PROJECTS_FETCH_FAILED',
            error || 'Failed to fetch projects',
            'Please try again later'
          )
        );
        return;
      }

      res.json(createSuccessResponse(result));
    } catch (error) {
      console.error('Get projects error:', error);
      res.status(500).json(
        createErrorResponse(
          'INTERNAL_SERVER_ERROR',
          'An unexpected error occurred',
          'Please try again later'
        )
      );
    }
  }

  /**
   * Update project
   * PUT /api/projects/:id
   */
  static async updateProject(req: Request, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json(
          createErrorResponse(
            'AUTHENTICATION_REQUIRED',
            'Authentication required',
            'You must be logged in to update a project'
          )
        );
        return;
      }

      const projectId = req.params['id'];
      
      if (!projectId) {
        res.status(400).json(
          createErrorResponse(
            'MISSING_PROJECT_ID',
            'Project ID is required',
            'Please provide a valid project ID'
          )
        );
        return;
      }

      const updateData: UpdateProjectRequest = req.body;

      // Check if at least one field is provided for update
      const hasUpdateFields = Object.keys(updateData).some(key => 
        updateData[key as keyof UpdateProjectRequest] !== undefined
      );

      if (!hasUpdateFields) {
        res.status(400).json(
          createErrorResponse(
            'NO_UPDATE_DATA',
            'No update data provided',
            'Please provide at least one field to update'
          )
        );
        return;
      }

      const { project, error } = await ProjectService.updateProject(
        projectId,
        req.user.id,
        updateData
      );

      if (error) {
        if (error === 'Project not found') {
          res.status(404).json(
            createErrorResponse(
              'PROJECT_NOT_FOUND',
              'Project not found',
              'The specified project does not exist'
            )
          );
        } else if (error === 'You can only update your own projects') {
          res.status(403).json(
            createErrorResponse(
              'INSUFFICIENT_PERMISSIONS',
              'Project ownership required',
              'You can only update your own projects'
            )
          );
        } else {
          res.status(400).json(
            createErrorResponse(
              'PROJECT_UPDATE_FAILED',
              error,
              'Please check your update data and try again'
            )
          );
        }
        return;
      }

      if (!project) {
        res.status(500).json(
          createErrorResponse(
            'PROJECT_UPDATE_FAILED',
            'Failed to update project',
            'Please try again later'
          )
        );
        return;
      }

      res.json(createSuccessResponse(project));
    } catch (error) {
      console.error('Update project error:', error);
      res.status(500).json(
        createErrorResponse(
          'INTERNAL_SERVER_ERROR',
          'An unexpected error occurred',
          'Please try again later'
        )
      );
    }
  }

  /**
   * Delete project
   * DELETE /api/projects/:id
   */
  static async deleteProject(req: Request, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json(
          createErrorResponse(
            'AUTHENTICATION_REQUIRED',
            'Authentication required',
            'You must be logged in to delete a project'
          )
        );
        return;
      }

      const projectId = req.params['id'];
      
      if (!projectId) {
        res.status(400).json(
          createErrorResponse(
            'MISSING_PROJECT_ID',
            'Project ID is required',
            'Please provide a valid project ID'
          )
        );
        return;
      }

      const { success, error } = await ProjectService.deleteProject(projectId, req.user.id);

      if (error) {
        if (error === 'Project not found') {
          res.status(404).json(
            createErrorResponse(
              'PROJECT_NOT_FOUND',
              'Project not found',
              'The specified project does not exist'
            )
          );
        } else if (error === 'You can only delete your own projects') {
          res.status(403).json(
            createErrorResponse(
              'INSUFFICIENT_PERMISSIONS',
              'Project ownership required',
              'You can only delete your own projects'
            )
          );
        } else if (error === 'Cannot delete a project that has received funding') {
          res.status(400).json(
            createErrorResponse(
              'PROJECT_HAS_FUNDING',
              'Cannot delete funded project',
              'Projects that have received funding cannot be deleted'
            )
          );
        } else {
          res.status(500).json(
            createErrorResponse(
              'PROJECT_DELETION_FAILED',
              error,
              'Failed to delete project'
            )
          );
        }
        return;
      }

      if (!success) {
        res.status(500).json(
          createErrorResponse(
            'PROJECT_DELETION_FAILED',
            'Failed to delete project',
            'Please try again later'
          )
        );
        return;
      }

      res.json(createSuccessResponse({ message: 'Project deleted successfully' }));
    } catch (error) {
      console.error('Delete project error:', error);
      res.status(500).json(
        createErrorResponse(
          'INTERNAL_SERVER_ERROR',
          'An unexpected error occurred',
          'Please try again later'
        )
      );
    }
  }

  /**
   * Upload media files for a project
   * POST /api/projects/:id/media
   */
  static async uploadProjectMedia(req: Request, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json(
          createErrorResponse(
            'AUTHENTICATION_REQUIRED',
            'Authentication required',
            'You must be logged in to upload media'
          )
        );
        return;
      }

      const projectId = req.params['id'];
      
      if (!projectId) {
        res.status(400).json(
          createErrorResponse(
            'MISSING_PROJECT_ID',
            'Project ID is required',
            'Please provide a valid project ID'
          )
        );
        return;
      }

      // Check if project exists and user owns it
      const { project: existingProject, error: fetchError } = await ProjectService.getProjectById(projectId, false);
      
      if (fetchError || !existingProject) {
        res.status(404).json(
          createErrorResponse(
            'PROJECT_NOT_FOUND',
            'Project not found',
            'The specified project does not exist'
          )
        );
        return;
      }

      if (existingProject.creatorId !== req.user.id) {
        res.status(403).json(
          createErrorResponse(
            'INSUFFICIENT_PERMISSIONS',
            'Project ownership required',
            'You can only upload media to your own projects'
          )
        );
        return;
      }

      // Check if files were uploaded
      if (!req.files || (Array.isArray(req.files) && req.files.length === 0)) {
        res.status(400).json(
          createErrorResponse(
            'NO_FILES_UPLOADED',
            'No files provided',
            'Please select files to upload'
          )
        );
        return;
      }

      const files = Array.isArray(req.files) ? req.files : Object.values(req.files).flat();
      
      if (files.length === 0) {
        res.status(400).json(
          createErrorResponse(
            'NO_FILES_UPLOADED',
            'No files provided',
            'Please select files to upload'
          )
        );
        return;
      }

      // Upload files
      const uploadedFiles = await uploadFiles(files);
      
      console.log('📁 Uploaded files:', uploadedFiles);
      
      // Separate images and videos
      const imageUrls = uploadedFiles
        .filter(file => file.mimetype.startsWith('image/'))
        .map(file => file.url);
      
      const videoUrls = uploadedFiles
        .filter(file => file.mimetype.startsWith('video/'))
        .map(file => file.url);

      console.log('🖼️ Image URLs:', imageUrls);
      console.log('🎥 Video URLs:', videoUrls);

      // Update project with new media URLs
      const updateData: UpdateProjectRequest = {};
      
      if (imageUrls.length > 0) {
        // Append to existing image URLs
        const currentImageUrls = existingProject.imageUrls || [];
        updateData.imageUrls = [...currentImageUrls, ...imageUrls];
      }
      
      if (videoUrls.length > 0 && !existingProject.videoUrl) {
        // Set video URL if none exists (only one video per project)
        updateData.videoUrl = videoUrls[0]!;
        console.log('🎬 Setting video URL:', updateData.videoUrl);
      }

      if (Object.keys(updateData).length === 0) {
        res.status(400).json(
          createErrorResponse(
            'NO_MEDIA_TO_ADD',
            'No media to add',
            'Project already has maximum media or no valid media provided'
          )
        );
        return;
      }

      const { project: updatedProject, error: updateError } = await ProjectService.updateProject(
        projectId,
        req.user.id,
        updateData
      );

      console.log('📝 Update result - Project:', updatedProject?.title, 'Video URL:', updatedProject?.videoUrl);

      if (updateError || !updatedProject) {
        // Clean up uploaded files if project update failed
        const allUrls = [...imageUrls, ...videoUrls];
        await deleteFiles(allUrls).catch(console.error);
        
        res.status(500).json(
          createErrorResponse(
            'MEDIA_UPLOAD_FAILED',
            updateError || 'Failed to update project with media',
            'Please try again later'
          )
        );
        return;
      }

      res.status(201).json(createSuccessResponse({
        project: updatedProject,
        uploadedFiles: uploadedFiles.map(file => ({
          url: file.url,
          size: file.size,
          mimetype: file.mimetype
        }))
      }));
    } catch (error) {
      console.error('Upload project media error:', error);
      res.status(500).json(
        createErrorResponse(
          'INTERNAL_SERVER_ERROR',
          'An unexpected error occurred',
          'Please try again later'
        )
      );
    }
  }

  /**
   * Delete media from a project
   * DELETE /api/projects/:id/media
   */
  static async deleteProjectMedia(req: Request, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json(
          createErrorResponse(
            'AUTHENTICATION_REQUIRED',
            'Authentication required',
            'You must be logged in to delete media'
          )
        );
        return;
      }

      const projectId = req.params['id'];
      const { mediaUrls } = req.body;
      
      if (!projectId) {
        res.status(400).json(
          createErrorResponse(
            'MISSING_PROJECT_ID',
            'Project ID is required',
            'Please provide a valid project ID'
          )
        );
        return;
      }

      if (!mediaUrls || !Array.isArray(mediaUrls) || mediaUrls.length === 0) {
        res.status(400).json(
          createErrorResponse(
            'MISSING_MEDIA_URLS',
            'Media URLs are required',
            'Please provide an array of media URLs to delete'
          )
        );
        return;
      }

      // Check if project exists and user owns it
      const { project: existingProject, error: fetchError } = await ProjectService.getProjectById(projectId, false);
      
      if (fetchError || !existingProject) {
        res.status(404).json(
          createErrorResponse(
            'PROJECT_NOT_FOUND',
            'Project not found',
            'The specified project does not exist'
          )
        );
        return;
      }

      if (existingProject.creatorId !== req.user.id) {
        res.status(403).json(
          createErrorResponse(
            'INSUFFICIENT_PERMISSIONS',
            'Project ownership required',
            'You can only delete media from your own projects'
          )
        );
        return;
      }

      // Filter out the URLs to be deleted
      const currentImageUrls = existingProject.imageUrls || [];
      const currentVideoUrl = existingProject.videoUrl;
      
      const newImageUrls = currentImageUrls.filter(url => !mediaUrls.includes(url));
      const newVideoUrl: string | null = mediaUrls.includes(currentVideoUrl || '') ? null : currentVideoUrl || null;

      // Update project with filtered media URLs
      const updateData: UpdateProjectRequest = {
        imageUrls: newImageUrls
      };
      
      if (newVideoUrl !== (currentVideoUrl || null)) {
        updateData.videoUrl = newVideoUrl;
      }

      const { project: updatedProject, error: updateError } = await ProjectService.updateProject(
        projectId,
        req.user.id,
        updateData
      );

      if (updateError || !updatedProject) {
        res.status(500).json(
          createErrorResponse(
            'MEDIA_DELETION_FAILED',
            updateError || 'Failed to update project media',
            'Please try again later'
          )
        );
        return;
      }

      // Delete files from storage
      await deleteFiles(mediaUrls).catch(console.error);

      res.json(createSuccessResponse({
        project: updatedProject,
        deletedUrls: mediaUrls
      }));
    } catch (error) {
      console.error('Delete project media error:', error);
      res.status(500).json(
        createErrorResponse(
          'INTERNAL_SERVER_ERROR',
          'An unexpected error occurred',
          'Please try again later'
        )
      );
    }
  }

  /**
   * Cancel a project
   * POST /api/projects/:id/cancel
   */
  static async cancelProject(req: Request, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json(
          createErrorResponse(
            'AUTHENTICATION_REQUIRED',
            'Authentication required',
            'You must be logged in to cancel a project'
          )
        );
        return;
      }

      const projectId = req.params['id'];
      const { reason } = req.body;
      
      if (!projectId) {
        res.status(400).json(
          createErrorResponse(
            'MISSING_PROJECT_ID',
            'Project ID is required',
            'Please provide a valid project ID'
          )
        );
        return;
      }

      const { success, error, project } = await ProjectStatusService.cancelProject(
        projectId,
        req.user.id,
        reason
      );

      if (!success || error) {
        if (error === 'Project not found') {
          res.status(404).json(
            createErrorResponse(
              'PROJECT_NOT_FOUND',
              'Project not found',
              'The specified project does not exist'
            )
          );
        } else if (error === 'You can only cancel your own projects') {
          res.status(403).json(
            createErrorResponse(
              'INSUFFICIENT_PERMISSIONS',
              'Project ownership required',
              'You can only cancel your own projects'
            )
          );
        } else if (error?.includes('Cannot cancel')) {
          res.status(400).json(
            createErrorResponse(
              'CANCELLATION_NOT_ALLOWED',
              error,
              'This project cannot be cancelled'
            )
          );
        } else {
          res.status(500).json(
            createErrorResponse(
              'PROJECT_CANCELLATION_FAILED',
              error || 'Failed to cancel project',
              'Please try again later'
            )
          );
        }
        return;
      }

      res.json(createSuccessResponse({
        project,
        message: 'Project cancelled successfully'
      }));
    } catch (error) {
      console.error('Cancel project error:', error);
      res.status(500).json(
        createErrorResponse(
          'INTERNAL_SERVER_ERROR',
          'An unexpected error occurred',
          'Please try again later'
        )
      );
    }
  }

  /**
   * Check and update project status
   * POST /api/projects/:id/check-status
   */
  static async checkProjectStatus(req: Request, res: Response): Promise<void> {
    try {
      const projectId = req.params['id'];
      
      if (!projectId) {
        res.status(400).json(
          createErrorResponse(
            'MISSING_PROJECT_ID',
            'Project ID is required',
            'Please provide a valid project ID'
          )
        );
        return;
      }

      const result = await ProjectStatusService.checkAndUpdateProjectStatus(projectId);

      if (!result.success) {
        if (result.error === 'Project not found') {
          res.status(404).json(
            createErrorResponse(
              'PROJECT_NOT_FOUND',
              'Project not found',
              'The specified project does not exist'
            )
          );
        } else {
          res.status(500).json(
            createErrorResponse(
              'STATUS_CHECK_FAILED',
              result.error || 'Failed to check project status',
              'Please try again later'
            )
          );
        }
        return;
      }

      res.json(createSuccessResponse({
        project: result.project,
        updated: result.updated,
        statusChange: result.statusChange,
        message: result.updated ? 'Project status updated' : 'Project status is current'
      }));
    } catch (error) {
      console.error('Check project status error:', error);
      res.status(500).json(
        createErrorResponse(
          'INTERNAL_SERVER_ERROR',
          'An unexpected error occurred',
          'Please try again later'
        )
      );
    }
  }

  /**
   * Run automated status updates for all projects
   * POST /api/projects/status/update-all
   */
  static async runStatusUpdates(req: Request, res: Response): Promise<void> {
    try {
      // This endpoint could be restricted to admin users or called by a cron job
      // For now, we'll allow any authenticated user to trigger it
      if (!req.user) {
        res.status(401).json(
          createErrorResponse(
            'AUTHENTICATION_REQUIRED',
            'Authentication required',
            'You must be logged in to run status updates'
          )
        );
        return;
      }

      const result = await ProjectStatusService.runAutomatedStatusUpdates();

      if (!result.success) {
        res.status(500).json(
          createErrorResponse(
            'STATUS_UPDATE_FAILED',
            'Some status updates failed',
            { 
              message: `Updated ${result.updatedProjects} projects with ${result.errors.length} errors`,
              errors: result.errors 
            }
          )
        );
        return;
      }

      res.json(createSuccessResponse({
        updatedProjects: result.updatedProjects,
        errors: result.errors,
        message: `Successfully updated ${result.updatedProjects} projects`
      }));
    } catch (error) {
      console.error('Run status updates error:', error);
      res.status(500).json(
        createErrorResponse(
          'INTERNAL_SERVER_ERROR',
          'An unexpected error occurred',
          'Please try again later'
        )
      );
    }
  }

  /**
   * Get project status statistics
   * GET /api/projects/status/stats
   */
  static async getStatusStats(req: Request, res: Response): Promise<void> {
    try {
      const stats = await ProjectStatusService.getProjectStatusStats();

      if (stats.error) {
        res.status(500).json(
          createErrorResponse(
            'STATS_FETCH_FAILED',
            stats.error,
            'Failed to retrieve project statistics'
          )
        );
        return;
      }

      res.json(createSuccessResponse(stats));
    } catch (error) {
      console.error('Get status stats error:', error);
      res.status(500).json(
        createErrorResponse(
          'INTERNAL_SERVER_ERROR',
          'An unexpected error occurred',
          'Please try again later'
        )
      );
    }
  }

  /**
   * Get projects needing status updates
   * GET /api/projects/status/pending
   */
  static async getPendingStatusUpdates(req: Request, res: Response): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json(
          createErrorResponse(
            'AUTHENTICATION_REQUIRED',
            'Authentication required',
            'You must be logged in to view pending updates'
          )
        );
        return;
      }

      const result = await ProjectStatusService.getProjectsNeedingStatusUpdate();

      if (result.error) {
        res.status(500).json(
          createErrorResponse(
            'PENDING_UPDATES_FETCH_FAILED',
            result.error,
            'Failed to retrieve pending status updates'
          )
        );
        return;
      }

      res.json(createSuccessResponse({
        expiredProjects: result.expiredProjects,
        goalReachedProjects: result.goalReachedProjects,
        totalPending: result.expiredProjects.length + result.goalReachedProjects.length
      }));
    } catch (error) {
      console.error('Get pending status updates error:', error);
      res.status(500).json(
        createErrorResponse(
          'INTERNAL_SERVER_ERROR',
          'An unexpected error occurred',
          'Please try again later'
        )
      );
    }
  }
}