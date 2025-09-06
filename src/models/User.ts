/**
 * User model interfaces and types for the crowdfunding platform
 */

export type UserType = 'creator' | 'funder' | 'both';

export interface User {
  id: string;
  email: string;
  fullName?: string | undefined;
  avatarUrl?: string | undefined;
  userType: UserType;
  bio?: string | undefined;
  createdAt: Date;
  updatedAt: Date;
}

export interface UserProfile {
  id: string;
  full_name?: string | undefined;
  avatar_url?: string | undefined;
  user_type: UserType;
  bio?: string | undefined;
  created_at: string;
  updated_at: string;
}

export interface CreateUserProfileRequest {
  fullName?: string;
  avatarUrl?: string;
  userType?: UserType;
  bio?: string;
}

export interface UpdateUserProfileRequest {
  fullName?: string;
  avatarUrl?: string;
  userType?: UserType;
  bio?: string;
}

export interface UserRegistrationRequest {
  email: string;
  password: string;
  fullName?: string;
  userType?: UserType;
  bio?: string;
}

export interface UserLoginRequest {
  email: string;
  password: string;
}

export interface UserAuthResponse {
  user: User;
  accessToken: string;
  refreshToken: string;
}

export interface UserStats {
  totalProjectsCreated?: number;
  totalProjectsFunded?: number;
  totalAmountFunded?: number;
  totalAmountRaised?: number;
}

/**
 * Utility functions for User model
 */
export class UserModel {
  /**
   * Convert database user profile to User interface
   */
  static fromDatabase(profile: UserProfile, email: string): User {
    return {
      id: profile.id,
      email,
      fullName: profile.full_name || undefined,
      avatarUrl: profile.avatar_url || undefined,
      userType: profile.user_type,
      bio: profile.bio || undefined,
      createdAt: new Date(profile.created_at),
      updatedAt: new Date(profile.updated_at),
    };
  }

  /**
   * Convert User interface to database format
   */
  static toDatabase(user: Partial<User>): Partial<UserProfile> {
    const result: Partial<UserProfile> = {};
    if (user.id) result.id = user.id;
    if (user.fullName !== undefined) result.full_name = user.fullName;
    if (user.avatarUrl !== undefined) result.avatar_url = user.avatarUrl;
    if (user.userType) result.user_type = user.userType;
    if (user.bio !== undefined) result.bio = user.bio;
    return result;
  }

  /**
   * Validate user type
   */
  static isValidUserType(userType: string): userType is UserType {
    return ['creator', 'funder', 'both'].includes(userType);
  }

  /**
   * Check if user can create projects
   */
  static canCreateProjects(userType: UserType): boolean {
    return userType === 'creator' || userType === 'both';
  }

  /**
   * Check if user can fund projects
   */
  static canFundProjects(userType: UserType): boolean {
    return userType === 'funder' || userType === 'both';
  }
}