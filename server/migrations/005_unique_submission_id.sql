-- One lead per form submission. Copies that already exist keep their row, notes and owner;
-- only their submission_id is cleared, because the index cannot be built while ids repeat.
-- Blank ids are cleared too, as they do not identify a submission.
UPDATE leads SET submission_id = NULL
WHERE submission_id = ''
   OR id NOT IN (SELECT MIN(id) FROM leads WHERE submission_id IS NOT NULL GROUP BY submission_id);

CREATE UNIQUE INDEX leads_submission_id ON leads (submission_id);
