import { createHmac, timingSafeEqual } from "node:crypto";
import { config } from "../config.js";
import { fetchWithTimeout } from "./http.js";

/**
 * Xero OAuth 2.0 + Accounting API client.
 * When XERO_CLIENT_ID/SECRET are unset the app runs in Xero-mock mode: the
 * callback accepts a dev code and sync returns generated invoices.
 *
 * Access tokens live 30 minutes; refresh tokens rotate on every refresh and
 * expire after 60 days unused, so the newest refresh token must always be saved.
 */
export const xeroEnabled = Boolean(
  config.xeroClientId && config.xeroClientSecret,
);

const AUTH_URL = "https://login.xero.com/identity/connect/authorize";
const TOKEN_URL = "https://identity.xero.com/connect/token";
const CONNECTIONS_URL = "https://api.xero.com/connections";
const API_BASE = "https://api.xero.com/api.xro/2.0";

/** Granular scopes (required for Xero apps created from March 2026). */
export const XERO_SCOPES = [
  "offline_access",
  "accounting.invoices",
  "accounting.payments",
  "accounting.contacts.read",
  "accounting.settings.read",
].join(" ");

export function xeroRedirectUri(): string {
  return `${config.appUrl}/integrations/xero/callback`;
}

export function xeroAuthorizeUrl(state: string): string {
  const params = new URLSearchParams({
    response_type: "code",
    client_id: config.xeroClientId,
    redirect_uri: xeroRedirectUri(),
    scope: XERO_SCOPES,
    state,
  });
  return `${AUTH_URL}?${params.toString()}`;
}

/** Thrown when Xero rejects our tokens or the connection was removed (reconnect required). */
export class XeroAuthError extends Error {}
/** Thrown on HTTP 429; the sync stops and retries next cycle. */
export class XeroRateLimitError extends Error {
  constructor(public retryAfterSeconds: number) {
    super(`Xero rate limit reached; retry in ${retryAfterSeconds}s`);
  }
}

export type XeroTokens = {
  accessToken: string;
  refreshToken: string;
  expiresAt: string;
};

const basicAuth = () =>
  "Basic " +
  Buffer.from(`${config.xeroClientId}:${config.xeroClientSecret}`).toString(
    "base64",
  );

async function requestTokens(form: URLSearchParams): Promise<XeroTokens> {
  const res = await fetchWithTimeout(
    TOKEN_URL,
    {
      method: "POST",
      headers: {
        Authorization: basicAuth(),
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: form.toString(),
    },
    config.providerTimeoutMs,
  );
  if (!res.ok) {
    const detail = await res.text();
    if (res.status === 400 && detail.includes("invalid_grant"))
      throw new XeroAuthError("Xero connection expired — reconnect required");
    throw new Error(`Xero token error ${res.status}: ${detail.slice(0, 300)}`);
  }
  const body = (await res.json()) as {
    access_token?: string;
    refresh_token?: string;
    expires_in?: number;
  };
  if (!body.access_token || !body.refresh_token)
    throw new Error("Xero token response missing tokens");
  return {
    accessToken: body.access_token,
    refreshToken: body.refresh_token,
    // Refresh a minute early so a long sync never runs on an expired token.
    expiresAt: new Date(
      Date.now() + ((body.expires_in ?? 1800) - 60) * 1000,
    ).toISOString(),
  };
}

export function xeroExchangeCode(code: string): Promise<XeroTokens> {
  return requestTokens(
    new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: xeroRedirectUri(),
    }),
  );
}

export function xeroRefreshTokens(refreshToken: string): Promise<XeroTokens> {
  return requestTokens(
    new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: refreshToken,
    }),
  );
}

export type XeroConnection = {
  tenantId: string;
  tenantName: string;
  tenantType: string;
};

/** Organisations this token can access (the user picks them on Xero's consent screen). */
export async function xeroConnections(
  accessToken: string,
): Promise<XeroConnection[]> {
  const res = await fetchWithTimeout(
    CONNECTIONS_URL,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: "application/json",
      },
    },
    config.providerTimeoutMs,
  );
  if (res.status === 401 || res.status === 403)
    throw new XeroAuthError(`Xero authorization failed (${res.status})`);
  if (!res.ok) throw new Error(`Xero connections error ${res.status}`);
  const rows = (await res.json()) as XeroConnection[];
  return rows.filter((r) => r.tenantType === "ORGANISATION");
}

