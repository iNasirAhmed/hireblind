-- V14: Replace word-based candidate aliases ("Candidate Amber Falcon", "Candidate-3F9A21BC")
-- with neutral reference codes ("Candidate 7F3K9Q"). Existing rows get a code derived from
-- their id so the change is deterministic; new rows get a random code from the application.

UPDATE submissions
SET candidate_label = 'Candidate ' || upper(substr(replace(id::text, '-', ''), 1, 6));
