-- Firm features (Sprint 4).
--   parent_tenant_id         client workspace created by a Firm-plan workspace; while the
--                            parent is on Firm, the client gets Growth limits at no charge
--   firm_credits_month       first day of the month the firm-covered credits were last granted
--   client_report_enabled    send the monthly "we collected $X for you" report
--   client_report_recipients extra/override recipients (empty = workspace owners and admins)
--   last_client_report_month first day of the last month a report was sent for
ALTER TABLE tenants
  ADD COLUMN IF NOT EXISTS parent_tenant_id UUID REFERENCES tenants(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS firm_credits_month DATE,
  ADD COLUMN IF NOT EXISTS client_report_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS client_report_recipients TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS last_client_report_month DATE;

ALTER TABLE tenants DROP CONSTRAINT IF EXISTS tenants_parent_not_self;
ALTER TABLE tenants ADD CONSTRAINT tenants_parent_not_self CHECK (parent_tenant_id IS NULL OR parent_tenant_id <> id);
ALTER TABLE tenants DROP CONSTRAINT IF EXISTS tenants_report_recipients_max;
ALTER TABLE tenants ADD CONSTRAINT tenants_report_recipients_max CHECK (cardinality(client_report_recipients) <= 10);

CREATE INDEX IF NOT EXISTS tenants_parent_idx ON tenants (parent_tenant_id) WHERE parent_tenant_id IS NOT NULL;
