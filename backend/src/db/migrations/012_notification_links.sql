-- Deep-link every in-app notification to what it is about.
-- Old rows keep '' (rendered as plain text, same as before).
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS link TEXT NOT NULL DEFAULT '';
