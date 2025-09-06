import { supabase, supabaseAdmin } from '../config/supabase';
import { User } from '../models/User';

/**
 * Authentication helper functions for user management
 */

export interface AuthResult {
  success: boolean;
  user?: any;
  session?: any;
  error?: string;
}

export interface UserRegistrationData {
  email: string;
  password: string;
  fullName?: string;
  userType?: 'creator' | 'funder' | 'both';
  bio?: string;
}

/**
 * Register a new user with Supabase Auth and create profile
 */
export const registerUser = async (userData: UserRegistrationData): Promise<AuthResult> => {
  try {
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
      user: authData.user,
      session: authData.session
    };
  } catch (error) {
    console.error('Registration error:', error);
    return {
      success: false,
      error: 'An unexpected error occurred during registration'
    };
  }
};

/**
 * Authenticate user login
 */
export const loginUser = async (email: string, password: string): Promise<AuthResult> => {
  try {
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password
    });

    if (error || !data.user) {
      return {
        success: false,
        error: error?.message || 'Login failed'
      };
    }

    return {
      success: true,
      user: data.user,
      session: data.session
    };
  } catch (error) {
    console.error('Login error:', error);
    return {
      success: false,
      error: 'An unexpected error occurred during login'
    };
  }
};

/**
 * Refresh user session token
 */
export const refreshUserSession = async (refreshToken: string): Promise<AuthResult> => {
  try {
    const { data, error } = await supabase.auth.refreshSession({
      refresh_token: refreshToken
    });

    if (error || !data.session) {
      return {
        success: false,
        error: error?.message || 'Session refresh failed'
      };
    }

    return {
      success: true,
      user: data.user,
      session: data.session
    };
  } catch (error) {
    console.error('Session refresh error:', error);
    return {
      success: false,
      error: 'An unexpected error occurred during session refresh'
    };
  }
};

/**
 * Sign out user
 */
export const signOutUser = async (accessToken: string): Promise<AuthResult> => {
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
    console.error('Sign out error:', error);
    return {
      success: false,
      error: 'An unexpected error occurred during sign out'
    };
  }
};

/**
 * Get user profile by ID
 */
export const getUserProfile = async (userId: string): Promise<User | null> => {
  try {
    const { data, error } = await supabase
      .from('user_profiles')
      .select('*')
      .eq('id', userId)
      .single();

    if (error || !data) {
      console.error('Error fetching user profile:', error);
      return null;
    }

    return {
      id: data.id,
      email: '', // Email comes from auth.users, not user_profiles
      fullName: data.full_name,
      avatarUrl: data.avatar_url,
      userType: data.user_type,
      bio: data.bio,
      createdAt: new Date(data.created_at),
      updatedAt: new Date(data.updated_at)
    };
  } catch (error) {
    console.error('Error fetching user profile:', error);
    return null;
  }
};

/**
 * Update user profile
 */
export const updateUserProfile = async (
  userId: string,
  updates: Partial<Pick<User, 'fullName' | 'avatarUrl' | 'userType' | 'bio'>>
): Promise<boolean> => {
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
      return false;
    }

    return true;
  } catch (error) {
    console.error('Error updating user profile:', error);
    return false;
  }
};

/**
 * Validate password strength
 */
export const validatePassword = (password: string): { valid: boolean; errors: string[] } => {
  const errors: string[] = [];

  if (password.length < 8) {
    errors.push('Password must be at least 8 characters long');
  }

  if (!/[A-Z]/.test(password)) {
    errors.push('Password must contain at least one uppercase letter');
  }

  if (!/[a-z]/.test(password)) {
    errors.push('Password must contain at least one lowercase letter');
  }

  if (!/\d/.test(password)) {
    errors.push('Password must contain at least one number');
  }

  return {
    valid: errors.length === 0,
    errors
  };
};

/**
 * Validate email format
 */
export const validateEmail = (email: string): boolean => {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
};