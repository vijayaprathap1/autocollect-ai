ALTER TABLE tenants
  DROP COLUMN IF EXISTS baseline_dso_set_at,
  DROP COLUMN IF EXISTS baseline_dso_days;
DROP INDEX IF EXISTS idx_invoices_paid_tracked;
DROP TRIGGER IF EXISTS trg_invoices_track_paid ON invoices;
DROP FUNCTION IF EXISTS invoices_track_paid();
ALTER TABLE invoices
  DROP COLUMN IF EXISTS paid_while_tracked,
  DROP COLUMN IF EXISTS paid_at;
