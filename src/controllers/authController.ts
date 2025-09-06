import { Request, Response } from 'express';
import { createSuccessResponse, createErrorResponse } from '../utils/responses';
import { User, UserRegistrationRequest, UserLoginRequest, UpdateUserProfileRequest, UserModel } from '../models/User';
import { 
  registerUserService, 
  loginUserService, 
  logoutUserService, 
  getUserProfileService, 
  updateUserProfileService 
} from '../services/authService';
import { validateEmail, validatePassword } from '../utils/auth';

/**
 * User registration endpoint
 */
export const register = async (req: Request, res: Response): Promise<void> => {
  try {
    const { email, password, fullName, userType, bio }: UserRegistrationRequest = req.body;

    // Validate required fields
    if (!email || !password) {
      res.status(400).json(
        createErrorResponse(
          'MISSING_REQUIRED_FIELDS',
          'Email and password are required',
          { missingFields: ['email', 'password'].filter(field => !req.body[field]) }
        )
      );
      return;
    }

    // Validate email format
    if (!validateEmail(email)) {
      res.status(400).json(
        createErrorResponse(
          'INVALID_EMAIL',
          'Invalid email format',
          'Please provide a valid email address'
        )
      );
      return;
    }

    // Validate password strength
    const passwordValidation = validatePassword(password);
    if (!passwordValidation.valid) {
      res.status(400).json(
        createErrorResponse(
          'WEAK_PASSWORD',
          'Password does not meet requirements',
          { requirements: passwordValidation.errors }
        )
      );
      return;
    }

    // Validate user type if provided
    if (userType && !UserModel.isValidUserType(userType)) {
      res.status(400).json(
        createErrorResponse(
          'INVALID_USER_TYPE',
          'Invalid user type',
          'User type must be one of: creator, funder, both'
        )
      );
      return;
    }

    // Register user
    const registrationData: UserRegistrationRequest = {
      email,
      password,
      ...(fullName !== undefined && { fullName }),
      ...(userType !== undefined && { userType }),
      ...(bio !== undefined && { bio })
    };

    const result = await registerUserService(registrationData);

    if (!result.success) {
      res.status(400).json(
        createErrorResponse(
          'REGISTRATION_FAILED',
          result.error || 'Registration failed',
          'Unable to create user account'
        )
      );
      return;
    }

    // Return success response with user data (excluding sensitive information)
    res.status(201).json(
      createSuccessResponse({
        user: {
          id: result.data?.user?.id,
          email: result.data?.user?.email,
          fullName,
          userType: userType || 'funder',
          bio
        },
        message: 'User registered successfully'
      })
    );
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json(
      createErrorResponse(
        'INTERNAL_SERVER_ERROR',
        'An unexpected error occurred during registration',
        'Please try again later'
      )
    );
  }
};

/**
 * User login endpoint
 */
export const login = async (req: Request, res: Response): Promise<void> => {
  try {
    const { email, password }: UserLoginRequest = req.body;

    // Validate required fields
    if (!email || !password) {
      res.status(400).json(
        createErrorResponse(
          'MISSING_CREDENTIALS',
          'Email and password are required',
          { missingFields: ['email', 'password'].filter(field => !req.body[field]) }
        )
      );
      return;
    }

    // Validate email format
    if (!validateEmail(email)) {
      res.status(400).json(
        createErrorResponse(
          'INVALID_EMAIL',
          'Invalid email format',
          'Please provide a valid email address'
        )
      );
      return;
    }

    // Attempt login
    const result = await loginUserService({ email, password });

    if (!result.success) {
      res.status(401).json(
        createErrorResponse(
          'LOGIN_FAILED',
          result.error || 'Invalid credentials',
          'Please check your email and password'
        )
      );
      return;
    }

    // Return success response with tokens and user data
    res.status(200).json(
      createSuccessResponse({
        user: result.data?.user,
        accessToken: result.data?.accessToken,
        refreshToken: result.data?.refreshToken,
        expiresAt: result.data?.expiresAt,
        message: 'Login successful'
      })
    );
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json(
      createErrorResponse(
        'INTERNAL_SERVER_ERROR',
        'An unexpected error occurred during login',
        'Please try again later'
      )
    );
  }
};

