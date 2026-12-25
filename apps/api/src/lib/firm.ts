import { config } from "../config.js";
import { servicePool, type Queryable } from "./db.js";
import { FIRM_CLIENT_PLAN, PLANS } from "./billing.js";
import { MEASURE_WINDOW_DAYS } from "./dso.js";
import { monthlyClientReportEmail } from "./email-templates.js";
import { sendEmail } from "./postmark.js";

// ─── Pure helpers ──────────────────────────────────────────────────────────

export type ReportMonth = { start: string; end: string; label: string };

/** A calendar month (UTC) as YYYY-MM-DD bounds, end exclusive. `offset` -1 = the month before `now`. */
export function monthBounds(now: Date, offset = 0): ReportMonth {
  const startDate = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1),
  );
  const endDate = new Date(
    Date.UTC(startDate.getUTCFullYear(), startDate.getUTCMonth() + 1, 1),
  );
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const label = startDate.toLocaleString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  return { start: iso(startDate), end: iso(endDate), label };
}

/** Parse "YYYY-MM" into month bounds; null when malformed or in the future. */
export function parseMonth(
  value: string,
  now: Date = new Date(),
): ReportMonth | null {
  const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(value);
  if (!m) return null;
  const target = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, 1));
  const current = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1),
  );
  if (target > current) return null;
  return monthBounds(target);
}

export type ClientRow = {
  name: string;
  timezone?: string;
  reportEmail?: string;
};
export type CsvParseResult = { rows: ClientRow[]; errors: string[] };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isTimezone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  out.push(cur);
  return out.map((v) => v.trim());
}

/**
 * Parse a client list: one client per line, `name[,timezone][,report email]`.
 * A header row (first cell "name" / "client") is skipped. Duplicate names
 * (case-insensitive) are reported, not created twice. Pure.
 */
export function parseClientCsv(text: string, max: number): CsvParseResult {
  const rows: ClientRow[] = [];
  const errors: string[] = [];
  const seen = new Set<string>();
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  lines.forEach((raw, idx) => {
    const line = raw.trim();
    if (!line) return;
    const [name = "", timezone = "", reportEmail = ""] = splitCsvLine(line);
    const lineNo = idx + 1;
    if (idx === 0 && /^(name|client|client name|workspace)$/i.test(name))
      return;
    if (!name) return void errors.push(`Line ${lineNo}: missing client name`);
    if (name.length > 120)
      return void errors.push(
        `Line ${lineNo}: name is longer than 120 characters`,
      );
    if (timezone && !isTimezone(timezone))
      return void errors.push(
        `Line ${lineNo}: unknown time zone "${timezone}"`,
      );
    if (reportEmail && !EMAIL_RE.test(reportEmail))
      return void errors.push(`Line ${lineNo}: invalid email "${reportEmail}"`);
    const key = name.toLowerCase();
    if (seen.has(key))
      return void errors.push(`Line ${lineNo}: "${name}" is listed twice`);
    seen.add(key);
    rows.push({
      name,
      ...(timezone ? { timezone } : {}),
      ...(reportEmail ? { reportEmail: reportEmail.toLowerCase() } : {}),
    });
  });
  if (rows.length > max)
    errors.push(`At most ${max} clients can be added (got ${rows.length})`);
  return { rows, errors };
}

/**
 * What a paid invoice brought in. Applying cash reduces amount_due (to 0 when
 * fully paid), so the applied cash is counted too; whichever is larger wins.
 */
const PAID_AMOUNT_I = `GREATEST(i.amount_due, COALESCE((SELECT SUM(ca.amount) FROM cash_applications ca WHERE ca.invoice_id = i.id AND ca.tenant_id = i.tenant_id), 0))`;

// ─── Firm overview ─────────────────────────────────────────────────────────

export type FirmWorkspace = {
  id: string;
  name: string;
  role: string;
  plan: string;
  currency: string;
  parentTenantId: string | null;
  outstanding: number;
  overdue: number;
  overdueCount: number;
  collectedThisMonth: number;
  needsReview: number;
  openDisputes: number;
  daysToPay: number | null;
  baselineDays: number | null;
};

/**
 * Every active workspace the user belongs to, with its headline numbers.
 * Cross-tenant by design, so it runs on the service pool — the tenant list
 * comes only from the user's own active memberships.
 */
