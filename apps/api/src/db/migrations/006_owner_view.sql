-- An owner follows the work rather than reporting it, unless they say they are running it themselves.
ALTER TABLE houses ADD COLUMN self_run boolean NOT NULL DEFAULT false
--;;
-- Owners without a contractor who already report the work keep doing so.
UPDATE houses h SET self_run = true
FROM house_members o
WHERE o.house_id = h.id AND o.role = 'OWNER' AND o.removed_at IS NULL AND NOT h.for_client
  AND NOT EXISTS (SELECT 1 FROM house_members c WHERE c.house_id = h.id AND c.role = 'CONTRACTOR' AND c.removed_at IS NULL)
  AND (EXISTS (SELECT 1 FROM tasks t WHERE t.house_id = h.id AND t.done_by = o.user_id)
    OR EXISTS (SELECT 1 FROM updates u WHERE u.house_id = h.id AND u.author_id = o.user_id))
--;;
-- When the inspector answered. Unknown for answers given before this.
ALTER TABLE tasks ADD COLUMN checked_at timestamptz
