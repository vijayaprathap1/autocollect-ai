/**
 * Xero integration against a real Postgres with the local Xero mock:
 * connect -> sync (invoices, contacts, payments) -> pay link payment ->
 * write-back to Xero -> one organisation per workspace -> webhook gating.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

process.env.DB_POOL_MAX = "2";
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
      if (attrs.some((a) => /max-age=0/i.test(a.trim())))
        this.cookies.delete(k.trim());
      else this.cookies.set(k.trim(), v.join("="));
    }
  }
}

type Res = {
  status: number;
  headers: Record<string, unknown>;
  body: Record<string, any>;
}; // eslint-disable-line @typescript-eslint/no-explicit-any

async function call(
  jar: Jar | null,
  method: "GET" | "POST" | "PUT" | "DELETE",
  url: string,
  body?: unknown,
  headers: Record<string, string> = {},
): Promise<Res> {
  const raw = typeof body === "string";
  const res = await app.inject({
    method,
    url,
    payload:
      body === undefined
        ? undefined
        : raw
          ? (body as string)
          : JSON.stringify(body),
    headers: {
      ...(body === undefined || raw
        ? {}
        : { "content-type": "application/json" }),
      ...(jar ? { cookie: jar.header(), "x-requested-with": "test" } : {}),
      ...ORIGIN,
      ...headers,
    },
  });
  jar?.store(res.headers["set-cookie"] as string | string[] | undefined);
  let parsed: Record<string, any> = {}; // eslint-disable-line @typescript-eslint/no-explicit-any
  try {
    parsed = res.body ? JSON.parse(res.body) : {};
  } catch {
    parsed = { raw: res.body };
  }
  return {
    status: res.statusCode,
    headers: res.headers as Record<string, unknown>,
    body: parsed,
  };
}

function lastLink(kind: string): string {
  const all = mail.join("\n");
  const m = [
    ...all.matchAll(new RegExp(`${kind}\\?([^\\s"\\\\]+)`, "g")),
  ].pop();
  if (!m) throw new Error(`no ${kind} link captured`);
  return m[1];
}

/** Follow an in-app OAuth redirect (mock Stripe/QBO) back into the API. */
async function followCallback(jar: Jar, url: string): Promise<Res> {
  const u = new URL(url);
  return call(jar, "GET", `${u.pathname}${u.search}`);
}

async function signupAndVerify(
  jar: Jar,
  email: string,
  org: string,
): Promise<string> {
  const s = await call(null, "POST", "/auth/signup", {
    email,
    password: "Str0ngPass!",
    name: org,
    organizationName: org,
  });
  expect(s.status).toBe(202);
  const token = new URLSearchParams(lastLink("verify-email")).get("token")!;
  const v = await call(jar, "POST", "/auth/verify-email", { token });
  expect(v.body.signedIn).toBe(true);
  return (await call(jar, "GET", "/me")).body.tenant.id as string;
}