export async function loadFirmOverview(
  userId: string,
  db: Queryable = servicePool,
): Promise<FirmWorkspace[]> {
  const rows = await db.query<{
    id: string;
    name: string;
    role: string;
    plan: string;
    currency: string;
    parent_tenant_id: string | null;
    baseline_dso_days: number | null;
    outstanding: string;
    overdue: string;
    overdue_count: number;
    collected: string;
    days_to_pay: string | null;
    needs_review: number;
    open_disputes: number;
  }>(
    `SELECT t.id, t.name, m.role, t.plan, t.currency, t.parent_tenant_id, t.baseline_dso_days,
            inv.outstanding, inv.overdue, inv.overdue_count, inv.collected, inv.days_to_pay,
            rep.needs_review, dis.open_disputes
       FROM memberships m
       JOIN tenants t ON t.id = m.tenant_id
       CROSS JOIN LATERAL (
         SELECT COALESCE(SUM(i.amount_due) FILTER (WHERE i.status = 'open'), 0)::bigint::text AS outstanding,
                COALESCE(SUM(i.amount_due) FILTER (WHERE i.status = 'open' AND i.due_date < CURRENT_DATE), 0)::bigint::text AS overdue,
                count(*) FILTER (WHERE i.status = 'open' AND i.due_date < CURRENT_DATE)::int AS overdue_count,
                COALESCE(SUM(${PAID_AMOUNT_I}) FILTER (WHERE i.status = 'paid' AND i.paid_at >= date_trunc('month', now())), 0)::bigint::text AS collected,
                (AVG(i.paid_at::date - i.issue_date) FILTER (
                   WHERE i.status = 'paid' AND i.paid_while_tracked AND i.issue_date IS NOT NULL
                     AND i.paid_at::date >= i.issue_date AND i.paid_at >= now() - ($2::int * interval '1 day')
                ))::numeric(10,1)::text AS days_to_pay
           FROM invoices i WHERE i.tenant_id = t.id
       ) inv
       CROSS JOIN LATERAL (
         SELECT count(*)::int AS needs_review FROM replies r
          WHERE r.tenant_id = t.id AND r.needs_review AND NOT r.resolved
       ) rep
       CROSS JOIN LATERAL (
         SELECT count(*)::int AS open_disputes FROM disputes d
          WHERE d.tenant_id = t.id AND d.status IN ('open', 'investigating', 'pending_customer')
       ) dis
      WHERE m.user_id = $1 AND m.status = 'active' AND t.status = 'active'
      ORDER BY (t.parent_tenant_id IS NOT NULL), lower(t.name)
      LIMIT 200`,
    [userId, MEASURE_WINDOW_DAYS],
  );
  return rows.rows.map((r) => ({
    id: r.id,
    name: r.name,
    role: r.role,
    plan: r.plan,
    currency: r.currency ?? "usd",
    parentTenantId: r.parent_tenant_id,
    outstanding: Number(r.outstanding),
    overdue: Number(r.overdue),
    overdueCount: r.overdue_count,
    collectedThisMonth: Number(r.collected),
    needsReview: r.needs_review,
    openDisputes: r.open_disputes,
    daysToPay: r.days_to_pay == null ? null : Number(r.days_to_pay),
    baselineDays: r.baseline_dso_days,
  }));
}

// ─── Monthly client report ─────────────────────────────────────────────────

export type MonthlyReport = {
  tenantId: string;
  orgName: string;
  firmName: string | null;
  currency: string;
  month: ReportMonth;
  collected: number;
  invoicesPaid: number;
  collectedAfterReminder: number;
  remindersSent: number;
  outstanding: number;
  overdue: number;
  overdueCount: number;
  daysToPay: number | null;
  previousDaysToPay: number | null;
  baselineDays: number | null;
  topOverdue: { customer: string; amount: number; daysOverdue: number }[];
};

