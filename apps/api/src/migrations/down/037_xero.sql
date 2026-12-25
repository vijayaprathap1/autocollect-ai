DROP TABLE IF EXISTS xero_writebacks;
ALTER TABLE invoices DROP COLUMN IF EXISTS display_number;
DELETE FROM oauth_states WHERE provider = 'xero';
ALTER TABLE oauth_states DROP CONSTRAINT IF EXISTS oauth_states_provider_check;
ALTER TABLE oauth_states ADD CONSTRAINT oauth_states_provider_check CHECK (provider IN ('stripe', 'qbo', 'google', 'stripe_login'));
-- Rows with source 'xero' must be removed or re-sourced before the constraints can be narrowed again.
ALTER TABLE payments DROP CONSTRAINT IF EXISTS payments_source_check;
ALTER TABLE payments ADD CONSTRAINT payments_source_check CHECK (source IN ('stripe', 'qbo', 'csv', 'manual'));
ALTER TABLE invoices DROP CONSTRAINT IF EXISTS invoices_source_check;
ALTER TABLE invoices ADD CONSTRAINT invoices_source_check CHECK (source IN ('stripe', 'csv', 'qbo'));
ALTER TABLE customers DROP CONSTRAINT IF EXISTS customers_source_check;
ALTER TABLE customers ADD CONSTRAINT customers_source_check CHECK (source IN ('stripe', 'csv', 'qbo'));
ALTER TABLE integrations DROP CONSTRAINT IF EXISTS integrations_source_check;
ALTER TABLE integrations ADD CONSTRAINT integrations_source_check CHECK (source IN ('stripe', 'qbo', 'csv'));
