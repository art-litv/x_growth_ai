-- Add view_count column to post_queue table
ALTER TABLE post_queue ADD COLUMN IF NOT EXISTS view_count integer DEFAULT 0;
