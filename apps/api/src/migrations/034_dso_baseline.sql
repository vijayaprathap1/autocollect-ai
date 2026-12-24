-- "Paid faster" tracking: a real paid timestamp on invoices and a per-workspace
-- baseline (average days-to-pay before AutoCollect) to measure improvement.

ALTER TABLE invoices
  ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ,
  -- TRUE only when AutoCollect saw the invoice open and it later became paid,
  -- so historical invoices imported as already-paid don't count as our result.
  ADD COLUMN IF NOT EXISTS paid_while_tracked BOOLEAN NOT NULL DEFAULT FALSE;

-- Best available history for rows paid before this migration.
UPDATE invoices SET paid_at = updated_at WHERE status = 'paid' AND paid_at IS NULL;

CREATE OR REPLACE FUNCTION invoices_track_paid() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status = 'paid' THEN
    IF TG_OP = 'INSERT' THEN
      NEW.paid_at := COALESCE(NEW.paid_at, now());
    ELSIF OLD.status IS DISTINCT FROM 'paid' THEN
      IF NEW.paid_at IS NOT DISTINCT FROM OLD.paid_at THEN
        NEW.paid_at := now();
      END IF;
      NEW.paid_while_tracked := OLD.status IN ('open', 'paused');
    END IF;
  ELSIF TG_OP = 'UPDATE' AND OLD.status = 'paid' THEN
    -- Reopened: the old payment no longer counts.
    NEW.paid_at := NULL;
    NEW.paid_while_tracked := FALSE;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_invoices_track_paid ON invoices;
CREATE TRIGGER trg_invoices_track_paid
  BEFORE INSERT OR UPDATE OF status ON invoices
  FOR EACH ROW EXECUTE FUNCTION invoices_track_paid();

CREATE INDEX IF NOT EXISTS idx_invoices_paid_tracked
  ON invoices (tenant_id, paid_at) WHERE status = 'paid' AND paid_while_tracked;

ALTER TABLE tenants
  ADD COLUMN IF NOT EXISTS baseline_dso_days INT CHECK (baseline_dso_days BETWEEN 1 AND 365),
  ADD COLUMN IF NOT EXISTS baseline_dso_set_at TIMESTAMPTZ;
