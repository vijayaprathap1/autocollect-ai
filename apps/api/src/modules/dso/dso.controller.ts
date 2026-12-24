import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { requireRole } from "../../plugins/tenant.js";
import { forbidden } from "../../lib/errors.js";
import { BASELINE_EDIT_WINDOW_DAYS, GUARANTEE_DAYS, MEASURE_WINDOW_DAYS, MIN_SAMPLE, canEditBaseline, summarizeDso } from "../../lib/dso.js";

import type { Queryable } from "../../lib/db.js";

/** Baseline + current days-to-pay for one workspace. */
export async function loadDsoProgress(db: Queryable, tenantId: string, now = new Date()) {
  const t = await db.query<{ baseline_dso_days: number | null; baseline_dso_set_at: Date | null }>(
    `SELECT baseline_dso_days, baseline_dso_set_at FROM tenants WHERE id = $1`,
    [tenantId],
  );
  const cur = await db.query<{ days: string | null; sample: number }>(
    `SELECT AVG(paid_at::date - issue_date)::numeric(10,2)::text AS days, count(*)::int AS sample
       FROM invoices
      WHERE tenant_id = $1 AND status = 'paid' AND paid_while_tracked
        AND issue_date IS NOT NULL AND paid_at::date >= issue_date
        AND paid_at >= now() - ($2::int * interval '1 day')`,
    [tenantId, MEASURE_WINDOW_DAYS],
  );
  const baselineDays = t.rows[0]?.baseline_dso_days ?? null;
  const setAt = t.rows[0]?.baseline_dso_set_at ?? null;
  const currentDays = cur.rows[0]?.days == null ? null : Number(cur.rows[0].days);
  const sample = cur.rows[0]?.sample ?? 0;
  return {
    baselineDays,
    baselineSetAt: setAt ? new Date(setAt).toISOString() : null,
    baselineEditable: canEditBaseline(setAt ? new Date(setAt) : null, now),
    progress: summarizeDso({ baselineDays, currentDays, sample }),
    rules: { minSample: MIN_SAMPLE, windowDays: MEASURE_WINDOW_DAYS, guaranteeDays: GUARANTEE_DAYS, editWindowDays: BASELINE_EDIT_WINDOW_DAYS },
  };
}

export async function dsoRoutes(app: FastifyInstance) {
  app.get("/dso", async (req) => loadDsoProgress(req.db, req.user.tenantId));

  /** Set the "before AutoCollect" baseline; locked 14 days after it is first set. */
  app.put("/dso/baseline", { preHandler: requireRole("admin") }, async (req) => {
    const { days } = z.object({ days: z.number().int().min(1).max(365) }).parse(req.body ?? {});
    const tenantId = req.user.tenantId;
    const t = await req.db.query<{ baseline_dso_set_at: Date | null }>(`SELECT baseline_dso_set_at FROM tenants WHERE id = $1`, [tenantId]);
    const setAt = t.rows[0]?.baseline_dso_set_at ?? null;
    if (!canEditBaseline(setAt ? new Date(setAt) : null)) {
      throw forbidden(`The baseline is locked ${BASELINE_EDIT_WINDOW_DAYS} days after it is set. Contact support to change it.`, "BASELINE_LOCKED");
    }
    await req.db.query(
      `UPDATE tenants SET baseline_dso_days = $2, baseline_dso_set_at = COALESCE(baseline_dso_set_at, now()), updated_at = now() WHERE id = $1`,
      [tenantId, days],
    );
    return loadDsoProgress(req.db, tenantId);
  });
}