/**
 * User logout endpoint
 */
export const logout = async (req: Request, res: Response): Promise<void> => {
  try {
    const authHeader = req.headers.authorization;
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) {
      res.status(400).json(
        createErrorResponse(
          'MISSING_TOKEN',
          'Access token is required for logout',
          'Authorization header with Bearer token is required'
        )
      );
      return;
    }

    // Sign out user
    const result = await logoutUserService(token);

    if (!result.success) {
      res.status(400).json(
        createErrorResponse(
          'LOGOUT_FAILED',
          result.error || 'Logout failed',
          'Unable to invalidate session'
        )
      );
      return;
    }

    res.status(200).json(
      createSuccessResponse({
        message: 'Logout successful'
      })
    );
  } catch (error) {
    console.error('Logout error:', error);
    res.status(500).json(
      createErrorResponse(
        'INTERNAL_SERVER_ERROR',
        'An unexpected error occurred during logout',
        'Please try again later'
      )
    );
  }
};

/**
 * Get user profile endpoint
 */
export const getProfile = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json(
        createErrorResponse(
          'AUTHENTICATION_REQUIRED',
          'Authentication required',
          'You must be logged in to access your profile'
        )
      );
      return;
    }

    // Get user profile from database
    const result = await getUserProfileService(req.user.id);

    if (!result.success) {
      res.status(404).json(
        createErrorResponse(
          'PROFILE_NOT_FOUND',
          result.error || 'User profile not found',
          'Unable to retrieve user profile data'
        )
      );
      return;
    }

    res.status(200).json(
      createSuccessResponse({
        user: result.data
      })
    );
  } catch (error) {
    console.error('Get profile error:', error);
    res.status(500).json(
      createErrorResponse(
        'INTERNAL_SERVER_ERROR',
        'An unexpected error occurred while retrieving profile',
        'Please try again later'
      )
    );
  }
};

/**
 * Update user profile endpoint
 */
export const updateProfile = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json(
        createErrorResponse(
          'AUTHENTICATION_REQUIRED',
          'Authentication required',
          'You must be logged in to update your profile'
        )
      );
      return;
    }

    const { fullName, avatarUrl, userType, bio }: UpdateUserProfileRequest = req.body;

    // Validate user type if provided
    if (userType && !UserModel.isValidUserType(userType)) {
      res.status(400).json(
        createErrorResponse(
          'INVALID_USER_TYPE',
          'Invalid user type',
          'User type must be one of: creator, funder, both'
        )
      );
      return;
    }

    // Validate avatar URL format if provided
    if (avatarUrl && avatarUrl.trim() !== '') {
      try {
        new URL(avatarUrl);
      } catch {
        res.status(400).json(
          createErrorResponse(
            'INVALID_AVATAR_URL',
            'Invalid avatar URL format',
            'Please provide a valid URL for the avatar image'
          )
        );
        return;
      }
    }

    // Update user profile
    const updateData: Partial<Pick<User, 'fullName' | 'avatarUrl' | 'userType' | 'bio'>> = {};
    if (fullName !== undefined) updateData.fullName = fullName;
    if (avatarUrl !== undefined) updateData.avatarUrl = avatarUrl;
    if (userType !== undefined) updateData.userType = userType;
    if (bio !== undefined) updateData.bio = bio;

    const result = await updateUserProfileService(req.user.id, updateData);

    if (!result.success) {
      res.status(500).json(
        createErrorResponse(
          'UPDATE_FAILED',
          result.error || 'Failed to update user profile',
          'Unable to save profile changes'
        )
      );
      return;
    }

    res.status(200).json(
      createSuccessResponse({
        user: result.data,
        message: 'Profile updated successfully'
      })
    );
  } catch (error) {
    console.error('Update profile error:', error);
    res.status(500).json(
      createErrorResponse(
        'INTERNAL_SERVER_ERROR',
        'An unexpected error occurred while updating profile',
        'Please try again later'
      )
    );
  }
};