-- Create notifications table for the crowdfunding platform
-- This script should be run in your Supabase SQL editor or database management tool

CREATE TABLE IF NOT EXISTS public.notifications (
    id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
    user_id UUID NOT NULL,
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

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON public.notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_created_at ON public.notifications(created_at);
CREATE INDEX IF NOT EXISTS idx_notifications_user_read ON public.notifications(user_id, read);
CREATE INDEX IF NOT EXISTS idx_notifications_type ON public.notifications(type);

-- Add RLS (Row Level Security) policies
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- Policy: Users can only see their own notifications
CREATE POLICY "Users can view own notifications" ON public.notifications
    FOR SELECT USING (auth.uid() = user_id);

-- Policy: Users can only update their own notifications
CREATE POLICY "Users can update own notifications" ON public.notifications
    FOR UPDATE USING (auth.uid() = user_id);

-- Policy: Users can only delete their own notifications
CREATE POLICY "Users can delete own notifications" ON public.notifications
    FOR DELETE USING (auth.uid() = user_id);

-- Policy: System can insert notifications for any user (for service role)
CREATE POLICY "System can insert notifications" ON public.notifications
    FOR INSERT WITH CHECK (true);

-- Grant necessary permissions
GRANT SELECT, INSERT, UPDATE, DELETE ON public.notifications TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.notifications TO service_role;

-- Add comments for documentation
COMMENT ON TABLE public.notifications IS 'Stores user notifications for the crowdfunding platform';
COMMENT ON COLUMN public.notifications.id IS 'Unique identifier for the notification';
COMMENT ON COLUMN public.notifications.user_id IS 'ID of the user who should receive this notification';
COMMENT ON COLUMN public.notifications.type IS 'Type of notification (funding_received, goal_reached, etc.)';
COMMENT ON COLUMN public.notifications.title IS 'Short title for the notification';
COMMENT ON COLUMN public.notifications.message IS 'Full notification message';
COMMENT ON COLUMN public.notifications.read IS 'Whether the user has read this notification';
COMMENT ON COLUMN public.notifications.metadata IS 'Additional data related to the notification (project info, amounts, etc.)';
COMMENT ON COLUMN public.notifications.created_at IS 'When the notification was created';