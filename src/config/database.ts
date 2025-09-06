import { supabaseAdmin } from './supabase';

/**
 * Database schema definitions and setup utilities
 * These SQL statements define the database structure for the crowdfunding platform
 */

// SQL for creating user_profiles table (extends Supabase Auth)
export const createUserProfilesTable = `
  CREATE TABLE IF NOT EXISTS user_profiles (
    id UUID REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
    full_name TEXT,
    avatar_url TEXT,
    user_type TEXT CHECK (user_type IN ('creator', 'funder', 'both')) DEFAULT 'both',
    bio TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
  );

  -- Create indexes for better query performance
  CREATE INDEX IF NOT EXISTS idx_user_profiles_user_type ON user_profiles(user_type);
  CREATE INDEX IF NOT EXISTS idx_user_profiles_created_at ON user_profiles(created_at);

  -- Enable Row Level Security
  ALTER TABLE user_profiles ENABLE ROW LEVEL SECURITY;

  -- Create policies for user_profiles
  CREATE POLICY IF NOT EXISTS "Users can view their own profile" ON user_profiles
    FOR SELECT USING (auth.uid() = id);

  CREATE POLICY IF NOT EXISTS "Users can update their own profile" ON user_profiles
    FOR UPDATE USING (auth.uid() = id);

  CREATE POLICY IF NOT EXISTS "Users can insert their own profile" ON user_profiles
    FOR INSERT WITH CHECK (auth.uid() = id);

  -- Create trigger for updated_at
  CREATE OR REPLACE FUNCTION update_updated_at_column()
  RETURNS TRIGGER AS $$
  BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
  END;
  $$ language 'plpgsql';

  CREATE TRIGGER IF NOT EXISTS update_user_profiles_updated_at
    BEFORE UPDATE ON user_profiles
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
`;

// SQL for creating projects table
export const createProjectsTable = `
  CREATE TABLE IF NOT EXISTS projects (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    creator_id UUID REFERENCES user_profiles(id) ON DELETE CASCADE NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    goal_amount DECIMAL(10,2) NOT NULL CHECK (goal_amount > 0),
    current_funding DECIMAL(10,2) DEFAULT 0 CHECK (current_funding >= 0),
    backer_count INTEGER DEFAULT 0 CHECK (backer_count >= 0),
    category TEXT,
    deadline DATE NOT NULL,
    status TEXT CHECK (status IN ('active', 'funded', 'expired', 'cancelled')) DEFAULT 'active',
    image_urls TEXT[] DEFAULT '{}',
    video_url TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
  );

  -- Create indexes for better query performance
  CREATE INDEX IF NOT EXISTS idx_projects_creator_id ON projects(creator_id);
  CREATE INDEX IF NOT EXISTS idx_projects_status ON projects(status);
  CREATE INDEX IF NOT EXISTS idx_projects_category ON projects(category);
  CREATE INDEX IF NOT EXISTS idx_projects_deadline ON projects(deadline);
  CREATE INDEX IF NOT EXISTS idx_projects_created_at ON projects(created_at);
  CREATE INDEX IF NOT EXISTS idx_projects_current_funding ON projects(current_funding);

  -- Enable Row Level Security
  ALTER TABLE projects ENABLE ROW LEVEL SECURITY;

  -- Create policies for projects
  CREATE POLICY IF NOT EXISTS "Anyone can view active projects" ON projects
    FOR SELECT USING (status = 'active' OR auth.uid() = creator_id);

  CREATE POLICY IF NOT EXISTS "Creators can insert their own projects" ON projects
    FOR INSERT WITH CHECK (auth.uid() = creator_id);

  CREATE POLICY IF NOT EXISTS "Creators can update their own projects" ON projects
    FOR UPDATE USING (auth.uid() = creator_id);

  CREATE POLICY IF NOT EXISTS "Creators can delete their own projects" ON projects
    FOR DELETE USING (auth.uid() = creator_id);

  -- Create trigger for updated_at
  CREATE TRIGGER IF NOT EXISTS update_projects_updated_at
    BEFORE UPDATE ON projects
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
`;

