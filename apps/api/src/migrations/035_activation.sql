-- Activation milestones and nudge bookkeeping.
--   activated_at      first reminder actually sent
--   first_payment_at  first invoice paid while AutoCollect was chasing it
--   activation_nudge_{1,2}_at  when the 24 h / 72 h "send your first reminder" emails went out
--   signup_tracked_at  when the "signup" product event was emitted
ALTER TABLE tenants
  ADD COLUMN IF NOT EXISTS signup_tracked_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS activated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS first_payment_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS activation_nudge_1_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS activation_nudge_2_at TIMESTAMPTZ;

-- Backfill silently, so a deploy never emits historic milestones or nudges
-- workspaces that are already sending.
UPDATE tenants SET signup_tracked_at = now() WHERE signup_tracked_at IS NULL;

UPDATE tenants t
   SET activated_at = s.first_sent
  FROM (SELECT tenant_id, min(sent_at) AS first_sent
          FROM messages
         WHERE sent_at IS NOT NULL AND status IN ('sent','delivered','opened','clicked')
         GROUP BY tenant_id) s
 WHERE s.tenant_id = t.id AND t.activated_at IS NULL;

UPDATE tenants t
   SET first_payment_at = p.first_paid
  FROM (SELECT tenant_id, min(paid_at) AS first_paid
          FROM invoices
         WHERE paid_while_tracked AND paid_at IS NOT NULL
         GROUP BY tenant_id) p
 WHERE p.tenant_id = t.id AND t.first_payment_at IS NULL;