async function xeroRequest<T>(
  accessToken: string,
  xeroTenantId: string,
  path: string,
  init: { method?: string; body?: unknown; modifiedSince?: string } = {},
): Promise<T> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${accessToken}`,
    "xero-tenant-id": xeroTenantId,
    Accept: "application/json",
  };
  if (init.body !== undefined) headers["Content-Type"] = "application/json";
  if (init.modifiedSince && !Number.isNaN(Date.parse(init.modifiedSince))) {
    headers["If-Modified-Since"] = new Date(init.modifiedSince)
      .toISOString()
      .slice(0, 19);
  }
  const res = await fetchWithTimeout(
    `${API_BASE}${path}`,
    {
      method: init.method ?? "GET",
      headers,
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    },
    config.providerTimeoutMs,
  );
  if (res.status === 401 || res.status === 403)
    throw new XeroAuthError(`Xero authorization failed (${res.status})`);
  if (res.status === 429)
    throw new XeroRateLimitError(
      Number(res.headers.get("retry-after") ?? 60) || 60,
    );
  if (res.status === 304) return {} as T;
  if (!res.ok) {
    const detail = await res.text();
    throw new Error(
      `Xero API error ${res.status}: ${xeroErrorMessage(detail)}`,
    );
  }
  return (await res.json()) as T;
}

/** Pull the first human-readable validation message out of a Xero error body. */
export function xeroErrorMessage(body: string): string {
  try {
    const parsed = JSON.parse(body) as {
      Message?: string;
      Detail?: string;
      Elements?: { ValidationErrors?: { Message?: string }[] }[];
    };
    const v = parsed.Elements?.flatMap((e) => e.ValidationErrors ?? []).find(
      (e) => e.Message,
    )?.Message;
    return (v ?? parsed.Detail ?? parsed.Message ?? body).slice(0, 300);
  } catch {
    return body.slice(0, 300);
  }
}

// ─── Shapes we read ────────────────────────────────────────────────────────

export type XeroInvoiceLike = {
  InvoiceID: string;
  InvoiceNumber?: string;
  Type?: string;
  Status?: string; // DRAFT | SUBMITTED | AUTHORISED | PAID | VOIDED | DELETED
  Contact?: { ContactID?: string; Name?: string; EmailAddress?: string };
  Date?: string;
  DateString?: string;
  DueDate?: string;
  DueDateString?: string;
  Total?: number;
  AmountDue?: number;
  CurrencyCode?: string;
  Reference?: string;
  LineItems?: {
    Description?: string;
    Quantity?: number;
    LineAmount?: number;
  }[];
};

export type XeroContactLike = {
  ContactID: string;
  Name?: string;
  EmailAddress?: string;
  Phones?: {
    PhoneType?: string;
    PhoneNumber?: string;
    PhoneAreaCode?: string;
    PhoneCountryCode?: string;
  }[];
};

export type XeroPaymentLike = {
  PaymentID: string;
  Date?: string;
  Amount?: number;
  Status?: string; // AUTHORISED | DELETED
  PaymentType?: string;
  Reference?: string;
  CurrencyRate?: number;
  Invoice?: {
    InvoiceID?: string;
    CurrencyCode?: string;
    Contact?: { ContactID?: string };
  };
};

export type XeroAccountLike = {
  AccountID: string;
  Code?: string;
  Name?: string;
  Type?: string;
  Status?: string;
  EnablePaymentsToAccount?: boolean;
  CurrencyCode?: string;
};

// ─── Pure mapping helpers ──────────────────────────────────────────────────

/** Xero dates come as "2026-07-20T00:00:00" (…String) or "/Date(1784505600000+0000)/". Returns YYYY-MM-DD. */
export function xeroDate(value: string | undefined | null): string | null {
  if (!value) return null;
  const iso = /^(\d{4}-\d{2}-\d{2})/.exec(value);
  if (iso) return iso[1];
  const ms = /\/Date\((-?\d+)/.exec(value);
  if (ms) return new Date(Number(ms[1])).toISOString().slice(0, 10);
  return null;
}

/** Decimal currency amount → integer minor units. */
export function toMinor(value: number | string | undefined | null): number {
  const n = Number(value ?? 0);
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}

/** Our invoice status for a Xero sales invoice, or null when it should not be imported (drafts). */
export function mapXeroStatus(
  inv: Pick<XeroInvoiceLike, "Status" | "AmountDue">,
): "open" | "paid" | "void" | null {
  switch (inv.Status) {
    case "AUTHORISED":
      return toMinor(inv.AmountDue) > 0 ? "open" : "paid";
    case "PAID":
      return "paid";
    case "VOIDED":
    case "DELETED":
      return "void";
    default:
      return null; // DRAFT / SUBMITTED are not yet owed
  }
}

/** Verify a Xero webhook: base64 HMAC-SHA256 of the raw body with the webhook key. */
export function verifyXeroSignature(
  rawBody: string | Buffer,
  signature: string | undefined,
  key = config.xeroWebhookKey,
): boolean {
  if (!key || !signature) return false;
  const expected = createHmac("sha256", key).update(rawBody).digest("base64");
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  return a.length === b.length && timingSafeEqual(a, b);
}

// ─── API calls ─────────────────────────────────────────────────────────────

const PAGE_SIZE = 100;
const MAX_PAGES = 100;

/** Sales invoices (ACCREC) changed since `modifiedSince`, all pages. */
export async function xeroListInvoices(
  accessToken: string,
  xeroTenantId: string,
  modifiedSince?: string,
): Promise<XeroInvoiceLike[]> {
  const all: XeroInvoiceLike[] = [];
  const where = encodeURIComponent('Type=="ACCREC"');
  const statuses = "AUTHORISED,PAID,VOIDED,DELETED";
  for (let page = 1; page <= MAX_PAGES; page++) {
    const body = await xeroRequest<{ Invoices?: XeroInvoiceLike[] }>(
      accessToken,
      xeroTenantId,
      `/Invoices?where=${where}&Statuses=${statuses}&page=${page}&pageSize=${PAGE_SIZE}`,
      { modifiedSince },
    );
    const rows = body.Invoices ?? [];
    all.push(...rows);
    if (rows.length < PAGE_SIZE) break;
  }
  return all;
}

/** Contacts by id (for email addresses the invoice summary may omit). */
export async function xeroGetContacts(
  accessToken: string,
  xeroTenantId: string,
  ids: string[],
): Promise<XeroContactLike[]> {
  const out: XeroContactLike[] = [];
  for (let i = 0; i < ids.length; i += 50) {
    const chunk = ids.slice(i, i + 50);
    const body = await xeroRequest<{ Contacts?: XeroContactLike[] }>(
      accessToken,
      xeroTenantId,
      `/Contacts?IDs=${chunk.map(encodeURIComponent).join(",")}`,
    );
    out.push(...(body.Contacts ?? []));
  }
  return out;
}

/** Customer payments (ACCRECPAYMENT) changed since `modifiedSince`. */
export async function xeroListPayments(
  accessToken: string,
  xeroTenantId: string,
  modifiedSince?: string,
): Promise<XeroPaymentLike[]> {
  const all: XeroPaymentLike[] = [];
  const where = encodeURIComponent('PaymentType=="ACCRECPAYMENT"');
  for (let page = 1; page <= MAX_PAGES; page++) {
    const body = await xeroRequest<{ Payments?: XeroPaymentLike[] }>(
      accessToken,
      xeroTenantId,
      `/Payments?where=${where}&page=${page}&pageSize=${PAGE_SIZE}`,
      { modifiedSince },
    );
    const rows = body.Payments ?? [];
    all.push(...rows);
    if (rows.length < PAGE_SIZE) break;
  }
  return all;
}

/** Bank accounts that can receive payments (for the write-back account picker). */
export async function xeroListBankAccounts(
  accessToken: string,
  xeroTenantId: string,
): Promise<XeroAccountLike[]> {
  const where = encodeURIComponent('Type=="BANK"&&Status=="ACTIVE"');
  const body = await xeroRequest<{ Accounts?: XeroAccountLike[] }>(
    accessToken,
    xeroTenantId,
    `/Accounts?where=${where}`,
  );
  return body.Accounts ?? [];
}

/** Record a payment against a Xero invoice. Returns Xero's PaymentID. */
export async function xeroCreatePayment(
  accessToken: string,
  xeroTenantId: string,
  p: {
    invoiceId: string;
    accountId: string;
    date: string;
    amount: number;
    reference: string;
  },
): Promise<string> {
  const body = await xeroRequest<{ Payments?: { PaymentID?: string }[] }>(
    accessToken,
    xeroTenantId,
    "/Payments",
    {
      method: "PUT",
      body: {
        Payments: [
          {
            Invoice: { InvoiceID: p.invoiceId },
            Account: { AccountID: p.accountId },
            Date: p.date,
            Amount: Math.round(p.amount) / 100,
            Reference: p.reference.slice(0, 255),
          },
        ],
      },
    },
  );
  const id = body.Payments?.[0]?.PaymentID;
  if (!id) throw new Error("Xero did not return a payment id");
  return id;
}

// ─── Dev mocks ─────────────────────────────────────────────────────────────

export const XERO_MOCK_TENANT = {
  tenantId: "xero_dev_org",
  tenantName: "Demo Company (Global)",
  tenantType: "ORGANISATION",
};

/** Deterministic mock invoices so the sync flow works with no Xero credentials. */
export function xeroMockInvoices(): XeroInvoiceLike[] {
  return [
    {
      InvoiceID: "x-101",
      InvoiceNumber: "INV-0101",
      Type: "ACCREC",
      Status: "AUTHORISED",
      Contact: {
        ContactID: "xc-1",
        Name: "Harbour Bakery",
        EmailAddress: "accounts@harbour.example",
      },
      DateString: "2026-07-20T00:00:00",
      DueDateString: "2026-08-19T00:00:00",
      Total: 1250,
      AmountDue: 1250,
      CurrencyCode: "GBP",
      LineItems: [
        { Description: "Monthly bookkeeping", Quantity: 1, LineAmount: 1250 },
      ],
    },
    {
      InvoiceID: "x-102",
      InvoiceNumber: "INV-0102",
      Type: "ACCREC",
      Status: "AUTHORISED",
      Contact: { ContactID: "xc-2", Name: "Kestrel Joinery" },
      DateString: "2026-07-28T00:00:00",
      DueDateString: "2026-08-27T00:00:00",
      Total: 640,
      AmountDue: 340,
      CurrencyCode: "GBP",
      LineItems: [{ Description: "Payroll run", Quantity: 1, LineAmount: 640 }],
    },
    {
      InvoiceID: "x-103",
      InvoiceNumber: "INV-0103",
      Type: "ACCREC",
      Status: "PAID",
      Contact: {
        ContactID: "xc-3",
        Name: "Northwind Cafe",
        EmailAddress: "pay@northwind.example",
      },
      DateString: "2026-06-30T00:00:00",
      DueDateString: "2026-07-30T00:00:00",
      Total: 980,
      AmountDue: 0,
      CurrencyCode: "GBP",
      LineItems: [
        { Description: "Year-end accounts", Quantity: 1, LineAmount: 980 },
      ],
    },
    {
      InvoiceID: "x-104",
      InvoiceNumber: "INV-0104",
      Type: "ACCREC",
      Status: "DRAFT",
      Contact: { ContactID: "xc-1", Name: "Harbour Bakery" },
      DateString: "2026-08-01T00:00:00",
      Total: 99,
      AmountDue: 99,
      CurrencyCode: "GBP",
    },
  ];
}

export function xeroMockContacts(): XeroContactLike[] {
  return [
    {
      ContactID: "xc-2",
      Name: "Kestrel Joinery",
      EmailAddress: "office@kestrel.example",
    },
  ];
}

export function xeroMockPayments(): XeroPaymentLike[] {
  return [
    {
      PaymentID: "xp-1",
      Date: "2026-08-02T00:00:00",
      Amount: 300,
      Status: "AUTHORISED",
      PaymentType: "ACCRECPAYMENT",
      Invoice: {
        InvoiceID: "x-102",
        CurrencyCode: "GBP",
        Contact: { ContactID: "xc-2" },
      },
    },
    {
      PaymentID: "xp-2",
      Date: "2026-07-29T00:00:00",
      Amount: 980,
      Status: "AUTHORISED",
      PaymentType: "ACCRECPAYMENT",
      Invoice: {
        InvoiceID: "x-103",
        CurrencyCode: "GBP",
        Contact: { ContactID: "xc-3" },
      },
    },
  ];
}

export function xeroMockBankAccounts(): XeroAccountLike[] {
  return [
    {
      AccountID: "xa-bank-1",
      Code: "090",
      Name: "Business Bank Account",
      Type: "BANK",
      Status: "ACTIVE",
      CurrencyCode: "GBP",
    },
    {
      AccountID: "xa-bank-2",
      Code: "091",
      Name: "Business Savings Account",
      Type: "BANK",
      Status: "ACTIVE",
      CurrencyCode: "GBP",
    },
  ];
}
