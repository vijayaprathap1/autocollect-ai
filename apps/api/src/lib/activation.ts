import { config } from "../config.js";
import { servicePool } from "./db.js";
import { track } from "./analytics.js";
import { activationNudgeEmail } from "./email-templates.js";
import { sendEmail } from "./postmark.js";

const HOUR = 3600_000;
/** Nudge 1 after 24 h, nudge 2 after 72 h — and never to workspaces older than these caps. */
export const NUDGE_SCHEDULE = [
  { stage: 1 as const, afterHours: 24, maxAgeHours: 7 * 24 },
  { stage: 2 as const, afterHours: 72, maxAgeHours: 10 * 24 },
];

export type NextStep = "connect" | "approve" | "enable";

/** Which nudge (if any) is due for a workspace that has not sent a reminder. Pure. */
export function dueNudge(
  t: {
    createdAt: Date;
    activatedAt: Date | null;
    nudge1At: Date | null;
    nudge2At: Date | null;
  },
  now: Date,
): 1 | 2 | null {
  if (t.activatedAt) return null;
  const ageHours = (now.getTime() - t.createdAt.getTime()) / HOUR;
  // Stage 2 first: a workspace that missed nudge 1 (e.g. a quiet deploy) gets only the later one.
  const [one, two] = NUDGE_SCHEDULE;
  if (!t.nudge2At && ageHours >= two.afterHours && ageHours < two.maxAgeHours)
    return 2;
  if (
    !t.nudge1At &&
    !t.nudge2At &&
    ageHours >= one.afterHours &&
    ageHours < one.maxAgeHours
  )
    return 1;
  return null;
}

/** The first unfinished setup step, used for the nudge's call to action. Pure. */
export function nextSetupStep(s: {
  invoiceCount: number;
  unapprovedTemplates: number;
  workflowEnabled: boolean;
}): NextStep {
  if (s.invoiceCount === 0) return "connect";
  if (s.unapprovedTemplates > 0) return "approve";
  return s.workflowEnabled ? "approve" : "enable";
}

/**
 * Periodic activation pass (worker job + daily cron):
 *  1. stamp `activated_at` / `first_payment_at` the first time they happen and emit the event once;
 *  2. email the owner of a workspace that still hasn't sent a reminder at 24 h and 72 h.
 * Every write is a guarded UPDATE … WHERE x IS NULL, so concurrent runs cannot double-send.
 */
