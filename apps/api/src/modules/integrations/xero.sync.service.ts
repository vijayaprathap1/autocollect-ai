import type pg from "pg";
import {
  servicePool,
  withServiceTenant,
  withServiceTransaction,
} from "../../lib/db.js";
import { assertInvoiceCapacity } from "../../lib/billing.js";
import { recordPayment } from "../../lib/cash-ledger.js";
import { isProduction } from "../../config.js";
import { decryptSecret, encryptSecret } from "../../lib/crypto.js";
import {
  XeroAuthError,
  mapXeroStatus,
  toMinor,
  xeroCreatePayment,
  xeroDate,
  xeroEnabled,
  xeroGetContacts,
  xeroListInvoices,
  xeroListPayments,
  xeroMockContacts,
  xeroMockInvoices,
  xeroMockPayments,
  xeroRefreshTokens,
  type XeroInvoiceLike,
  type XeroPaymentLike,
} from "../../lib/xero.js";

/** Minimum gap between scheduled syncs of one connection (a webhook can request one sooner). */
const MIN_SYNC_INTERVAL_MS = 5 * 60 * 1000;
/** Give up on a payment write-back after this many failed attempts. */
export const MAX_WRITEBACK_ATTEMPTS = 5;

export type XeroCredentials = {
  xero_tenant_id?: string;
  xero_tenant_name?: string;
  access_token?: string;
  refresh_token?: string;
  expires_at?: string;
};
export type XeroSettings = {
  last_sync_at?: string;
  sync_requested_at?: string;
  writeback_enabled?: boolean;
  payment_account_id?: string;
  payment_account_name?: string;
  last_error?: string;
};
type XeroIntegration = {
  id: string;
  tenant_id: string;
  credentials: XeroCredentials;
  settings: XeroSettings;
};

/**
 * A valid access token for the connection. Xero rotates the refresh token on
 * every use, so the refresh runs under a row lock: two concurrent syncs never
 * spend the same refresh token (the loser would get invalid_grant).
 */
export async function xeroAccessToken(
  integrationId: string,
): Promise<{ token: string; xeroTenantId: string }> {
  if (!xeroEnabled) return { token: "dev_token", xeroTenantId: "xero_dev_org" };
  return withServiceTransaction(async (client) => {
    const row = await client.query<{ credentials: XeroCredentials }>(
      `SELECT credentials FROM integrations WHERE id = $1 FOR UPDATE`,
      [integrationId],
    );
    const c = row.rows[0]?.credentials ?? {};
    if (!c.xero_tenant_id || !c.access_token || !c.refresh_token)
      throw new XeroAuthError("Xero is not connected");
    if (c.expires_at && Date.parse(c.expires_at) > Date.now()) {
      return {
        token: decryptSecret(c.access_token),
        xeroTenantId: c.xero_tenant_id,
      };
    }
    const fresh = await xeroRefreshTokens(decryptSecret(c.refresh_token));
    await client.query(
      `UPDATE integrations SET credentials = $2::jsonb, updated_at = now() WHERE id = $1`,
      [
        integrationId,
        JSON.stringify({
          ...c,
          access_token: encryptSecret(fresh.accessToken),
          refresh_token: encryptSecret(fresh.refreshToken),
          expires_at: fresh.expiresAt,
        }),
      ],
    );
    return { token: fresh.accessToken, xeroTenantId: c.xero_tenant_id };
  });
}