d("Xero integration (mock)", () => {
  const owner = new Jar();
  let tenantId = "";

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
    tenantId = await signupAndVerify(
      owner,
      `xero-${run}@example.com`,
      `Xero Co ${run}`,
    );
  });

  afterAll(async () => {
    await app?.close();
    await db?.closeDb();
  });

  it("connects, imports sales invoices, contacts and payments", async () => {
    const c = await call(owner, "POST", "/integrations/xero/connect");
    expect(c.status).toBe(200);
    const cb = await followCallback(owner, c.body.url);
    expect(cb.status).toBe(302);
    expect(String(cb.headers.location)).toContain("xero=connected");

    const s = await call(owner, "POST", "/integrations/xero/sync");
    expect(s.status).toBe(200);
    expect(s.body).toMatchObject({ mock: true, synced: 3 }); // the draft is skipped

    const list = await call(owner, "GET", "/invoices?limit=100");
    const invoices = (list.body.invoices ?? list.body.items) as {
      source: string;
      externalId: string;
      status: string;
      amountDue: number;
      currency: string;
      customerEmail: string | null;
    }[];
    const xero = invoices
      .filter((i) => i.source === "xero")
      .sort((a, b) => a.externalId.localeCompare(b.externalId));
    expect(
      xero.map((i) => [i.externalId, i.status, i.amountDue, i.currency]),
    ).toEqual([
      ["INV-0101", "open", 125000, "gbp"],
      ["INV-0102", "open", 34000, "gbp"],
      ["INV-0103", "paid", 98000, "gbp"],
    ]);
    // Email missing from the invoice summary comes from the contact lookup.
    expect(xero.find((i) => i.externalId === "INV-0102")?.customerEmail).toBe(
      "office@kestrel.example",
    );

    const pays = await db.servicePool.query<{
      count: number;
      unapplied: string;
    }>(
      `SELECT count(*)::int AS count, COALESCE(SUM(unapplied), 0)::text AS unapplied FROM payments WHERE tenant_id = $1 AND source = 'xero'`,
      [tenantId],
    );
    expect(pays.rows[0]).toEqual({ count: 2, unapplied: "0" });
    // A second sync is idempotent.
    expect((await call(owner, "POST", "/integrations/xero/sync")).status).toBe(
      200,
    );
    const again = await db.servicePool.query<{ count: number }>(
      `SELECT count(*)::int AS count FROM payments WHERE tenant_id = $1 AND source = 'xero'`,
      [tenantId],
    );
    expect(again.rows[0].count).toBe(2);

    const integ = await call(owner, "GET", "/integrations");
    expect(
      integ.body.integrations.find(
        (i: { source: string }) => i.source === "xero",
      ),
    ).toMatchObject({
      status: "active",
      organisation: "Demo Company (Global)",
      writebackEnabled: false,
    });
  });

  it("writes payments collected by AutoCollect back to Xero once write-back is on", async () => {
    const inv = await db.servicePool.query<{ id: string }>(
      `SELECT id FROM invoices WHERE tenant_id = $1 AND source = 'xero' AND external_id = 'x-101'`,
      [tenantId],
    );
    const { markInvoicePaidById } =
      await import("../../src/modules/integrations/ingest.service.js");
    await markInvoicePaidById(tenantId, inv.rows[0].id);
    const wb = async () =>
      (
        await db.servicePool.query<{
          status: string;
          xero_payment_id: string | null;
          amount: string;
        }>(
          `SELECT status, xero_payment_id, amount::text FROM xero_writebacks WHERE tenant_id = $1`,
          [tenantId],
        )
      ).rows;
    expect(await wb()).toEqual([
      { status: "pending", xero_payment_id: null, amount: "125000" },
    ]);

    // Off by default: nothing is sent to Xero.
    await call(owner, "POST", "/integrations/xero/sync");
    expect((await wb())[0].status).toBe("skipped");

    const accounts = await call(owner, "GET", "/integrations/xero/accounts");
    expect(accounts.status).toBe(200);
    expect(accounts.body.accounts).toHaveLength(2);
    expect(
      (
        await call(
          owner,
          "PUT",
          "/integrations/xero/settings",
          { writebackEnabled: true },
          ORIGIN,
        )
      ).status,
    ).toBe(400);
    const on = await call(
      owner,
      "PUT",
      "/integrations/xero/settings",
      {
        writebackEnabled: true,
        paymentAccountId: accounts.body.accounts[0].id,
        paymentAccountName: accounts.body.accounts[0].name,
      },
      ORIGIN,
    );
    expect(on.status).toBe(200);
    expect((await wb())[0].status).toBe("pending");

    await call(owner, "POST", "/integrations/xero/sync");
    const done = (await wb())[0];
    expect(done.status).toBe("done");
    expect(done.xero_payment_id).toMatch(/^xp-mock-/);

    // Xero still reports the invoice open in the mock; ours stays paid, and the payment is booked once.
    const row = await db.servicePool.query<{ status: string }>(
      `SELECT status FROM invoices WHERE id = $1`,
      [inv.rows[0].id],
    );
    expect(row.rows[0].status).toBe("paid");
    const integ = await call(owner, "GET", "/integrations");
    expect(
      integ.body.integrations.find(
        (i: { source: string }) => i.source === "xero",
      ),
    ).toMatchObject({
      writebackEnabled: true,
      paymentAccountName: "Business Bank Account",
    });

    // Collected counts applied cash, not the (now zero) balance: INV-0101 via pay link + INV-0103 paid in Xero.
    const report = await call(
      owner,
      "GET",
      `/reports/monthly?month=${new Date().toISOString().slice(0, 7)}`,
    );
    expect(report.body).toMatchObject({ collected: 223000, invoicesPaid: 2 });
  });

  it("keeps one Xero organisation per workspace", async () => {
    const other = new Jar();
    const otherId = await signupAndVerify(
      other,
      `xero2-${run}@example.com`,
      `Xero Two ${run}`,
    );
    // Pretend our first workspace already holds the organisation the second would connect.
    await db.servicePool.query(
      `UPDATE integrations SET credentials = credentials || jsonb_build_object('xero_tenant_id', $2::text) WHERE tenant_id = $1 AND source = 'xero'`,
      [tenantId, `xero_dev_org_${otherId.slice(0, 8)}`],
    );
    const c = await call(other, "POST", "/integrations/xero/connect");
    const cb = await followCallback(other, c.body.url);
    expect(String(cb.headers.location)).toContain("reason=already_connected");
  });

  it("rejects the webhook when no signing key is configured, and disconnects", async () => {
    expect(
      (await call(null, "POST", "/integrations/xero/webhook", { events: [] }))
        .status,
    ).toBe(404);
    expect(
      (await call(owner, "POST", "/integrations/xero/disconnect")).status,
    ).toBe(200);
    const integ = await call(owner, "GET", "/integrations");
    expect(
      integ.body.integrations.find(
        (i: { source: string }) => i.source === "xero",
      ).status,
    ).toBe("disconnected");
    expect((await call(owner, "POST", "/integrations/xero/sync")).status).toBe(
      400,
    );
  });
});
