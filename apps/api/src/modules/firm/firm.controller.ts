import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { requireRole, requireTenant } from "../../plugins/tenant.js";
import { ApiError, badRequest, forbidden } from "../../lib/errors.js";
import { provisionUserAndTenant } from "../../lib/auth.js";
import { servicePool, withServiceTransaction } from "../../lib/db.js";
import {
  FIRM_CLIENT_PLAN,
  FIRM_MAX_CLIENTS,
  PLANS,
  tenantPlan,
} from "../../lib/billing.js";
import {
  buildMonthlyReport,
  grantFirmCredits,
  loadFirmOverview,
  monthBounds,
  parseClientCsv,
  parseMonth,
} from "../../lib/firm.js";

const MAX_CSV_BYTES = 64 * 1024;

export async function firmRoutes(app: FastifyInstance) {
  /** Every workspace the signed-in user belongs to, with headline numbers. */
  app.get(
    "/firm/overview",
    { config: { allowNoTenant: true } },
    async (req) => {
      if (req.user.sessionType !== "tenant")
        throw forbidden("Workspace session required");
      const workspaces = await loadFirmOverview(req.user.userId);
      const current =
        workspaces.find((w) => w.id === req.user.tenantId) ?? null;
      const clientCount = current
        ? workspaces.filter((w) => w.parentTenantId === current.id).length
        : 0;
      let reason: string | null = null;
      if (!current) reason = "Open a workspace first.";
      else if (current.parentTenantId)
        reason =
          "This is a client workspace. Switch to your firm's workspace to add clients.";
      else if (current.plan !== "agency")
        reason = "Adding client workspaces is part of the Firm plan.";
      else if (current.role !== "owner" && current.role !== "admin")
        reason = "Only owners and admins can add clients.";
      return {
        workspaces: workspaces.map((w) => ({
          ...w,
          current: w.id === req.user.tenantId,
        })),
        firm: {
          canAddClients: reason === null,
          reason,
          clientCount,
          clientLimit: FIRM_MAX_CLIENTS,
          clientPlan: FIRM_CLIENT_PLAN,
        },
      };
    },
  );

  /**
   * Create client workspaces in bulk from a CSV (`name[,timezone][,report email]`).
   * Firm plan only. Each client is linked to this workspace, owned by the
   * caller, and gets Growth limits while the firm stays on Firm.
   * `dryRun` validates and returns the parsed rows without creating anything.
   */
  app.post(
    "/firm/clients",
    { preHandler: requireRole("admin"), bodyLimit: MAX_CSV_BYTES + 1024 },
    async (req) => {
      const body = z
        .object({
          csv: z
            .string()
            .min(1, "Paste at least one client")
            .max(MAX_CSV_BYTES),
          dryRun: z.boolean().optional(),
        })
        .parse(req.body ?? {});
      const parentId = req.user.tenantId;
      const parent = await req.db.query<{
        parent_tenant_id: string | null;
        currency: string;
        timezone: string;
        send_hour: number;
        skip_weekends: boolean;
      }>(
        `SELECT parent_tenant_id, currency, timezone, send_hour, skip_weekends FROM tenants WHERE id = $1`,
        [parentId],
      );
      const p = parent.rows[0];
      if (!p) throw forbidden("Workspace not found");
      if (p.parent_tenant_id)
        throw forbidden(
          "Client workspaces cannot add clients of their own",
          "PLAN_GATE",
        );
      const { plan } = await tenantPlan(req.db, parentId);
      if (plan !== "agency")
        throw forbidden(
          "Adding client workspaces is part of the Firm plan",
          "PLAN_GATE",
        );

      // Tenant RLS only exposes the current workspace, so children are counted on the service pool.
      const used = await servicePool.query<{ count: number }>(
        `SELECT count(*)::int AS count FROM tenants WHERE parent_tenant_id = $1 AND status <> 'deleted'`,
        [parentId],
      );
      const room = FIRM_MAX_CLIENTS - (used.rows[0]?.count ?? 0);
      const parsed = parseClientCsv(body.csv, Math.max(0, room));
      if (!parsed.rows.length && !parsed.errors.length)
        throw badRequest("Paste at least one client");
      if (body.dryRun)
        return { rows: parsed.rows, errors: parsed.errors, remaining: room };
      if (room <= 0)
        throw new ApiError(
          402,
          "CLIENT_LIMIT",
          `The Firm plan covers up to ${FIRM_MAX_CLIENTS} client workspaces.`,
        );
      if (parsed.errors.length)
        throw new ApiError(
          400,
          "INVALID_CSV",
          parsed.errors.slice(0, 5).join("; "),
        );

      const limits = PLANS[FIRM_CLIENT_PLAN];
      const month = monthBounds(new Date(), 0);
      const created = await withServiceTransaction(async (client) => {
        // Serialise concurrent bulk adds for the same firm so the cap holds.
        await client.query(`SELECT id FROM tenants WHERE id = $1 FOR UPDATE`, [
          parentId,
        ]);
        const r = await client.query<{ count: number }>(
          `SELECT count(*)::int AS count FROM tenants WHERE parent_tenant_id = $1 AND status <> 'deleted'`,
          [parentId],
        );
        if ((r.rows[0]?.count ?? 0) + parsed.rows.length > FIRM_MAX_CLIENTS) {
          throw new ApiError(
            402,
            "CLIENT_LIMIT",
            `The Firm plan covers up to ${FIRM_MAX_CLIENTS} client workspaces.`,
          );
        }
        const out: { id: string; name: string }[] = [];
        for (const row of parsed.rows) {
          const org = await provisionUserAndTenant(
            client,
            req.user.userId,
            row.name,
            req.user.email,
            { timezone: row.timezone ?? p.timezone },
          );
          await client.query(
            `UPDATE tenants SET parent_tenant_id = $2, plan = $3, invoice_limit = $4, seat_limit = $5,
                  currency = $6, send_hour = $7, skip_weekends = $8, firm_credits_month = $9::date,
                  client_report_recipients = $10::text[], updated_at = now()
            WHERE id = $1`,
            [
              org.tenantId,
              parentId,
              FIRM_CLIENT_PLAN,
              limits.invoiceLimit,
              limits.seatLimit,
              p.currency,
              p.send_hour,
              p.skip_weekends,
              month.start,
              row.reportEmail ? [row.reportEmail] : [],
            ],
          );
          await client.query(
            `UPDATE subscriptions SET plan = $2, credits_per_month = $3, trial_ends_at = NULL, updated_at = now() WHERE tenant_id = $1`,
            [org.tenantId, FIRM_CLIENT_PLAN, limits.creditsPerMonth],
          );
          await grantFirmCredits(
            client,
            org.tenantId,
            limits.creditsPerMonth,
            `firm:${month.start.slice(0, 7)}`,
          );
          out.push({ id: org.tenantId, name: row.name.trim().slice(0, 120) });
        }
        await client.query(
          `INSERT INTO audit_log (tenant_id, actor, action, detail) VALUES ($1, $2, 'firm_clients_created', $3::jsonb)`,
          [
            parentId,
            req.user.email,
            JSON.stringify({ count: out.length, ids: out.map((o) => o.id) }),
          ],
        );
        return out;
      });
      return { created, remaining: room - created.length };
    },
  );

  /** Monthly report data for the current workspace (`month=YYYY-MM`, default last month). */
  app.get<{ Querystring: { month?: string } }>(
    "/reports/monthly",
    { preHandler: requireTenant() },
    async (req) => {
      const month = req.query.month
        ? parseMonth(req.query.month)
        : monthBounds(new Date(), -1);
      if (!month)
        throw badRequest("month must be YYYY-MM and not in the future");
      return buildMonthlyReport(req.db, req.user.tenantId, month);
    },
  );

  app.get("/reports/settings", { preHandler: requireTenant() }, async (req) => {
    const r = await req.db.query<{
      client_report_enabled: boolean;
      client_report_recipients: string[];
      last_client_report_month: string | null;
    }>(
      `SELECT client_report_enabled, client_report_recipients, last_client_report_month::text FROM tenants WHERE id = $1`,
      [req.user.tenantId],
    );
    const row = r.rows[0];
    return {
      enabled: row?.client_report_enabled ?? true,
      recipients: row?.client_report_recipients ?? [],
      lastSentMonth: row?.last_client_report_month ?? null,
    };
  });

  app.put(
    "/reports/settings",
    { preHandler: requireRole("admin") },
    async (req) => {
      const body = z
        .object({
          enabled: z.boolean(),
          recipients: z
            .array(z.string().trim().toLowerCase().email())
            .max(10)
            .default([]),
        })
        .parse(req.body ?? {});
      const recipients = [...new Set(body.recipients)];
      await req.db.query(
        `UPDATE tenants SET client_report_enabled = $2, client_report_recipients = $3::text[], updated_at = now() WHERE id = $1`,
        [req.user.tenantId, body.enabled, recipients],
      );
      await req.db.query(
        `INSERT INTO audit_log (tenant_id, actor, action, detail) VALUES ($1, $2, 'client_report_settings', $3::jsonb)`,
        [
          req.user.tenantId,
          req.user.email,
          JSON.stringify({
            enabled: body.enabled,
            recipients: recipients.length,
          }),
        ],
      );
      return { enabled: body.enabled, recipients };
    },
  );
}
