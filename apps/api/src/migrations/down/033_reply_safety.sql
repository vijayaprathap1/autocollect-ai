DROP INDEX IF EXISTS idx_replies_needs_review;
ALTER TABLE replies
  DROP COLUMN IF EXISTS review_reason,
  DROP COLUMN IF EXISTS needs_review,
  DROP COLUMN IF EXISTS confidence;
UPDATE replies SET classification = 'junk' WHERE classification = 'paid_claim';
ALTER TABLE replies DROP CONSTRAINT IF EXISTS replies_classification_check;
ALTER TABLE replies
  ADD CONSTRAINT replies_classification_check
  CHECK (classification IN ('dispute','promise','question','junk'));