async function upsertXeroInvoice(
  tenantId: string,
  inv: XeroInvoiceLike,
  emailByContact: Map<string, string>,
): Promise<boolean> {
  const status = mapXeroStatus(inv);
  if (!status) return false;
  await withServiceTenant(tenantId, async (client) => {
    const amountDue =
      status === "open" ? toMinor(inv.AmountDue) : toMinor(inv.Total);
    if (status === "open")
      await assertInvoiceCapacity(client, tenantId, "xero", inv.InvoiceID);

    let customerId: string | null = null;
    const contactId = inv.Contact?.ContactID;
    if (contactId) {
      const email =
        inv.Contact?.EmailAddress || emailByContact.get(contactId) || null;
      const cu = await client.query<{ id: string }>(
        `INSERT INTO customers (tenant_id, source, external_id, name, email)
         VALUES ($1, 'xero', $2, $3, $4)
         ON CONFLICT (tenant_id, source, external_id)
         DO UPDATE SET name = COALESCE(EXCLUDED.name, customers.name),
                       email = COALESCE(EXCLUDED.email, customers.email)
         RETURNING id`,
        [tenantId, contactId, inv.Contact?.Name ?? null, email],
      );
      customerId = cu.rows[0].id;
    }

    const lineItems = (inv.LineItems ?? []).map((l) => ({
      description: l.Description ?? null,
      quantity: l.Quantity ?? 1,
      amount: toMinor(l.LineAmount),
    }));
    await client.query(
      `INSERT INTO invoices (tenant_id, customer_id, external_id, source, display_number,
                             amount_due, currency, issue_date, due_date, status, line_items, workflow_id)
       VALUES ($1, $2, $3, 'xero', $4, $5, $6, $7, $8, $9, $10::jsonb,
               (SELECT id FROM workflows WHERE tenant_id = $1 AND is_default = TRUE LIMIT 1))
       ON CONFLICT (tenant_id, source, external_id)
       -- the balance follows Xero while the invoice is open here; once paid or void here it is final
       DO UPDATE SET amount_due = CASE WHEN EXCLUDED.status = 'open' AND invoices.status NOT IN ('paid', 'void') THEN EXCLUDED.amount_due ELSE invoices.amount_due END,
                     payment_link = CASE
                       WHEN invoices.stripe_payment_link_id IS NOT NULL AND invoices.amount_due IS DISTINCT FROM EXCLUDED.amount_due AND EXCLUDED.status = 'open' THEN NULL
                       ELSE invoices.payment_link
                     END,
                     stripe_payment_link_id = CASE WHEN invoices.amount_due IS DISTINCT FROM EXCLUDED.amount_due AND EXCLUDED.status = 'open' THEN NULL ELSE invoices.stripe_payment_link_id END,
                     payment_link_status = CASE WHEN invoices.stripe_payment_link_id IS NOT NULL AND invoices.amount_due IS DISTINCT FROM EXCLUDED.amount_due AND EXCLUDED.status = 'open' THEN NULL ELSE invoices.payment_link_status END,
                     display_number = COALESCE(EXCLUDED.display_number, invoices.display_number),
                     currency = EXCLUDED.currency,
                     issue_date = EXCLUDED.issue_date,
                     due_date = EXCLUDED.due_date,
                     -- never reopen an invoice someone paused or that was paid here; paid/void in Xero always wins
                     status = CASE WHEN EXCLUDED.status = 'open' AND invoices.status IN ('paused', 'paid') THEN invoices.status
                                   ELSE EXCLUDED.status END,
                     next_step_index = CASE WHEN EXCLUDED.status IN ('paid', 'void') THEN 9999 ELSE invoices.next_step_index END,
                     next_step_due_at = CASE WHEN EXCLUDED.status IN ('paid', 'void') THEN NULL ELSE invoices.next_step_due_at END,
                     customer_id = COALESCE(EXCLUDED.customer_id, invoices.customer_id),
                     line_items = EXCLUDED.line_items,
                     updated_at = now()`,
      [
        tenantId,
        customerId,
        inv.InvoiceID,
        inv.InvoiceNumber ?? null,
        amountDue,
        (inv.CurrencyCode ?? "usd").toLowerCase(),
        xeroDate(inv.DateString ?? inv.Date),
        xeroDate(inv.DueDateString ?? inv.DueDate),
        status,
        JSON.stringify(lineItems),
      ],
    );
  });
  return true;
}

/**
 * Book a Xero customer payment in the cash ledger. Xero's AmountDue is the
 * source of truth for the invoice balance, so this only records and links
 * the receipt — it never reduces the invoice again.
 */
async function upsertXeroPayment(
  tenantId: string,
  payment: XeroPaymentLike,
  ownPaymentIds: Set<string>,
): Promise<void> {
  if (payment.Status === "DELETED" || ownPaymentIds.has(payment.PaymentID))
    return;
  const amount = toMinor(payment.Amount);
  if (amount <= 0) return;
  await withServiceTenant(tenantId, async (client) => {
    const invoice = payment.Invoice?.InvoiceID
      ? (
          await client.query<{ id: string; customer_id: string | null }>(
            `SELECT id, customer_id FROM invoices WHERE tenant_id = $1 AND source = 'xero' AND external_id = $2`,
            [tenantId, payment.Invoice.InvoiceID],
          )
        ).rows[0]
      : undefined;
    const recorded = await recordPayment(client, {
      tenantId,
      customerId: invoice?.customer_id ?? null,
      source: "xero",
      externalId: payment.PaymentID,
      amount,
      currency: (payment.Invoice?.CurrencyCode ?? "usd").toLowerCase(),
      paidAt: xeroDate(payment.Date)
        ? `${xeroDate(payment.Date)}T00:00:00Z`
        : undefined,
      reference: payment.Reference
        ? `Xero payment · ${payment.Reference}`.slice(0, 200)
        : "Xero payment",
    });
    if (!recorded.created || !invoice) return;
    await client.query(
      `INSERT INTO cash_applications (tenant_id, payment_id, invoice_id, amount, method) VALUES ($1, $2, $3, $4, 'exact')`,
      [tenantId, recorded.id, invoice.id, amount],
    );
    await client.query(
      `UPDATE payments SET unapplied = 0 WHERE id = $1 AND tenant_id = $2`,
      [recorded.id, tenantId],
    );
  });
}