// SQL for creating funding table
export const createFundingTable = `
  CREATE TABLE IF NOT EXISTS funding (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    project_id UUID REFERENCES projects(id) ON DELETE CASCADE NOT NULL,
    funder_id UUID REFERENCES user_profiles(id) ON DELETE CASCADE NOT NULL,
    amount DECIMAL(10,2) NOT NULL CHECK (amount > 0),
    payment_status TEXT CHECK (payment_status IN ('pending', 'completed', 'failed')) DEFAULT 'pending',
    transaction_id TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
  );

  -- Create indexes for better query performance
  CREATE INDEX IF NOT EXISTS idx_funding_project_id ON funding(project_id);
  CREATE INDEX IF NOT EXISTS idx_funding_funder_id ON funding(funder_id);
  CREATE INDEX IF NOT EXISTS idx_funding_payment_status ON funding(payment_status);
  CREATE INDEX IF NOT EXISTS idx_funding_created_at ON funding(created_at);
  CREATE INDEX IF NOT EXISTS idx_funding_transaction_id ON funding(transaction_id);

  -- Enable Row Level Security
  ALTER TABLE funding ENABLE ROW LEVEL SECURITY;

  -- Create policies for funding
  CREATE POLICY IF NOT EXISTS "Users can view their own funding records" ON funding
    FOR SELECT USING (auth.uid() = funder_id);

  CREATE POLICY IF NOT EXISTS "Project creators can view funding for their projects" ON funding
    FOR SELECT USING (
      EXISTS (
        SELECT 1 FROM projects 
        WHERE projects.id = funding.project_id 
        AND projects.creator_id = auth.uid()
      )
    );

  CREATE POLICY IF NOT EXISTS "Users can insert their own funding records" ON funding
    FOR INSERT WITH CHECK (auth.uid() = funder_id);

  CREATE POLICY IF NOT EXISTS "Users can update their own funding records" ON funding
    FOR UPDATE USING (auth.uid() = funder_id);
`;

// SQL for creating notifications table
export const createNotificationsTable = `
  CREATE TABLE IF NOT EXISTS notifications (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id UUID REFERENCES user_profiles(id) ON DELETE CASCADE NOT NULL,
    type TEXT NOT NULL,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    read BOOLEAN DEFAULT FALSE,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
  );

  -- Create indexes for better query performance
  CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON notifications(user_id);
  CREATE INDEX IF NOT EXISTS idx_notifications_read ON notifications(read);
  CREATE INDEX IF NOT EXISTS idx_notifications_type ON notifications(type);
  CREATE INDEX IF NOT EXISTS idx_notifications_created_at ON notifications(created_at);

  -- Enable Row Level Security
  ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;

  -- Create policies for notifications
  CREATE POLICY IF NOT EXISTS "Users can view their own notifications" ON notifications
    FOR SELECT USING (auth.uid() = user_id);

  CREATE POLICY IF NOT EXISTS "Users can update their own notifications" ON notifications
    FOR UPDATE USING (auth.uid() = user_id);

  CREATE POLICY IF NOT EXISTS "System can insert notifications for users" ON notifications
    FOR INSERT WITH CHECK (true);
`;

/**
 * Function to initialize all database tables
 */
export async function initializeDatabase(): Promise<void> {
  try {
    console.log('Initializing database schema...');

    // Execute schema creation in order (respecting foreign key dependencies)
    await supabaseAdmin.rpc('exec_sql', { sql: createUserProfilesTable });
    console.log('✓ User profiles table created/verified');

    await supabaseAdmin.rpc('exec_sql', { sql: createProjectsTable });
    console.log('✓ Projects table created/verified');

    await supabaseAdmin.rpc('exec_sql', { sql: createFundingTable });
    console.log('✓ Funding table created/verified');

    await supabaseAdmin.rpc('exec_sql', { sql: createNotificationsTable });
    console.log('✓ Notifications table created/verified');

    console.log('Database schema initialization completed successfully!');
  } catch (error) {
    console.error('Error initializing database schema:', error);
    throw error;
  }
}

/**
 * Function to check database connection
 */
export async function checkDatabaseConnection(): Promise<boolean> {
  try {
    const { error } = await supabaseAdmin
      .from('user_profiles')
      .select('count')
      .limit(1);

    if (error) {
      console.error('Database connection check failed:', error);
      return false;
    }

    console.log('✓ Database connection successful');
    return true;
  } catch (error) {
    console.error('Database connection check failed:', error);
    return false;
  }
}