-- Add equity_offered column to projects table
-- This column stores the percentage of equity offered for the target funding amount

-- Add the column if it doesn't exist
ALTER TABLE projects 
ADD COLUMN IF NOT EXISTS equity_offered DECIMAL(5,2) DEFAULT NULL;

-- Update existing projects with a default equity value (15% for demo purposes)
-- In a real application, this should be set by project creators
UPDATE projects 
SET equity_offered = 15.0 
WHERE equity_offered IS NULL 
  AND status = 'active';

-- Add a comment to the column for documentation
COMMENT ON COLUMN projects.equity_offered IS 'Percentage of equity offered for the goal amount';
