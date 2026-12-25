DROP INDEX IF EXISTS tenants_parent_idx;
ALTER TABLE tenants
  DROP CONSTRAINT IF EXISTS tenants_report_recipients_max,
  DROP CONSTRAINT IF EXISTS tenants_parent_not_self,
  DROP COLUMN IF EXISTS last_client_report_month,
  DROP COLUMN IF EXISTS client_report_recipients,
  DROP COLUMN IF EXISTS client_report_enabled,
  DROP COLUMN IF EXISTS firm_credits_month,
  DROP COLUMN IF EXISTS parent_tenant_id;
