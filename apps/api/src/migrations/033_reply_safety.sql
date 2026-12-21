-- Reply safety: a "paid_claim" label (customer says they already paid) and a
-- human-review flag so low-confidence / ambiguous AI classifications never
-- pause, snooze or silence an invoice on their own.

-- Drop the original inline CHECK on replies.classification whatever its name.
DO $$
DECLARE c record;
BEGIN
  FOR c IN
    SELECT con.conname
      FROM pg_constraint con
     WHERE con.conrelid = 'replies'::regclass
       AND con.contype = 'c'
       AND pg_get_constraintdef(con.oid) ILIKE '%classification%'
  LOOP
    EXECUTE format('ALTER TABLE replies DROP CONSTRAINT %I', c.conname);
  END LOOP;
END $$;

ALTER TABLE replies
  ADD CONSTRAINT replies_classification_check
  CHECK (classification IN ('dispute','promise','question','paid_claim','junk'));

ALTER TABLE replies
  ADD COLUMN IF NOT EXISTS confidence REAL,
  ADD COLUMN IF NOT EXISTS needs_review BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS review_reason TEXT;

CREATE INDEX IF NOT EXISTS idx_replies_needs_review
  ON replies (tenant_id, created_at DESC) WHERE needs_review AND NOT resolved;
