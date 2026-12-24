-- 003 used `WHERE content IS NOT NULL`, which matches nothing on a column that was just added.
-- Copy the old text across, leaving notes that already have content alone.
UPDATE notes SET content = body WHERE content IS NULL;