/**
 * Send payments AutoCollect collected (Stripe pay links on Xero invoices) to
 * Xero, so the invoice is paid there too. Each row is attempted at most
 * MAX_WRITEBACK_ATTEMPTS times; nothing is written when write-back is off.
 */
export async function processXeroWritebacks(
  integration: { id: string; tenant_id: string; settings: XeroSettings },
  auth: { token: string; xeroTenantId: string } | null,
): Promise<{ done: number; failed: number }> {
  const tenantId = integration.tenant_id;
  const pending = await servicePool.query<{
    id: string;
    amount: string;
    paid_on: string;
    reference: string | null;
    external_id: string;
    attempts: number;
  }>(
    `SELECT w.id, w.amount::text, w.paid_on::text, w.reference, i.external_id, w.attempts
       FROM xero_writebacks w JOIN invoices i ON i.id = w.invoice_id AND i.tenant_id = w.tenant_id
      WHERE w.tenant_id = $1 AND w.status = 'pending'
      ORDER BY w.created_at
      LIMIT 50`,
    [tenantId],
  );
  if (!pending.rows.length) return { done: 0, failed: 0 };
  if (!integration.settings.writeback_enabled) {
    await servicePool.query(
      `UPDATE xero_writebacks SET status = 'skipped', last_error = 'Payment write-back is off', updated_at = now()
        WHERE tenant_id = $1 AND status = 'pending'`,
      [tenantId],
    );
    return { done: 0, failed: 0 };
  }
  const accountId = integration.settings.payment_account_id;
  if (!accountId || !auth) return { done: 0, failed: 0 }; // wait until an account is chosen

  let done = 0;
  let failed = 0;
  for (const w of pending.rows) {
    try {
      const paymentId = xeroEnabled
        ? await xeroCreatePayment(auth.token, auth.xeroTenantId, {
            invoiceId: w.external_id,
            accountId,
            date: w.paid_on,
            amount: Number(w.amount),
            reference: w.reference ?? "AutoCollect payment",
          })
        : `xp-mock-${w.id.slice(0, 8)}`;
      await servicePool.query(
        `UPDATE xero_writebacks SET status = 'done', xero_payment_id = $2, attempts = attempts + 1, last_error = NULL, updated_at = now()
          WHERE id = $1`,
        [w.id, paymentId],
      );
      done += 1;
    } catch (err) {
      if (err instanceof XeroAuthError) throw err;
      const message = (err instanceof Error ? err.message : String(err)).slice(
        0,
        500,
      );
      await servicePool.query(
        `UPDATE xero_writebacks
            SET attempts = attempts + 1, last_error = $2,
                status = CASE WHEN attempts + 1 >= $3 THEN 'failed' ELSE 'pending' END, updated_at = now()
          WHERE id = $1`,
        [w.id, message, MAX_WRITEBACK_ATTEMPTS],
      );
      failed += 1;
    }
  }
  return { done, failed };
}

async function syncOne(integration: XeroIntegration): Promise<number> {
  const tenantId = integration.tenant_id;
  const startedAt = new Date().toISOString();
  const since = integration.settings.last_sync_at;

  let auth: { token: string; xeroTenantId: string } | null = null;
  let invoices: XeroInvoiceLike[];
  let payments: XeroPaymentLike[];
  let contacts = new Map<string, string>();
  if (xeroEnabled) {
    auth = await xeroAccessToken(integration.id);
    invoices = await xeroListInvoices(auth.token, auth.xeroTenantId, since);
    const missing = [
      ...new Set(
        invoices
          .filter((i) => !i.Contact?.EmailAddress && i.Contact?.ContactID)
          .map((i) => i.Contact!.ContactID!),
      ),
    ];
    if (missing.length) {
      const found = await xeroGetContacts(
        auth.token,
        auth.xeroTenantId,
        missing,
      );
      contacts = new Map(
        found
          .filter((c) => c.EmailAddress)
          .map((c) => [c.ContactID, c.EmailAddress!]),
      );
    }
    payments = await xeroListPayments(auth.token, auth.xeroTenantId, since);
  } else {
    if (isProduction) throw new Error("Xero is not configured on this server");
    auth = { token: "dev_token", xeroTenantId: "xero_dev_org" };
    invoices = xeroMockInvoices();
    contacts = new Map(
      xeroMockContacts().map((c) => [c.ContactID, c.EmailAddress ?? ""]),
    );
    payments = xeroMockPayments();
  }

  let imported = 0;
  for (const inv of invoices)
    if (await upsertXeroInvoice(tenantId, inv, contacts)) imported += 1;

  const own = await servicePool.query<{ xero_payment_id: string }>(
    `SELECT xero_payment_id FROM xero_writebacks WHERE tenant_id = $1 AND xero_payment_id IS NOT NULL`,
    [tenantId],
  );
  const ownIds = new Set(own.rows.map((r) => r.xero_payment_id));
  for (const p of payments) await upsertXeroPayment(tenantId, p, ownIds);

  await processXeroWritebacks(integration, auth);

  await servicePool.query(
    `UPDATE integrations
        SET settings = (COALESCE(settings, '{}'::jsonb) - 'last_error' - 'sync_requested_at') || jsonb_build_object('last_sync_at', $2::text),
            status = 'active', updated_at = now()
      WHERE id = $1`,
    [integration.id, startedAt],
  );
  return imported;
}

