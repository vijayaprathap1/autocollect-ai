-- Xero integration (Sprint 5): allow 'xero' as a source/provider and track
-- payment write-backs (a payment AutoCollect collected, recorded in Xero).
ALTER TABLE integrations DROP CONSTRAINT IF EXISTS integrations_source_check;
ALTER TABLE integrations ADD CONSTRAINT integrations_source_check CHECK (source IN ('stripe', 'qbo', 'csv', 'xero'));
ALTER TABLE customers DROP CONSTRAINT IF EXISTS customers_source_check;
ALTER TABLE customers ADD CONSTRAINT customers_source_check CHECK (source IN ('stripe', 'csv', 'qbo', 'xero'));
ALTER TABLE invoices DROP CONSTRAINT IF EXISTS invoices_source_check;
ALTER TABLE invoices ADD CONSTRAINT invoices_source_check CHECK (source IN ('stripe', 'csv', 'qbo', 'xero'));
ALTER TABLE payments DROP CONSTRAINT IF EXISTS payments_source_check;
ALTER TABLE payments ADD CONSTRAINT payments_source_check CHECK (source IN ('stripe', 'qbo', 'csv', 'manual', 'xero'));
ALTER TABLE oauth_states DROP CONSTRAINT IF EXISTS oauth_states_provider_check;
ALTER TABLE oauth_states ADD CONSTRAINT oauth_states_provider_check
  CHECK (provider IN ('stripe', 'qbo', 'google', 'stripe_login', 'xero'));

-- Human invoice number when the provider's id is not one (Xero ids are GUIDs).
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS display_number TEXT;

CREATE TABLE IF NOT EXISTS xero_writebacks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  invoice_id UUID NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  amount BIGINT NOT NULL CHECK (amount > 0),
  paid_on DATE NOT NULL,
  reference TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'done', 'failed', 'skipped')),
  attempts INT NOT NULL DEFAULT 0,
  last_error TEXT,
  xero_payment_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, invoice_id)
);
CREATE INDEX IF NOT EXISTS xero_writebacks_pending_idx ON xero_writebacks (tenant_id) WHERE status = 'pending';

ALTER TABLE xero_writebacks ENABLE ROW LEVEL SECURITY;
ALTER TABLE xero_writebacks FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS xero_writebacks_tenant ON xero_writebacks;
CREATE POLICY xero_writebacks_tenant ON xero_writebacks FOR ALL
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid)
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid);
