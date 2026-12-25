import type { FastifyInstance } from "fastify";
import { requireTenant } from "../../plugins/tenant.js";

/**
 * Activation checklist for the dashboard. Each step is derived from real data,
 * so it can't drift from what the workspace has actually done:
 *   source → sequence → first reminder → first payment.
 */
export async function onboardingRoutes(app: FastifyInstance) {
  app.get("/onboarding", { preHandler: requireTenant() }, async (req) => {
    const tenantId = req.user.tenantId!;
    const r = await req.db.query<{
      invoice_count: number;
      unapproved: number;
      total_templates: number;
      workflow_enabled: boolean;
      first_sent: boolean;
      first_paid: boolean;
    }>(
      `SELECT (SELECT count(*) FROM invoices i WHERE i.tenant_id = $1)::int AS invoice_count,
              (SELECT count(*) FILTER (WHERE NOT approved) FROM templates tp WHERE tp.tenant_id = $1)::int AS unapproved,
              (SELECT count(*) FROM templates tp WHERE tp.tenant_id = $1)::int AS total_templates,
              COALESCE((SELECT bool_or(w.enabled) FROM workflows w WHERE w.tenant_id = $1), FALSE) AS workflow_enabled,
              EXISTS (SELECT 1 FROM messages m WHERE m.tenant_id = $1 AND m.sent_at IS NOT NULL
                        AND m.status IN ('sent','delivered','opened','clicked')) AS first_sent,
              EXISTS (SELECT 1 FROM invoices i WHERE i.tenant_id = $1 AND i.paid_while_tracked) AS first_paid`,
      [tenantId],
    );
    const s = r.rows[0];
    const steps = [
      { id: "source", done: s.invoice_count > 0 },
      {
        id: "sequence",
        done: s.total_templates > 0 && s.unapproved === 0 && s.workflow_enabled,
      },
      { id: "first_reminder", done: s.first_sent },
      { id: "first_payment", done: s.first_paid },
    ];
    return {
      steps,
      completed: steps.filter((x) => x.done).length,
      total: steps.length,
      detail: {
        invoiceCount: s.invoice_count,
        unapprovedTemplates: s.unapproved,
        workflowEnabled: s.workflow_enabled,
      },
    };
  });
}
