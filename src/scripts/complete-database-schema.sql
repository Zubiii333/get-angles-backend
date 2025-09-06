-- Complete Database Schema for Crowdfunding Backend API
-- This script creates all necessary tables for the crowdfunding platform
-- Run this in your Supabase SQL Editor

-- =====================================================
-- USERS TABLE (if not using Supabase Auth)
-- =====================================================
-- Note: If using Supabase Auth, user data is stored in auth.users
-- This table can be used for additional user profile data

CREATE TABLE IF NOT EXISTS public.user_profiles (
    id UUID REFERENCES auth.users(id) PRIMARY KEY,
    full_name TEXT,
    avatar_url TEXT,
    user_type VARCHAR(20) CHECK (user_type IN ('creator', 'funder', 'both')) DEFAULT 'both',
    bio TEXT,
    website_url TEXT,
    location TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =====================================================
-- PROJECTS TABLE
-- =====================================================

CREATE TABLE IF NOT EXISTS public.projects (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    creator_id UUID REFERENCES auth.users(id) NOT NULL,
    title VARCHAR(200) NOT NULL,
    description TEXT NOT NULL,
    short_description VARCHAR(500),
    goal_amount DECIMAL(12,2) NOT NULL CHECK (goal_amount > 0),
    current_amount DECIMAL(12,2) DEFAULT 0 CHECK (current_amount >= 0),
    currency VARCHAR(3) DEFAULT 'USD',
    category VARCHAR(50) NOT NULL,
    status VARCHAR(20) DEFAULT 'draft' CHECK (status IN ('draft', 'active', 'funded', 'expired', 'cancelled')),
    start_date TIMESTAMP WITH TIME ZONE,
    end_date TIMESTAMP WITH TIME ZONE,
    image_url TEXT,
    video_url TEXT,
    tags TEXT[],
    location TEXT,
    rewards JSONB DEFAULT '[]',
    updates JSONB DEFAULT '[]',
    faq JSONB DEFAULT '[]',
    risks TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    
    -- Constraints
    CONSTRAINT valid_date_range CHECK (end_date > start_date),
    CONSTRAINT valid_current_amount CHECK (current_amount <= goal_amount * 1.5) -- Allow 150% funding
);

-- =====================================================
-- FUNDING TABLE
-- =====================================================

CREATE TABLE IF NOT EXISTS public.funding (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    project_id UUID REFERENCES public.projects(id) NOT NULL,
    funder_id UUID REFERENCES auth.users(id) NOT NULL,
    amount DECIMAL(12,2) NOT NULL CHECK (amount > 0),
    currency VARCHAR(3) DEFAULT 'USD',
    payment_status VARCHAR(20) DEFAULT 'pending' CHECK (payment_status IN ('pending', 'completed', 'failed', 'refunded')),
    payment_method VARCHAR(50),
    transaction_id VARCHAR(100),
    reward_tier JSONB,
    anonymous BOOLEAN DEFAULT FALSE,
    message TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =====================================================
-- NOTIFICATIONS TABLE
-- =====================================================

CREATE TABLE IF NOT EXISTS public.notifications (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id UUID REFERENCES auth.users(id) NOT NULL,
    type VARCHAR(50) NOT NULL CHECK (type IN (
        'funding_received',
        'goal_reached', 
        'project_funded',
        'project_expired',
        'milestone_reached',
        'project_update',
        'system_announcement'
    )),
    title VARCHAR(200) NOT NULL,
    message TEXT NOT NULL,
    read BOOLEAN DEFAULT FALSE,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- =====================================================
-- INDEXES FOR PERFORMANCE
-- =====================================================

-- User Profiles indexes
CREATE INDEX IF NOT EXISTS idx_user_profiles_user_type ON public.user_profiles(user_type);
CREATE INDEX IF NOT EXISTS idx_user_profiles_created_at ON public.user_profiles(created_at);

-- Projects indexes
CREATE INDEX IF NOT EXISTS idx_projects_creator_id ON public.projects(creator_id);
CREATE INDEX IF NOT EXISTS idx_projects_status ON public.projects(status);
CREATE INDEX IF NOT EXISTS idx_projects_category ON public.projects(category);
CREATE INDEX IF NOT EXISTS idx_projects_created_at ON public.projects(created_at);
CREATE INDEX IF NOT EXISTS idx_projects_end_date ON public.projects(end_date);
CREATE INDEX IF NOT EXISTS idx_projects_goal_amount ON public.projects(goal_amount);
CREATE INDEX IF NOT EXISTS idx_projects_current_amount ON public.projects(current_amount);
CREATE INDEX IF NOT EXISTS idx_projects_status_end_date ON public.projects(status, end_date);

-- Funding indexes
CREATE INDEX IF NOT EXISTS idx_funding_project_id ON public.funding(project_id);
CREATE INDEX IF NOT EXISTS idx_funding_funder_id ON public.funding(funder_id);
CREATE INDEX IF NOT EXISTS idx_funding_payment_status ON public.funding(payment_status);
CREATE INDEX IF NOT EXISTS idx_funding_created_at ON public.funding(created_at);
CREATE INDEX IF NOT EXISTS idx_funding_amount ON public.funding(amount);
CREATE INDEX IF NOT EXISTS idx_funding_project_status ON public.funding(project_id, payment_status);

-- Notifications indexes
CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON public.notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_created_at ON public.notifications(created_at);
CREATE INDEX IF NOT EXISTS idx_notifications_user_read ON public.notifications(user_id, read);
CREATE INDEX IF NOT EXISTS idx_notifications_type ON public.notifications(type);

-- =====================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- =====================================================

-- Enable RLS on all tables
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.funding ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- User Profiles Policies
CREATE POLICY "Users can view all profiles" ON public.user_profiles
    FOR SELECT USING (true);

CREATE POLICY "Users can update own profile" ON public.user_profiles
    FOR UPDATE USING (auth.uid() = id);

CREATE POLICY "Users can insert own profile" ON public.user_profiles
    FOR INSERT WITH CHECK (auth.uid() = id);

-- Projects Policies
CREATE POLICY "Anyone can view active projects" ON public.projects
    FOR SELECT USING (status = 'active' OR status = 'funded' OR auth.uid() = creator_id);

CREATE POLICY "Creators can manage own projects" ON public.projects
    FOR ALL USING (auth.uid() = creator_id);

CREATE POLICY "Service role can manage all projects" ON public.projects
    FOR ALL USING (auth.role() = 'service_role');

-- Funding Policies
CREATE POLICY "Users can view own funding" ON public.funding
    FOR SELECT USING (auth.uid() = funder_id OR auth.uid() = (SELECT creator_id FROM projects WHERE id = project_id));

CREATE POLICY "Users can create funding" ON public.funding
    FOR INSERT WITH CHECK (auth.uid() = funder_id);

CREATE POLICY "Service role can manage all funding" ON public.funding
    FOR ALL USING (auth.role() = 'service_role');

-- Notifications Policies
CREATE POLICY "Users can view own notifications" ON public.notifications
    FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can update own notifications" ON public.notifications
    FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own notifications" ON public.notifications
    FOR DELETE USING (auth.uid() = user_id);

CREATE POLICY "System can insert notifications" ON public.notifications
    FOR INSERT WITH CHECK (true);

-- =====================================================
-- GRANT PERMISSIONS
-- =====================================================

-- Grant permissions to authenticated users
GRANT SELECT, INSERT, UPDATE ON public.user_profiles TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.projects TO authenticated;
GRANT SELECT, INSERT ON public.funding TO authenticated;
GRANT SELECT, UPDATE, DELETE ON public.notifications TO authenticated;

-- Grant full permissions to service role
GRANT ALL ON public.user_profiles TO service_role;
GRANT ALL ON public.projects TO service_role;
GRANT ALL ON public.funding TO service_role;
GRANT ALL ON public.notifications TO service_role;

-- =====================================================
-- FUNCTIONS AND TRIGGERS
-- =====================================================

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Triggers for updated_at
CREATE TRIGGER update_user_profiles_updated_at BEFORE UPDATE ON public.user_profiles
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_projects_updated_at BEFORE UPDATE ON public.projects
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_funding_updated_at BEFORE UPDATE ON public.funding
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Function to update project current_amount when funding is added
CREATE OR REPLACE FUNCTION update_project_funding()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.payment_status = 'completed' THEN
        UPDATE public.projects 
        SET current_amount = current_amount + NEW.amount
        WHERE id = NEW.project_id;
    END IF;
    
    -- If payment was completed but now failed/refunded, subtract the amount
    IF OLD.payment_status = 'completed' AND NEW.payment_status IN ('failed', 'refunded') THEN
        UPDATE public.projects 
        SET current_amount = current_amount - OLD.amount
        WHERE id = NEW.project_id;
    END IF;
    
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Trigger for funding updates
CREATE TRIGGER update_project_funding_trigger 
    AFTER INSERT OR UPDATE ON public.funding
    FOR EACH ROW EXECUTE FUNCTION update_project_funding();

-- =====================================================
-- COMMENTS FOR DOCUMENTATION
-- =====================================================

-- Table comments
COMMENT ON TABLE public.user_profiles IS 'Extended user profile information';
COMMENT ON TABLE public.projects IS 'Crowdfunding projects';
COMMENT ON TABLE public.funding IS 'Funding contributions to projects';
COMMENT ON TABLE public.notifications IS 'User notifications';

-- Column comments for projects
COMMENT ON COLUMN public.projects.goal_amount IS 'Target funding amount';
COMMENT ON COLUMN public.projects.current_amount IS 'Current funded amount';
COMMENT ON COLUMN public.projects.status IS 'Project status (draft, active, funded, expired, cancelled)';
COMMENT ON COLUMN public.projects.rewards IS 'JSON array of reward tiers';
COMMENT ON COLUMN public.projects.updates IS 'JSON array of project updates';

-- Column comments for funding
COMMENT ON COLUMN public.funding.payment_status IS 'Status of the payment (pending, completed, failed, refunded)';
COMMENT ON COLUMN public.funding.reward_tier IS 'Selected reward tier information';
COMMENT ON COLUMN public.funding.anonymous IS 'Whether the funding should be anonymous';

-- Column comments for notifications
COMMENT ON COLUMN public.notifications.type IS 'Type of notification';
COMMENT ON COLUMN public.notifications.metadata IS 'Additional notification data (project info, amounts, etc.)';

-- =====================================================
-- SAMPLE DATA (OPTIONAL - REMOVE IN PRODUCTION)
-- =====================================================

-- Uncomment the following to insert sample data for testing
/*
-- Sample user profiles (requires existing auth.users)
INSERT INTO public.user_profiles (id, full_name, user_type, bio) VALUES
    ('00000000-0000-0000-0000-000000000001', 'John Creator', 'creator', 'Passionate about innovative projects'),
    ('00000000-0000-0000-0000-000000000002', 'Jane Funder', 'funder', 'Supporting great ideas');

-- Sample projects
INSERT INTO public.projects (id, creator_id, title, description, goal_amount, category, status) VALUES
    ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', 'Amazing Tech Gadget', 'Revolutionary new gadget that will change everything', 10000.00, 'technology', 'active'),
    ('10000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000001', 'Art Installation', 'Beautiful public art installation for the community', 5000.00, 'art', 'active');
*/

-- =====================================================
-- COMPLETION MESSAGE
-- =====================================================

DO $$
BEGIN
    RAISE NOTICE 'Database schema setup completed successfully!';
    RAISE NOTICE 'Tables created: user_profiles, projects, funding, notifications';
    RAISE NOTICE 'Indexes, RLS policies, and triggers have been set up';
    RAISE NOTICE 'Your crowdfunding backend is ready to use!';
END $$;