/** Numbers for one workspace and one calendar month. `db` must be able to read the tenant (req.db or service). */
export async function buildMonthlyReport(
  db: Queryable,
  tenantId: string,
  month: ReportMonth,
): Promise<MonthlyReport> {
  const t = await db.query<{
    name: string;
    currency: string;
    baseline_dso_days: number | null;
    parent_tenant_id: string | null;
  }>(
    `SELECT name, currency, baseline_dso_days, parent_tenant_id FROM tenants WHERE id = $1`,
    [tenantId],
  );
  // Tenant RLS hides the parent row from a client's own connection; only its name is read.
  const parentId = t.rows[0]?.parent_tenant_id ?? null;
  const firm = parentId
    ? await servicePool.query<{ name: string }>(
        `SELECT name FROM tenants WHERE id = $1 AND status = 'active'`,
        [parentId],
      )
    : null;
  const paid = await db.query<{
    collected: string;
    count: number;
    tracked: string;
    dtp: string | null;
  }>(
    `SELECT COALESCE(SUM(${PAID_AMOUNT_I}), 0)::bigint::text AS collected, count(*)::int AS count,
            COALESCE(SUM(${PAID_AMOUNT_I}) FILTER (WHERE i.paid_while_tracked), 0)::bigint::text AS tracked,
            (AVG(i.paid_at::date - i.issue_date) FILTER (WHERE i.issue_date IS NOT NULL AND i.paid_at::date >= i.issue_date))::numeric(10,1)::text AS dtp
       FROM invoices i
      WHERE i.tenant_id = $1 AND i.status = 'paid' AND i.paid_at >= $2::date AND i.paid_at < $3::date`,
    [tenantId, month.start, month.end],
  );
  const prev = monthBounds(new Date(`${month.start}T00:00:00Z`), -1);
  const prevPaid = await db.query<{ dtp: string | null }>(
    `SELECT (AVG(paid_at::date - issue_date) FILTER (WHERE issue_date IS NOT NULL AND paid_at::date >= issue_date))::numeric(10,1)::text AS dtp
       FROM invoices
      WHERE tenant_id = $1 AND status = 'paid' AND paid_at >= $2::date AND paid_at < $3::date`,
    [tenantId, prev.start, prev.end],
  );
  const sent = await db.query<{ count: number }>(
    `SELECT count(*)::int AS count FROM messages
      WHERE tenant_id = $1 AND status IN ('sent', 'delivered', 'opened', 'clicked')
        AND sent_at >= $2::date AND sent_at < $3::date`,
    [tenantId, month.start, month.end],
  );
  // Open balances are "as of now" — the report goes out at the start of the next month.
  const open = await db.query<{
    outstanding: string;
    overdue: string;
    overdue_count: number;
  }>(
    `SELECT COALESCE(SUM(amount_due), 0)::bigint::text AS outstanding,
            COALESCE(SUM(amount_due) FILTER (WHERE due_date < CURRENT_DATE), 0)::bigint::text AS overdue,
            count(*) FILTER (WHERE due_date < CURRENT_DATE)::int AS overdue_count
       FROM invoices WHERE tenant_id = $1 AND status = 'open'`,
    [tenantId],
  );
  const top = await db.query<{
    customer: string | null;
    amount: string;
    days: number;
  }>(
    `SELECT c.name AS customer, i.amount_due::text AS amount, (CURRENT_DATE - i.due_date)::int AS days
       FROM invoices i LEFT JOIN customers c ON c.id = i.customer_id AND c.tenant_id = i.tenant_id
      WHERE i.tenant_id = $1 AND i.status = 'open' AND i.due_date < CURRENT_DATE
      ORDER BY i.amount_due DESC
      LIMIT 5`,
    [tenantId],
  );
  const num = (v: string | null | undefined) => (v == null ? null : Number(v));
  return {
    tenantId,
    orgName: t.rows[0]?.name ?? "Your workspace",
    firmName: firm?.rows[0]?.name ?? null,
    currency: t.rows[0]?.currency ?? "usd",
    month,
    collected: Number(paid.rows[0]?.collected ?? 0),
    invoicesPaid: paid.rows[0]?.count ?? 0,
    collectedAfterReminder: Number(paid.rows[0]?.tracked ?? 0),
    remindersSent: sent.rows[0]?.count ?? 0,
    outstanding: Number(open.rows[0]?.outstanding ?? 0),
    overdue: Number(open.rows[0]?.overdue ?? 0),
    overdueCount: open.rows[0]?.overdue_count ?? 0,
    daysToPay: num(paid.rows[0]?.dtp),
    previousDaysToPay: num(prevPaid.rows[0]?.dtp),
    baselineDays: t.rows[0]?.baseline_dso_days ?? null,
    topOverdue: top.rows.map((r) => ({
      customer: r.customer ?? "Unknown customer",
      amount: Number(r.amount),
      daysOverdue: r.days,
    })),
  };
}

/** A report with nothing in it is not worth an email. Pure. */
export function reportHasActivity(
  r: Pick<MonthlyReport, "collected" | "remindersSent" | "outstanding">,
): boolean {
  return r.collected > 0 || r.remindersSent > 0 || r.outstanding > 0;
}

function appUrl(): string {
  return (config.webOrigin.split(",")[0] || config.appUrl).replace(/\/+$/, "");
}

