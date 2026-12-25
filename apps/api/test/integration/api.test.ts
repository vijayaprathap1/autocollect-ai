/**
 * End-to-end API tests against a real Postgres (the same migrations as prod).
 *
 * Run locally:
 *   DATABASE_URL=postgres://autocollect_app:...@localhost:5433/autocollect \
 *   SERVICE_DATABASE_URL=postgres://autocollect_service:...@localhost:5433/autocollect \
 *   MIGRATION_DATABASE_URL=postgres://autocollect:...@localhost:5433/autocollect \
 *   npm test -w @autocollect/api
 *
 * With DATABASE_URL pointing at the RLS-enforced app role (as CI does), these
 * tests also prove Row-Level Security isolation. The request pool is forced to
 * ONE connection so every request reuses the same pooled connection — the
 * exact condition under which a leaked tenant scope would surface.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

process.env.DB_POOL_MAX = "1";
process.env.WEB_ORIGIN = "http://localhost:5175";
process.env.APP_URL = "http://localhost:4000";

const hasDb = Boolean(process.env.DATABASE_URL);
const d = hasDb ? describe : describe.skip;

type App = Awaited<ReturnType<typeof import("../../src/app.js").buildApp>>;
let app: App;
let db: typeof import("../../src/lib/db.js");
const mail: string[] = [];
const ORIGIN = { origin: "http://localhost:5175" };
const run = Date.now().toString(36);

class Jar {
  cookies = new Map<string, string>();
  header() {
    return [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; ");
  }
  store(setCookie: string | string[] | undefined) {
    for (const c of [setCookie ?? []].flat()) {
      const [pair, ...attrs] = c.split(";");
      const [k, ...v] = pair.split("=");
      if (attrs.some((a) => /max-age=0/i.test(a.trim()))) this.cookies.delete(k.trim());
      else this.cookies.set(k.trim(), v.join("="));
    }
  }
}

async function call(jar: Jar | null, method: "GET" | "POST" | "PUT" | "DELETE", url: string, body?: unknown, headers: Record<string, string> = {}) {
  const res = await app.inject({
    method,
    url,
    payload: body === undefined ? undefined : JSON.stringify(body),
    headers: {
      ...(body === undefined ? {} : { "content-type": "application/json" }),
      ...(jar ? { cookie: jar.header(), "x-requested-with": "test" } : {}),
      ...headers,
    },
  });
  jar?.store(res.headers["set-cookie"] as string | string[] | undefined);
  return { status: res.statusCode, body: res.body ? (JSON.parse(res.body) as Record<string, any>) : {} }; // eslint-disable-line @typescript-eslint/no-explicit-any
}

function lastLink(kind: string): string {
  const all = mail.join("\n");
  const m = [...all.matchAll(new RegExp(`${kind}\\?([^\\s]+)`, "g"))].pop();
  if (!m) throw new Error(`no ${kind} link captured`);
  return m[1];
}

async function signupAndVerify(email: string, org: string): Promise<Jar> {
  const jar = new Jar();
  const s = await call(null, "POST", "/auth/signup", { email, password: "Str0ngPass!", name: org, organizationName: org }, ORIGIN);
  expect(s.status).toBe(202);
  const token = new URLSearchParams(lastLink("verify-email")).get("token")!;
  const v = await call(jar, "POST", "/auth/verify-email", { token }, ORIGIN);
  expect(v.body.signedIn).toBe(true);
  return jar;
}

d("API integration", () => {
  beforeAll(async () => {
    const { migrate } = await import("../../src/scripts/migrate.js");
    await migrate();
    vi.spyOn(console, "log").mockImplementation((...args: unknown[]) => {
      mail.push(args.map(String).join(" "));
    });
    const mod = await import("../../src/app.js");
    db = await import("../../src/lib/db.js");
    app = mod.buildApp();
    await app.ready();
  });

  afterAll(async () => {
    await app?.close();
    await db?.closeDb();
  });

  it("serves liveness and readiness", async () => {
    expect((await call(null, "GET", "/health")).status).toBe(200);
    const ready = await call(null, "GET", "/ready");
    expect(ready.status).toBe(200);
    expect(ready.body.checks.db).toBe("ok");
    expect(ready.body.checks.serviceDb).toBe("ok");
    expect(["ok", "absent", "stale"]).toContain(ready.body.checks.worker);
  });

  it("never leaks a tenant scope to the next user of a pooled connection", async () => {
    const jar = await signupAndVerify(`leak-${run}@example.com`, "Leak Co");
    expect((await call(jar, "GET", "/invoices")).status).toBe(200);
    // The request pool has exactly one connection, so this is the same one.
    const r = await db.pool.query<{ t: string | null }>("SELECT current_setting('app.tenant_id', true) AS t");
    expect(r.rows[0].t ?? "").toBe("");
  });

  it("enforces Row-Level Security at the database for the runtime role", async () => {
    const role = await db.pool.query<{ bypass: boolean }>(
      "SELECT (rolsuper OR rolbypassrls) AS bypass FROM pg_roles WHERE rolname = current_user",
    );
    if (role.rows[0].bypass) return; // running as a superuser locally — RLS not observable
    const client = await db.pool.connect();
    try {
      const unscoped = await client.query("SELECT count(*)::int AS n FROM tenants");
      expect(unscoped.rows[0].n).toBe(0);
    } finally {
      await db.releaseRequestClient(client);
    }
  });

  it("isolates tenants through the API", async () => {
    const a = await signupAndVerify(`iso-a-${run}@example.com`, "Tenant A");
    const b = await signupAndVerify(`iso-b-${run}@example.com`, "Tenant B");
    const ing = await call(a, "POST", "/integrations/stripe/dev-event", { invoice: { id: `in_iso_${run}`, due_days: 5 } });
    expect(ing.status).toBe(200);
    const list = await call(a, "GET", "/invoices");
    const id = list.body.invoices[0].id as string;
    expect((await call(b, "GET", `/invoices/${id}`)).status).toBe(404);
    expect((await call(b, "GET", "/invoices")).body.invoices).toHaveLength(0);
    expect((await call(b, "POST", `/invoices/${id}/actions`, { action: "mark_paid" })).status).toBe(404);
    expect((await call(a, "GET", "/invoices/not-a-uuid")).status).toBe(404);
  });

  it("covers the full password lifecycle", async () => {
    const email = `pw-${run}@example.com`;
    await call(null, "POST", "/auth/signup", { email, password: "Str0ngPass!", name: "Pat" }, ORIGIN);

    const unverified = await call(null, "POST", "/auth/login", { email, password: "Str0ngPass!" }, ORIGIN);
    expect(unverified.body.error.code).toBe("EMAIL_NOT_VERIFIED");

    const token = new URLSearchParams(lastLink("verify-email")).get("token")!;
    await call(new Jar(), "POST", "/auth/verify-email", { token }, ORIGIN);
    expect((await call(new Jar(), "POST", "/auth/verify-email", { token }, ORIGIN)).body.error.code).toBe("INVALID_TOKEN");

    for (let i = 0; i < 5; i++) {
      expect((await call(null, "POST", "/auth/login", { email, password: "wrong-pass-1" }, ORIGIN)).status).toBe(401);
    }
    const locked = await call(null, "POST", "/auth/login", { email, password: "Str0ngPass!" }, ORIGIN);
    expect(locked.body.error.code).toBe("ACCOUNT_LOCKED");

    const unknown = await call(null, "POST", "/auth/forgot-password", { email: `nobody-${run}@example.com` }, ORIGIN);
    const known = await call(null, "POST", "/auth/forgot-password", { email }, ORIGIN);
    expect(unknown.body).toEqual(known.body); // no account enumeration

    const reset = new URLSearchParams(lastLink("reset-password")).get("token")!;
    expect((await call(null, "POST", "/auth/reset-password", { token: reset, password: "N3wPassw0rd!" }, ORIGIN)).status).toBe(200);
    expect((await call(null, "POST", "/auth/reset-password", { token: reset, password: "An0therPass!" }, ORIGIN)).status).toBe(400);

    const jar = new Jar();
    expect((await call(jar, "POST", "/auth/login", { email, password: "N3wPassw0rd!" }, ORIGIN)).status).toBe(200);
    expect((await call(jar, "GET", "/me")).body.user.email).toBe(email);
    await call(jar, "POST", "/auth/logout", undefined, ORIGIN);
    expect((await call(jar, "GET", "/me")).status).toBe(401);
  });

  it("blocks cross-site writes (CSRF)", async () => {
    const jar = await signupAndVerify(`csrf-${run}@example.com`, "Csrf Co");
    const evil = await call(jar, "PUT", "/auth/profile", { displayName: "x" }, { origin: "https://evil.example" });
    expect(evil.body.error.code).toBe("CSRF_ORIGIN_REJECTED");
    const noHeader = await app.inject({
      method: "PUT",
      url: "/auth/profile",
      payload: JSON.stringify({ displayName: "x" }),
      headers: { "content-type": "application/json", cookie: jar.header() },
    });
    expect(noHeader.statusCode).toBe(403);
  });

  it("lets an invited new user join only the inviting workspace", async () => {
    const owner = await signupAndVerify(`inv-owner-${run}@example.com`, "Invite Co");
    const seat = await call(owner, "POST", "/invitations", { email: `inv-new-${run}@example.com` });
    expect(seat.body.error.code).toBe("SEAT_LIMIT_EXCEEDED"); // Starter = 1 seat

    const me = await call(owner, "GET", "/me");
    const { applyMockUpgrade } = await import("../../src/lib/subscriptions.js");
    await applyMockUpgrade(me.body.tenant.id, "growth");

    expect((await call(owner, "POST", "/invitations", { email: `inv-new-${run}@example.com` })).status).toBe(200);
    const params = new URLSearchParams(lastLink("accept-invite"));
    const id = params.get("id")!;
    const token = params.get("token")!;

    const preview = await call(null, "GET", `/invitations/${id}/preview?token=${token}`);
    expect(preview.body).toMatchObject({ organizationName: "Invite Co", accountExists: false });

    const member = new Jar();
    const accepted = await call(member, "POST", `/invitations/${id}/accept`, { token, displayName: "Newbie", password: "Newb1ePass!" }, ORIGIN);
    expect(accepted.status).toBe(200);
    const mm = await call(member, "GET", "/me");
    expect(mm.body.tenant.name).toBe("Invite Co");
    expect(mm.body.user.role).toBe("member");
    expect(mm.body.user.organizationCount).toBe(1);

    expect((await call(member, "POST", "/invitations", { email: "x@example.com" })).status).toBe(403);
    expect((await call(member, "POST", `/invitations/${id}/accept`, { token }, ORIGIN)).status).toBe(410); // single use
  });

  it("tracks days-to-pay against the workspace baseline", async () => {
    const jar = await signupAndVerify(`dso-${run}@example.com`, "Dso Co");
    const tenantId = (await call(jar, "GET", "/me")).body.tenant.id as string;

    expect((await call(jar, "GET", "/dso")).body.progress.status).toBe("no_baseline");
    expect((await call(jar, "PUT", "/dso/baseline", { days: 0 }, ORIGIN)).status).toBe(400);
    const set = await call(jar, "PUT", "/dso/baseline", { days: 45 }, ORIGIN);
    expect(set.status).toBe(200);
    expect(set.body.baselineDays).toBe(45);

    // Five invoices AutoCollect saw open, paid 20 days after issue; one imported as already paid (ignored).
    for (let n = 0; n < 5; n++) {
      await db.servicePool.query(
        `INSERT INTO invoices (tenant_id, source, external_id, amount_due, issue_date, status) VALUES ($1, 'csv', $2, 1000, CURRENT_DATE - 20, 'open')`,
        [tenantId, `dso-${n}`],
      );
    }
    await db.servicePool.query(`UPDATE invoices SET status = 'paid' WHERE tenant_id = $1 AND external_id LIKE 'dso-%'`, [tenantId]);
    await db.servicePool.query(
      `INSERT INTO invoices (tenant_id, source, external_id, amount_due, issue_date, status) VALUES ($1, 'csv', 'hist-1', 1000, CURRENT_DATE - 200, 'paid')`,
      [tenantId],
    );

    const dso = await call(jar, "GET", "/dso");
    expect(dso.body.progress).toMatchObject({ status: "ready", baselineDays: 45, currentDays: 20, daysFaster: 25, sample: 5, guaranteeMet: true });

    // Locked once the 14-day window has passed.
    await db.servicePool.query(`UPDATE tenants SET baseline_dso_set_at = now() - interval '15 days' WHERE id = $1`, [tenantId]);
    const locked = await call(jar, "PUT", "/dso/baseline", { days: 90 }, ORIGIN);
    expect(locked.status).toBe(403);
    expect(locked.body.error.code).toBe("BASELINE_LOCKED");
  });

  it("tracks activation milestones and nudges a stalled workspace once", async () => {
    const jar = await signupAndVerify(`act-${run}@example.com`, "Activation Co");
    const tenantId = (await call(jar, "GET", "/me")).body.tenant.id as string;
    const { runActivation } = await import("../../src/lib/activation.js");
    const row = async () =>
      (
        await db.servicePool.query<{ signup: Date | null; activated: Date | null; nudge1: Date | null; nudge2: Date | null }>(
          `SELECT signup_tracked_at AS signup, activated_at AS activated, activation_nudge_1_at AS nudge1, activation_nudge_2_at AS nudge2
             FROM tenants WHERE id = $1`,
          [tenantId],
        )
      ).rows[0];

    const fresh = await call(jar, "GET", "/onboarding");
    expect(fresh.status).toBe(200);
    expect(fresh.body.completed).toBe(0);
    expect(fresh.body.steps.map((s: { id: string }) => s.id)).toEqual(["source", "sequence", "first_reminder", "first_payment"]);

    // Signup is recorded on the first pass; too young for a nudge.
    await runActivation();
    expect((await row()).signup).not.toBeNull();
    expect((await row()).nudge1).toBeNull();

    // A day and a bit later with nothing sent: exactly one nudge, never repeated.
    await db.servicePool.query(`UPDATE tenants SET created_at = now() - interval '30 hours' WHERE id = $1`, [tenantId]);
    await runActivation();
    const nudged = (await row()).nudge1;
    expect(nudged).not.toBeNull();
    await runActivation();
    expect((await row()).nudge1?.getTime()).toBe(nudged?.getTime());
    expect((await row()).nudge2).toBeNull();

    // First reminder sent: activated, and the checklist reflects it.
    const inv = await db.servicePool.query<{ id: string }>(
      `INSERT INTO invoices (tenant_id, source, external_id, amount_due, issue_date, status)
       VALUES ($1, 'csv', 'act-1', 1000, CURRENT_DATE - 10, 'open') RETURNING id`,
      [tenantId],
    );
    await db.servicePool.query(
      `INSERT INTO messages (tenant_id, invoice_id, step_index, channel, status, sent_at) VALUES ($1, $2, 0, 'email', 'sent', now())`,
      [tenantId, inv.rows[0].id],
    );
    await runActivation();
    expect((await row()).activated).not.toBeNull();
    const after = await call(jar, "GET", "/onboarding");
    expect(after.body.steps.find((s: { id: string }) => s.id === "source").done).toBe(true);
    expect(after.body.steps.find((s: { id: string }) => s.id === "first_reminder").done).toBe(true);

    // Activated workspaces never get the 72 h nudge.
    await db.servicePool.query(`UPDATE tenants SET created_at = now() - interval '80 hours' WHERE id = $1`, [tenantId]);
    await runActivation();
    expect((await row()).nudge2).toBeNull();
  });

  it("gives a Firm workspace a client overview, bulk client creation and monthly reports", async () => {
    const jar = await signupAndVerify(`firm-${run}@example.com`, "Ledger Firm");
    const me = (await call(jar, "GET", "/me")).body;
    const firmId = me.tenant.id as string;

    // Not on Firm yet: overview works, adding clients is gated.
    const before = await call(jar, "GET", "/firm/overview");
    expect(before.status).toBe(200);
    expect(before.body.workspaces).toHaveLength(1);
    expect(before.body.firm.canAddClients).toBe(false);
    const gated = await call(jar, "POST", "/firm/clients", { csv: "Acme" }, ORIGIN);
    expect(gated.status).toBe(403);

    const { setTenantPlan } = await import("../../src/lib/billing.js");
    await setTenantPlan(db.servicePool, firmId, "agency");

    const preview = await call(jar, "POST", "/firm/clients", { csv: "name,timezone,email\nAcme Ltd,Europe/London,ap@acme.test\nBolt Inc", dryRun: true }, ORIGIN);
    expect(preview.status).toBe(200);
    expect(preview.body.rows).toHaveLength(2);
    expect(preview.body.errors).toEqual([]);
    const bad = await call(jar, "POST", "/firm/clients", { csv: "Acme\nacme" }, ORIGIN);
    expect(bad.status).toBe(400);

    const created = await call(jar, "POST", "/firm/clients", { csv: "Acme Ltd,Europe/London,ap@acme.test\nBolt Inc" }, ORIGIN);
    expect(created.status).toBe(200);
    expect(created.body.created).toHaveLength(2);
    const acmeId = created.body.created[0].id as string;
    const acme = (
      await db.servicePool.query<{ parent_tenant_id: string; plan: string; invoice_limit: number | null; timezone: string; recipients: string[]; balance: number }>(
        `SELECT t.parent_tenant_id, t.plan, t.invoice_limit, t.timezone, t.client_report_recipients AS recipients, w.balance
           FROM tenants t JOIN credit_wallets w ON w.tenant_id = t.id WHERE t.id = $1`,
        [acmeId],
      )
    ).rows[0];
    expect(acme).toMatchObject({ parent_tenant_id: firmId, plan: "growth", invoice_limit: null, timezone: "Europe/London", recipients: ["ap@acme.test"], balance: 1000 });

    // Overview lists the firm first, then its clients, with live numbers.
    await db.servicePool.query(
      `INSERT INTO invoices (tenant_id, source, external_id, amount_due, issue_date, due_date, status)
       VALUES ($1, 'csv', 'f-1', 50000, CURRENT_DATE - 40, CURRENT_DATE - 10, 'open'),
              ($1, 'csv', 'f-2', 20000, CURRENT_DATE - 30, CURRENT_DATE - 5, 'open')`,
      [acmeId],
    );
    const overview = await call(jar, "GET", "/firm/overview");
    expect(overview.body.workspaces.map((w: { name: string }) => w.name)).toEqual(["Ledger Firm", "Acme Ltd", "Bolt Inc"]);
    expect(overview.body.workspaces.find((w: { id: string }) => w.id === acmeId)).toMatchObject({ overdue: 70000, overdueCount: 2 });
    expect(overview.body.firm).toMatchObject({ canAddClients: true, clientCount: 2 });

    // A client workspace cannot add clients of its own.
    expect((await call(jar, "POST", "/auth/switch-organization", { tenantId: acmeId }, ORIGIN)).status).toBe(200);
    expect((await call(jar, "POST", "/firm/clients", { csv: "Nested" }, ORIGIN)).status).toBe(403);
    const report = await call(jar, "GET", "/reports/monthly?month=" + new Date().toISOString().slice(0, 7));
    expect(report.status).toBe(200);
    expect(report.body).toMatchObject({ orgName: "Acme Ltd", firmName: "Ledger Firm", overdue: 70000 });
    expect((await call(jar, "GET", "/reports/monthly?month=2999-01")).status).toBe(400);

    // Monthly report: sent once to the client's report address, branded with the firm.
    const { runClientReports } = await import("../../src/lib/firm.js");
    const nextMonth = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() + 1, 2));
    mail.length = 0;
    const first = await runClientReports(nextMonth, { only: [acmeId, firmId] });
    expect(first.sent).toBe(1);
    expect(mail.join("\n")).toContain("ap@acme.test");
    expect(mail.join("\n")).toContain("Ledger Firm");
    expect((await runClientReports(nextMonth, { only: [acmeId, firmId] })).sent).toBe(0);

    // Leaving Firm drops the linked clients back to Starter limits.
    await setTenantPlan(db.servicePool, firmId, "growth");
    const plan = await db.servicePool.query<{ plan: string }>(`SELECT plan FROM tenants WHERE id = $1`, [acmeId]);
    expect(plan.rows[0].plan).toBe("starter");

    const settings = await call(jar, "PUT", "/reports/settings", { enabled: false, recipients: ["Owner@Acme.test"] }, ORIGIN);
    expect(settings.body).toEqual({ enabled: false, recipients: ["owner@acme.test"] });
  });

  it("accepts browser error reports without auth", async () => {
    const ok = await call(null, "POST", "/client-errors", { message: "boom", url: "/reset-password?token=secret" }, ORIGIN);
    expect(ok.status).toBe(204);
    const bad = await call(null, "POST", "/client-errors", { message: "" }, ORIGIN);
    expect(bad.status).toBe(400);
  });

  it("grants plan credits exactly once per billing period", async () => {
    const jar = await signupAndVerify(`credits-${run}@example.com`, "Credit Co");
    const tenantId = (await call(jar, "GET", "/me")).body.tenant.id as string;
    const { applyMockUpgrade } = await import("../../src/lib/subscriptions.js");
    await applyMockUpgrade(tenantId, "growth");
    await applyMockUpgrade(tenantId, "growth");
    const billing = await call(jar, "GET", "/billing");
    expect(billing.body.plan).toBe("growth");
    expect(billing.body.credits.balance).toBe(1000);
    const grants = await db.servicePool.query<{ n: number }>(
      "SELECT count(*)::int AS n FROM credit_transactions WHERE tenant_id = $1 AND reason = 'plan_grant'",
      [tenantId],
    );
    expect(grants.rows[0].n).toBe(1);
  });

  it("sends only the latest due reminder for a long-overdue invoice", async () => {
    const jar = await signupAndVerify(`dun-${run}@example.com`, "Dunning Co");
    const templates = await call(jar, "GET", "/templates");
    for (const t of templates.body.templates) await call(jar, "PUT", `/templates/${t.id}`, { approved: true });
    const wf = (await call(jar, "GET", "/workflows")).body.workflows[0];
    await call(jar, "PUT", `/workflows/${wf.id}`, { enabled: true });
    await call(jar, "POST", "/integrations/stripe/dev-event", {
      invoice: { id: `in_dun_${run}`, due_days: -30, customer_email: `ap-${run}@client.example` },
    });

    const { runDunningDetailed } = await import("../../src/modules/workflows/engine.js");
    await runDunningDetailed();
    await runDunningDetailed(); // a second run must not send again

    const tenantId = (await call(jar, "GET", "/me")).body.tenant.id as string;
    const sent = await db.servicePool.query<{ step_index: number }>(
      "SELECT step_index FROM messages WHERE tenant_id = $1 AND status = 'sent' ORDER BY step_index",
      [tenantId],
    );
    expect(sent.rows.map((r) => r.step_index)).toEqual([3]);
    const me = await call(jar, "GET", "/me");
    expect(me.body.tenant.creditBalance).toBe(49);
  });

  it("keeps admin and workspace audiences separate", async () => {
    const admin = new Jar();
    const login = await call(admin, "POST", "/auth/admin/login", { email: process.env.SUPER_ADMIN_EMAIL ?? "admin@autocollect.local", password: process.env.SUPER_ADMIN_PASSWORD ?? "admin123" }, ORIGIN);
    if (login.status !== 200) return; // super admin not seeded in this database
    expect((await call(admin, "GET", "/invoices")).body.error.code).toBe("ADMIN_SESSION");
    expect((await call(admin, "GET", "/admin/stats")).status).toBe(200);
    const tenant = await signupAndVerify(`aud-${run}@example.com`, "Aud Co");
    expect((await call(tenant, "GET", "/admin/stats")).status).toBe(403);
  });

  it("exports and permanently deletes a workspace and account (GDPR)", async () => {
    const email = `gdpr-${run}@example.com`;
    const jar = await signupAndVerify(email, "Gdpr Co");
    await call(jar, "POST", "/integrations/stripe/dev-event", {
      invoice: { id: `in_gdpr_${run}`, due_days: 5, customer_email: `ap-gdpr-${run}@client.example` },
    });
    const tenantId = (await call(jar, "GET", "/me")).body.tenant.id as string;

    const exported = await call(jar, "GET", "/settings/export");
    expect(exported.status).toBe(200);
    expect(exported.body.workspace.name).toBe("Gdpr Co");
    expect(exported.body.invoices).toHaveLength(1);
    expect(exported.body.members[0].email).toBe(email);
    expect(JSON.stringify(exported.body)).not.toContain("credentials");

    // An owner can't delete their account while they still own a workspace.
    expect((await call(jar, "POST", "/auth/delete-account", { confirmEmail: email, password: "Str0ngPass!" })).body.error.code).toBe("OWNS_WORKSPACES");

    expect((await call(jar, "POST", "/settings/delete-workspace", { confirmName: "Wrong", password: "Str0ngPass!" })).body.error.code).toBe("CONFIRMATION_MISMATCH");
    expect((await call(jar, "POST", "/settings/delete-workspace", { confirmName: "Gdpr Co", password: "nope-1234" })).body.error.code).toBe("INVALID_PASSWORD");
    expect((await call(jar, "POST", "/settings/delete-workspace", { confirmName: "Gdpr Co", password: "Str0ngPass!" })).status).toBe(200);

    const left = await db.servicePool.query<{ n: number }>(
      `SELECT (SELECT count(*) FROM tenants WHERE id = $1) + (SELECT count(*) FROM invoices WHERE tenant_id = $1)
            + (SELECT count(*) FROM customers WHERE tenant_id = $1) + (SELECT count(*) FROM audit_log WHERE tenant_id = $1) AS n`,
      [tenantId],
    );
    expect(Number(left.rows[0].n)).toBe(0);
    expect((await call(jar, "GET", "/me")).status).toBe(401); // workspace sessions are gone

    const again = new Jar();
    expect((await call(again, "POST", "/auth/login", { email, password: "Str0ngPass!" }, ORIGIN)).status).toBe(200);
    expect((await call(again, "POST", "/auth/delete-account", { confirmEmail: email, password: "Str0ngPass!" })).status).toBe(200);
    expect((await db.servicePool.query(`SELECT 1 FROM users WHERE email = $1`, [email])).rowCount).toBe(0);
  });
});
