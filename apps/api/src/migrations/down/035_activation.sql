ALTER TABLE tenants
  DROP COLUMN IF EXISTS activation_nudge_2_at,
  DROP COLUMN IF EXISTS activation_nudge_1_at,
  DROP COLUMN IF EXISTS first_payment_at,
  DROP COLUMN IF EXISTS activated_at,
  DROP COLUMN IF EXISTS signup_tracked_at;