/** Owners and admins with a verified email, used when no explicit recipients are set. */
async function defaultRecipients(tenantId: string): Promise<string[]> {
  const rows = await servicePool.query<{ email: string }>(
    `SELECT u.email FROM memberships m JOIN users u ON u.id = m.user_id
      WHERE m.tenant_id = $1 AND m.status = 'active' AND m.role IN ('owner', 'admin')
        AND u.email_verified_at IS NOT NULL AND u.status = 'active'
      ORDER BY m.created_at
      LIMIT 10`,
    [tenantId],
  );
  return rows.rows.map((r) => r.email);
}

/**
 * Send last month's report to every workspace that has not had it yet.
 * Each workspace is claimed (last_client_report_month) before sending, so a
 * second worker or a retried cron run never sends twice.
 */
export async function runClientReports(
  now: Date = new Date(),
  opts: { only?: string[] } = {},
): Promise<{ sent: number; skipped: number }> {
  const month = monthBounds(now, -1);
  const due = await servicePool.query<{ id: string; recipients: string[] }>(
    `UPDATE tenants SET last_client_report_month = $1::date
      WHERE id IN (
        SELECT id FROM tenants
         WHERE status = 'active' AND client_report_enabled
           AND created_at < $2::date
           AND (last_client_report_month IS NULL OR last_client_report_month < $1::date)
           AND ($3::uuid[] IS NULL OR id = ANY($3::uuid[]))
         ORDER BY created_at
         LIMIT 200
         FOR UPDATE SKIP LOCKED)
      RETURNING id, client_report_recipients AS recipients`,
    [month.start, month.end, opts.only ?? null],
  );
  let sent = 0;
  let skipped = 0;
  for (const t of due.rows) {
    const report = await buildMonthlyReport(servicePool, t.id, month);
    if (!reportHasActivity(report)) {
      skipped += 1;
      continue;
    }
    const to = t.recipients?.length
      ? t.recipients
      : await defaultRecipients(t.id);
    if (!to.length) {
      skipped += 1;
      continue;
    }
    const mail = monthlyClientReportEmail(
      report,
      `${appUrl()}/reports/monthly?month=${month.start.slice(0, 7)}`,
    );
    for (const address of to) {
      try {
        await sendEmail({
          to: address,
          subject: mail.subject,
          text: mail.text,
          html: mail.html,
          tag: "monthly-client-report",
        });
        sent += 1;
      } catch {
        // Claimed already; a missed monthly summary is not worth a retry loop.
      }
    }
  }
  return { sent, skipped };
}

/**
 * Monthly reminder allowance for client workspaces covered by a Firm parent.
 * Claimed per workspace and month (firm_credits_month), never lowers a balance.
 */
export async function runFirmCredits(now: Date = new Date()): Promise<number> {
  const month = monthBounds(now, 0);
  const allowance = PLANS[FIRM_CLIENT_PLAN].creditsPerMonth;
  const claimed = await servicePool.query<{ id: string }>(
    `UPDATE tenants c SET firm_credits_month = $1::date
       FROM tenants p
      WHERE p.id = c.parent_tenant_id AND p.plan = 'agency' AND p.status = 'active'
        AND c.status = 'active' AND c.plan = $2
        AND (c.firm_credits_month IS NULL OR c.firm_credits_month < $1::date)
      RETURNING c.id`,
    [month.start, FIRM_CLIENT_PLAN],
  );
  for (const { id } of claimed.rows) {
    await grantFirmCredits(
      servicePool,
      id,
      allowance,
      `firm:${month.start.slice(0, 7)}`,
    );
  }
  return claimed.rowCount ?? 0;
}

/** Top a client wallet up to `allowance` (no rollover, never reduces). */
export async function grantFirmCredits(
  db: Queryable,
  tenantId: string,
  allowance: number,
  referenceId: string,
): Promise<void> {
  const before = await db.query<{ balance: number }>(
    `SELECT balance FROM credit_wallets WHERE tenant_id = $1`,
    [tenantId],
  );
  const current = before.rows[0]?.balance ?? 0;
  const delta = Math.max(0, allowance - current);
  await db.query(
    `INSERT INTO credit_wallets (tenant_id, balance) VALUES ($1, $2)
     ON CONFLICT (tenant_id) DO UPDATE SET balance = GREATEST(credit_wallets.balance, EXCLUDED.balance), updated_at = now()`,
    [tenantId, allowance],
  );
  if (delta > 0) {
    await db.query(
      `INSERT INTO credit_transactions (tenant_id, delta, reason, reference_id, actor) VALUES ($1, $2, 'firm_grant', $3, 'system')`,
      [tenantId, delta, referenceId],
    );
  }
}

export async function runFirmJobs(now: Date = new Date()) {
  const credits = await runFirmCredits(now);
  const reports = await runClientReports(now);
  return { credits, ...reports };
}
