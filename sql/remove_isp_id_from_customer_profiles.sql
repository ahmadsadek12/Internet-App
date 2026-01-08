-- Migration: Remove isp_id from customer_profiles table
-- This column was removed as customers are now linked to ISPs through subscriptions -> bundles -> isps

-- Remove foreign key constraint if it exists
ALTER TABLE customer_profiles 
DROP FOREIGN KEY IF EXISTS fk_customer_isp;

-- Remove index if it exists
DROP INDEX IF EXISTS idx_customer_profiles_isp_id ON customer_profiles;

-- Remove the isp_id column
ALTER TABLE customer_profiles 
DROP COLUMN IF EXISTS isp_id;