export async function runActivation(
  now = new Date(),
): Promise<{
  signups: number;
  activated: number;
  firstPayments: number;
  nudges: number;
}> {
  // Workspaces are created by several sign-in paths (password, Google, Stripe,
  // admin); emitting from here covers all of them, timestamped at creation.
  const signups = await servicePool.query<{ id: string; created_at: Date }>(
    `UPDATE tenants SET signup_tracked_at = now()
      WHERE signup_tracked_at IS NULL
      RETURNING id, created_at`,
  );
  for (const row of signups.rows)
    await track("signup", row.id, {}, new Date(row.created_at));

  const activated = await servicePool.query<{
    id: string;
    plan: string;
    at: Date;
    hours: number;
  }>(
    `UPDATE tenants t SET activated_at = s.first_sent
       FROM (SELECT m.tenant_id, min(m.sent_at) AS first_sent
               FROM messages m JOIN tenants t2 ON t2.id = m.tenant_id AND t2.activated_at IS NULL
              WHERE m.sent_at IS NOT NULL AND m.status IN ('sent','delivered','opened','clicked')
              GROUP BY m.tenant_id) s
      WHERE s.tenant_id = t.id AND t.activated_at IS NULL
      RETURNING t.id, t.plan, t.activated_at AS at,
                round(extract(epoch FROM t.activated_at - t.created_at) / 3600)::int AS hours`,
  );
  for (const row of activated.rows) {
    await track(
      "activated",
      row.id,
      { plan: row.plan, hours_to_activate: row.hours },
      new Date(row.at),
    );
  }

  const paid = await servicePool.query<{ id: string; plan: string; at: Date }>(
    `UPDATE tenants t SET first_payment_at = p.first_paid
       FROM (SELECT i.tenant_id, min(i.paid_at) AS first_paid
               FROM invoices i JOIN tenants t2 ON t2.id = i.tenant_id AND t2.first_payment_at IS NULL
              WHERE i.paid_while_tracked AND i.paid_at IS NOT NULL
              GROUP BY i.tenant_id) p
      WHERE p.tenant_id = t.id AND t.first_payment_at IS NULL
      RETURNING t.id, t.plan, t.first_payment_at AS at`,
  );
  for (const row of paid.rows)
    await track("first_payment", row.id, { plan: row.plan }, new Date(row.at));

  const candidates = await servicePool.query<{
    id: string;
    name: string;
    created_at: Date;
    nudge1: Date | null;
    nudge2: Date | null;
    invoice_count: number;
    unapproved: number;
    workflow_enabled: boolean;
    email: string | null;
    display_name: string | null;
  }>(
    `SELECT t.id, t.name, t.created_at, t.activation_nudge_1_at AS nudge1, t.activation_nudge_2_at AS nudge2,
            (SELECT count(*) FROM invoices i WHERE i.tenant_id = t.id)::int AS invoice_count,
            (SELECT count(*) FILTER (WHERE NOT approved) FROM templates tp WHERE tp.tenant_id = t.id)::int AS unapproved,
            COALESCE((SELECT bool_or(w.enabled) FROM workflows w WHERE w.tenant_id = t.id), FALSE) AS workflow_enabled,
            u.email, u.display_name
       FROM tenants t
       LEFT JOIN LATERAL (
         SELECT u.email, u.display_name FROM memberships m JOIN users u ON u.id = m.user_id
          WHERE m.tenant_id = t.id AND m.role = 'owner' AND m.status = 'active'
            AND u.email_verified_at IS NOT NULL
          ORDER BY m.created_at LIMIT 1) u ON TRUE
      WHERE t.activated_at IS NULL
        AND t.created_at <= $1::timestamptz - interval '24 hours'
        AND t.created_at > $1::timestamptz - interval '10 days'
        AND t.activation_nudge_2_at IS NULL
      LIMIT 200`,
    [now.toISOString()],
  );

  let nudges = 0;
  for (const t of candidates.rows) {
    if (!t.email) continue;
    const stage = dueNudge(
      {
        createdAt: new Date(t.created_at),
        activatedAt: null,
        nudge1At: t.nudge1,
        nudge2At: t.nudge2,
      },
      now,
    );
    if (!stage) continue;
    const column =
      stage === 1 ? "activation_nudge_1_at" : "activation_nudge_2_at";
    // Claim before sending: a crash after the claim skips one email rather than sending two.
    const claim = await servicePool.query(
      `UPDATE tenants SET ${column} = now() WHERE id = $1 AND ${column} IS NULL`,
      [t.id],
    );
    if (!claim.rowCount) continue;
    const mail = activationNudgeEmail({
      stage,
      userName: t.display_name || "there",
      orgName: t.name,
      nextStep: nextSetupStep({
        invoiceCount: t.invoice_count,
        unapprovedTemplates: t.unapproved,
        workflowEnabled: t.workflow_enabled,
      }),
      appUrl: config.webOrigin.split(",")[0] || config.appUrl,
    });
    try {
      await sendEmail({
        to: t.email,
        subject: mail.subject,
        text: mail.text,
        html: mail.html,
        tag: `activation-nudge-${stage}`,
      });
      nudges += 1;
    } catch {
      // Claimed but not delivered: leave it — a nudge is not worth a retry loop.
    }
  }
  return {
    signups: signups.rowCount ?? 0,
    activated: activated.rowCount ?? 0,
    firstPayments: paid.rowCount ?? 0,
    nudges,
  };
}