async function recordSyncError(
  integrationId: string,
  err: unknown,
): Promise<void> {
  await servicePool.query(
    `UPDATE integrations
        SET status = CASE WHEN $3 THEN 'error' ELSE status END,
            settings = COALESCE(settings, '{}'::jsonb) || jsonb_build_object('last_error', $2::text, 'last_error_at', now()::text),
            updated_at = now()
      WHERE id = $1`,
    [
      integrationId,
      (err instanceof Error ? err.message : String(err)).slice(0, 500),
      err instanceof XeroAuthError,
    ],
  );
}

/** Should this connection sync now? Pure. */
export function xeroSyncDue(settings: XeroSettings, now = Date.now()): boolean {
  const last = settings.last_sync_at ? Date.parse(settings.last_sync_at) : 0;
  const requested = settings.sync_requested_at
    ? Date.parse(settings.sync_requested_at)
    : 0;
  return requested > last || now - last >= MIN_SYNC_INTERVAL_MS;
}

/** Sync every active Xero connection that is due (scheduled job). */
export async function syncAllXero(): Promise<{
  tenants: number;
  invoices: number;
}> {
  const rows = await servicePool.query<XeroIntegration>(
    `SELECT ig.id, ig.tenant_id, ig.credentials, COALESCE(ig.settings, '{}'::jsonb) AS settings
       FROM integrations ig JOIN tenants t ON t.id = ig.tenant_id
      WHERE ig.source = 'xero' AND ig.status = 'active' AND t.status = 'active'`,
  );
  let tenants = 0;
  let invoices = 0;
  for (const integration of rows.rows) {
    if (!xeroSyncDue(integration.settings)) continue;
    try {
      invoices += await syncOne(integration);
      tenants += 1;
    } catch (err) {
      await recordSyncError(integration.id, err);
    }
  }
  return { tenants, invoices };
}

/** Manual "Sync now" for one workspace. */
export async function syncXeroForTenant(
  tenantId: string,
): Promise<{ synced: number; mock: boolean }> {
  const row = await servicePool.query<XeroIntegration>(
    `SELECT id, tenant_id, credentials, COALESCE(settings, '{}'::jsonb) AS settings
       FROM integrations WHERE tenant_id = $1 AND source = 'xero' AND status = 'active' LIMIT 1`,
    [tenantId],
  );
  const integration = row.rows[0];
  if (!integration) throw new Error("Xero is not connected");
  try {
    return { synced: await syncOne(integration), mock: !xeroEnabled };
  } catch (err) {
    await recordSyncError(integration.id, err);
    throw err;
  }
}

/**
 * Queue a write-back after AutoCollect collects a Xero invoice (pay link).
 * Idempotent per invoice. `amount` is the balance collected, read before settling
 * (settling applies the cash and zeroes amount_due).
 */
export async function queueXeroWriteback(
  client: pg.PoolClient | typeof servicePool,
  tenantId: string,
  invoiceId: string,
  amount: number,
  reference: string,
): Promise<boolean> {
  if (!(amount > 0)) return false;
  const r = await client.query(
    `INSERT INTO xero_writebacks (tenant_id, invoice_id, amount, paid_on, reference)
     SELECT i.tenant_id, i.id, $3, CURRENT_DATE, $4
       FROM invoices i
      WHERE i.id = $2 AND i.tenant_id = $1 AND i.source = 'xero'
     ON CONFLICT (tenant_id, invoice_id) DO NOTHING`,
    [tenantId, invoiceId, amount, reference],
  );
  return (r.rowCount ?? 0) > 0;
}
