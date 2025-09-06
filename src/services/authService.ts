import { supabase, supabaseAdmin } from '../config/supabase';
import { User, UserRegistrationRequest, UserLoginRequest } from '../models/User';
import { validateEmail, validatePassword } from '../utils/auth';

/**
 * Authentication service for handling user operations
 */

export interface AuthServiceResult<T = any> {
  success: boolean;
  data?: T;
  error?: string;
}

export interface UserWithTokens {
  user: User;
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
}

/**
 * Register a new user
 */
export const registerUserService = async (
  userData: UserRegistrationRequest
): Promise<AuthServiceResult<{ user: any; session: any }>> => {
  try {
    // Validate input
    if (!validateEmail(userData.email)) {
      return {
        success: false,
        error: 'Invalid email format'
      };
    }

    const passwordValidation = validatePassword(userData.password);
    if (!passwordValidation.valid) {
      return {
        success: false,
        error: passwordValidation.errors.join(', ')
      };
    }

    // Register user with Supabase Auth
    const { data: authData, error: authError } = await supabase.auth.signUp({
      email: userData.email,
      password: userData.password,
      options: {
        data: {
          full_name: userData.fullName || '',
          user_type: userData.userType || 'funder'
        }
      }
    });

    if (authError || !authData.user) {
      return {
        success: false,
        error: authError?.message || 'Registration failed'
      };
    }

    // Create user profile in our custom table
    const { error: profileError } = await supabaseAdmin
      .from('user_profiles')
      .insert({
        id: authData.user.id,
        full_name: userData.fullName || '',
        user_type: userData.userType || 'funder',
        bio: userData.bio || ''
      });

    if (profileError) {
      console.error('Profile creation error:', profileError);
      // Note: User is still created in auth, but profile creation failed
    }

    return {
      success: true,
      data: {
        user: authData.user,
        session: authData.session
      }
    };
  } catch (error) {
    console.error('Registration service error:', error);
    return {
      success: false,
      error: 'An unexpected error occurred during registration'
    };
  }
};

/**
 * Login user
 */
export const loginUserService = async (
  credentials: UserLoginRequest
): Promise<AuthServiceResult<UserWithTokens>> => {
  try {
    // Validate input
    if (!validateEmail(credentials.email)) {
      return {
        success: false,
        error: 'Invalid email format'
      };
    }

    // Authenticate with Supabase
    const { data, error } = await supabase.auth.signInWithPassword({
      email: credentials.email,
      password: credentials.password
    });

    if (error || !data.user || !data.session) {
      return {
        success: false,
        error: error?.message || 'Login failed'
      };
    }

    // Get user profile
    const { data: profile, error: profileError } = await supabase
      .from('user_profiles')
      .select('*')
      .eq('id', data.user.id)
      .single();

    if (profileError) {
      console.error('Error fetching user profile:', profileError);
    }

    const user: User = {
      id: data.user.id,
      email: data.user.email || '',
      fullName: profile?.full_name || undefined,
      avatarUrl: profile?.avatar_url || undefined,
      userType: profile?.user_type || 'funder',
      bio: profile?.bio || undefined,
      createdAt: new Date(profile?.created_at || data.user.created_at),
      updatedAt: new Date(profile?.updated_at || data.user.updated_at || data.user.created_at)
    };

    return {
      success: true,
      data: {
        user,
        accessToken: data.session.access_token,
        refreshToken: data.session.refresh_token,
        expiresAt: data.session.expires_at || 0
      }
    };
  } catch (error) {
    console.error('Login service error:', error);
    return {
      success: false,
      error: 'An unexpected error occurred during login'
    };
  }
};

/**
 * Logout user
 */
export const logoutUserService = async (
  accessToken: string
): Promise<AuthServiceResult> => {
  try {
    // Set the session for the current request
    await supabase.auth.setSession({
      access_token: accessToken,
      refresh_token: '' // We don't need refresh token for signout
    });

    const { error } = await supabase.auth.signOut();

    if (error) {
      return {
        success: false,
        error: error.message
      };
    }

    return {
      success: true
    };
  } catch (error) {
    console.error('Logout service error:', error);
    return {
      success: false,
      error: 'An unexpected error occurred during logout'
    };
  }
};

/**
 * Get user profile by ID
 */
export const getUserProfileService = async (
  userId: string
): Promise<AuthServiceResult<User>> => {
  try {
    // Get user from auth
    const { data: { user }, error: authError } = await supabaseAdmin.auth.admin.getUserById(userId);

    if (authError || !user) {
      return {
        success: false,
        error: 'User not found'
      };
    }

    // Get user profile
    const { data: profile, error: profileError } = await supabase
      .from('user_profiles')
      .select('*')
      .eq('id', userId)
      .single();

    if (profileError) {
      console.error('Error fetching user profile:', profileError);
      return {
        success: false,
        error: 'Profile not found'
      };
    }

    const userProfile: User = {
      id: profile.id,
      email: user.email || '',
      fullName: profile.full_name || undefined,
      avatarUrl: profile.avatar_url || undefined,
      userType: profile.user_type,
      bio: profile.bio || undefined,
      createdAt: new Date(profile.created_at),
      updatedAt: new Date(profile.updated_at)
    };

    return {
      success: true,
      data: userProfile
    };
  } catch (error) {
    console.error('Get user profile service error:', error);
    return {
      success: false,
      error: 'An unexpected error occurred while fetching profile'
    };
  }
};

/**
 * Update user profile
 */
export const updateUserProfileService = async (
  userId: string,
  updates: Partial<Pick<User, 'fullName' | 'avatarUrl' | 'userType' | 'bio'>>
): Promise<AuthServiceResult<User>> => {
  try {
    const updateData: any = {};
    
    if (updates.fullName !== undefined) updateData.full_name = updates.fullName;
    if (updates.avatarUrl !== undefined) updateData.avatar_url = updates.avatarUrl;
    if (updates.userType !== undefined) updateData.user_type = updates.userType;
    if (updates.bio !== undefined) updateData.bio = updates.bio;
    
    updateData.updated_at = new Date().toISOString();

    const { error } = await supabase
      .from('user_profiles')
      .update(updateData)
      .eq('id', userId);

    if (error) {
      console.error('Error updating user profile:', error);
      return {
        success: false,
        error: 'Failed to update profile'
      };
    }

    // Get updated profile
    const updatedProfile = await getUserProfileService(userId);
    
    return updatedProfile;
  } catch (error) {
    console.error('Update user profile service error:', error);
    return {
      success: false,
      error: 'An unexpected error occurred while updating profile'
    };
  }
};