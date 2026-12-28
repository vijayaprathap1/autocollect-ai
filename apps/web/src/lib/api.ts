import { useMutation, type UseMutationOptions } from "@tanstack/react-query";
import { useToast } from "@/components/ui";

export const API_BASE: string = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, "") ?? "/api";
/** Cross-origin API (split-domain deploy) needs `include` so the session cookie is sent. */
const CREDENTIALS: RequestCredentials = /^https?:\/\//.test(API_BASE) ? "include" : "same-origin";

export type ApiErrorBody = { error: { code: string; message: string; requestId?: string } };

export class ApiClientError extends Error {
  status: number;
  code: string;
  requestId?: string;
  constructor(status: number, code: string, message: string, requestId?: string) {
    super(message);
    this.status = status;
    this.code = code;
    this.requestId = requestId;
  }
}

/** Absolute URL for top-level navigations to the API (OAuth starts, etc.). */
export function apiUrl(path: string): string {
  return `${API_BASE}${path}`;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const hasJsonBody = typeof init.body === "string";
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...init,
      credentials: CREDENTIALS,
      headers: {
        // Required by the API's CSRF protection for authenticated writes.
        "x-requested-with": "autocollect-web",
        ...(hasJsonBody ? { "content-type": "application/json" } : {}),
        ...init.headers,
      },
    });
  } catch {
    throw new ApiClientError(0, "NETWORK_ERROR", "Can't reach the server. Check your connection and try again.");
  }
  if (!res.ok) {
    let body: ApiErrorBody | null = null;
    try {
      body = (await res.json()) as ApiErrorBody;
    } catch {
      /* non-JSON error */
    }
    const message =
      body?.error?.message ??
      (res.status >= 500 ? "Something went wrong on our side. Please try again." : `Request failed (${res.status})`);
    throw new ApiClientError(res.status, body?.error?.code ?? "HTTP_ERROR", message, body?.error?.requestId);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: "POST", body: body === undefined ? undefined : JSON.stringify(body) }),
  put: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: "PUT", body: body === undefined ? undefined : JSON.stringify(body) }),
  patch: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: "PATCH", body: body === undefined ? undefined : JSON.stringify(body) }),
  del: <T>(path: string) => request<T>(path, { method: "DELETE" }),
};

// ─── Me / auth ──────────────────────────────────────────────────────────────

export type TenantBranding = {
  appName?: string;
  logoUrl?: string;
  primaryColor?: string;
  hideBranding?: boolean;
  businessAddress?: string;
};

export type Role = "owner" | "admin" | "manager" | "collector" | "viewer" | "member";

export type MeResponse = {
  user: {
    id: string;
    role: Role | null;
    email: string;
    displayName: string | null;
    isSuperAdmin: boolean;
    sessionType?: "tenant" | "admin";
    organizationCount: number;
    twoFactorEnabled?: boolean;
  };
  tenant: {
    id: string;
    name: string;
    slug: string;
    tone: "friendly" | "professional" | "firm";
    emailDomain: string | null;
    currency: string;
    timezone: string;
    sendHour: number;
    skipWeekends: boolean;
    replyNotifications: boolean;
    plan: string;
    planName: string;
    invoiceLimit: number | null;
    seatLimit: number | null;
    seatsUsed: number;
    branding: TenantBranding;
    workflowEnabled: boolean;
    hasUnapprovedTemplates: boolean;
    invoiceCount: number;
    creditBalance: number;
    creditsPerMonth: number;
    stripeConnected: boolean;
    subscription: { status: string; currentPeriodEnd: string | null; cancelAtPeriodEnd: boolean; canManageBilling: boolean };
  } | null;
  templates: { approvedTemplates: number; totalTemplates: number };
};

export const fetchMe = () => api.get<MeResponse>("/me");

export type Providers = { password: boolean; google: boolean; stripe?: boolean; signup: boolean };

/** Approve the default reminder templates and turn the default workflow on. */
export const startReminders = () =>
  api.post<{ ok: boolean; workflowId: string; steps: number; templatesApproved: number }>("/onboarding/start-reminders", {});
export const getProviders = () => api.get<Providers>("/auth/providers");

export type LoginResult = { ok: boolean; twoFactorRequired?: boolean; challengeToken?: string };
export const login = (email: string, password: string, rememberMe: boolean) =>
  api.post<LoginResult>("/auth/login", { email, password, rememberMe });
export const verifyTwoFactor = (challengeToken: string, code: string) =>
  api.post<{ ok: boolean }>("/auth/2fa/verify", { challengeToken, code });
export const setupTwoFactor = () => api.post<{ secret: string; otpauthUrl: string }>("/auth/2fa/setup", {});
export const enableTwoFactor = (code: string) =>
  api.post<{ ok: boolean; recoveryCodes: string[] }>("/auth/2fa/enable", { code });
export const disableTwoFactor = (password: string, code: string) =>
  api.post<{ ok: boolean }>("/auth/2fa/disable", { password, code });
export const regenerateRecoveryCodes = (code: string) =>
  api.post<{ ok: boolean; recoveryCodes: string[] }>("/auth/2fa/recovery", { code });
export const adminLogin = (email: string, password: string) => api.post<LoginResult>("/auth/admin/login", { email, password });
export const signup = (body: { name: string; email: string; password: string; organizationName?: string; timezone?: string }) =>
  api.post<{ ok: boolean; message: string; devVerifyUrl?: string }>("/auth/signup", body);
export const resendVerification = (email: string) =>
  api.post<{ ok: boolean; message: string; devVerifyUrl?: string }>("/auth/resend-verification", { email });
export const verifyEmail = (token: string) => api.post<{ ok: boolean; signedIn: boolean }>("/auth/verify-email", { token });
export const forgotPassword = (email: string) => api.post<{ ok: boolean; message: string }>("/auth/forgot-password", { email });
export const resetPassword = (token: string, password: string) => api.post<{ ok: boolean; message: string }>("/auth/reset-password", { token, password });
export const logout = () => api.post<{ ok: boolean }>("/auth/logout");
export const changePassword = (currentPassword: string, newPassword: string) =>
  api.post<{ ok: boolean; otherSessionsSignedOut: number }>("/auth/change-password", { currentPassword, newPassword });
export const updateProfile = (displayName: string) => api.put<{ ok: boolean; displayName: string }>("/auth/profile", { displayName });

export type SessionDto = { id: string; ip: string | null; userAgent: string | null; createdAt: string; lastSeenAt: string | null; expiresAt: string; current: boolean };
export const getSessions = () => api.get<{ sessions: SessionDto[] }>("/auth/sessions");
export const revokeSession = (id: string) => api.del<{ ok: boolean }>(`/auth/sessions/${id}`);
export const revokeOtherSessions = () => api.post<{ ok: boolean; revoked: number }>("/auth/sessions/revoke-others");

export type OrganizationDto = { id: string; name: string; slug: string; role: Role; current: boolean };
export const getOrganizations = () => api.get<{ organizations: OrganizationDto[] }>("/auth/organizations");
export const switchOrganization = (tenantId: string) => api.post<{ ok: boolean }>("/auth/switch-organization", { tenantId });
export async function createOrganization(name: string): Promise<{ ok: boolean; tenantId: string; tenantSlug: string; role: string }> {
  return api.post("/auth/create-organization", { name });
}

export async function seedDemo(): Promise<{ ok: boolean; customers: number; invoices: number }> {
  return api.post<{ ok: boolean; customers: number; invoices: number }>("/demo/seed");
}

// ─── Settings ───────────────────────────────────────────────────────────────

export type OrganizationSettings = Partial<{
  name: string;
  tone: "friendly" | "professional" | "firm";
  currency: string;
  timezone: string;
  sendHour: number;
  skipWeekends: boolean;
  replyNotifications: boolean;
}>;
export const updateOrganization = (body: OrganizationSettings) => api.put<{ ok: boolean }>("/settings/organization", body);

// ─── Privacy (GDPR) ─────────────────────────────────────────────────────────

/** Download the workspace's data as a JSON file. */
export async function downloadWorkspaceExport(slug: string): Promise<void> {
  const data = await api.get<unknown>("/settings/export");
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `autocollect-${slug}-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
export const deleteWorkspace = (confirmName: string, password: string) =>
  api.post<{ ok: boolean }>("/settings/delete-workspace", { confirmName, password: password || undefined });
export const deleteAccount = (confirmEmail: string, password: string) =>
  api.post<{ ok: boolean }>("/auth/delete-account", { confirmEmail, password: password || undefined });

export async function updateBranding(branding: Partial<TenantBranding>): Promise<{ branding: TenantBranding; plan: string }> {
  return api.put<{ branding: TenantBranding; plan: string }>("/settings/branding", branding);
}

// ─── Integrations ───────────────────────────────────────────────────────────

export type IntegrationDto = {
  id: string;
  source: string;
  status: string;
  createdAt: string;
  accountId: string | null;
  livemode: boolean | null;
  importComplete: boolean | null;
  lastSyncAt: string | null;
  lastError?: string | null;
  /** Xero only */
  organisation?: string | null;
  writebackEnabled?: boolean | null;
  paymentAccountId?: string | null;
  paymentAccountName?: string | null;
};

export type IntegrationsResponse = {
  integrations: IntegrationDto[];
  sms: { enabled: boolean; offered: boolean; mock: boolean; fromNumber: string | null };
  stripe: { mode: "live" | "test" | "mock" };
  /** Whether each accounting connection is set up on this server. */
  providers: { qbo: boolean; xero: boolean };
};

export const getIntegrations = () => api.get<IntegrationsResponse>("/integrations");
export const stripeConnect = () => api.post<{ url: string }>("/integrations/stripe/connect");
export const stripeDisconnect = () => api.post<{ ok: boolean }>("/integrations/stripe/disconnect");
export const qboConnect = () => api.post<{ url: string }>("/integrations/qbo/connect");
export const qboSync = () => api.post<{ synced: number; mock: boolean; lastSyncAt: string }>("/integrations/qbo/sync");
export const qboDisconnect = () => api.post<{ ok: boolean }>("/integrations/qbo/disconnect");
export const xeroConnect = () => api.post<{ url: string }>("/integrations/xero/connect");
export const xeroSync = () => api.post<{ synced: number; mock: boolean; lastSyncAt: string }>("/integrations/xero/sync");
export const xeroDisconnect = () => api.post<{ ok: boolean }>("/integrations/xero/disconnect");
export type XeroAccountDto = { id: string; code: string | null; name: string; currency: string | null };
export const xeroAccounts = () => api.get<{ accounts: XeroAccountDto[] }>("/integrations/xero/accounts");
export const xeroSettings = (s: { writebackEnabled: boolean; paymentAccountId: string | null; paymentAccountName: string | null }) =>
  api.put<{ ok: boolean }>("/integrations/xero/settings", s);

// ─── Customers / invoices ───────────────────────────────────────────────────

export type CustomerDto = {
  id: string;
  name: string | null;
  email: string | null;
  phone: string | null;
  source: string;
  smsOptOut: boolean;
  createdAt: string;
  openCount: number;
  openTotal: number;
  paidCount: number;
};

function qs(params?: Record<string, string | number | undefined>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params ?? {})) if (v !== undefined && v !== "") sp.set(k, String(v));
  const s = sp.toString();
  return s ? `?${s}` : "";
}

export async function getCustomers(params?: { q?: string; limit?: number; offset?: number }) {
  return api.get<{ customers: CustomerDto[]; limit: number; offset: number; hasMore: boolean }>(`/customers${qs(params)}`);
}

export type WorklistItem = {
  id: string;
  name: string | null;
  email: string | null;
  company: string | null;
  segment: string | null;
  riskScore: number;
  collectorUserId: string | null;
  openTotal: number;
  openCount: number;
  daysOverdue: number;
  openDisputes: number;
  brokenPromises: number;
  openTasks: number;
  nextTaskOn: string | null;
  creditStatus?: string;
};
export const getWorklist = () => api.get<{ worklist: WorklistItem[] }>("/worklist");

export type Customer360 = {
  customer: {
    id: string;
    name: string | null;
    email: string | null;
    phone: string | null;
    company: string | null;
    segment: string | null;
    riskScore: number;
    collectorUserId: string | null;
    creditStatus?: string;
    creditLimit?: number | null;
    creditHoldReason?: string | null;
  };
  contacts: { id: string; name: string | null; email: string | null; phone: string | null; role: string; is_primary: boolean }[];
  invoices: { id: string; external_id: string | null; amount_due: number; currency: string; status: string; due_date: string | null; payment_link: string | null }[];
  communications: { id: string; channel: string; status: string; sent_at: string | null; external_id: string | null }[];
  replies: { id: string; classification: string; content: string; promise_date: string | null; created_at: string }[];
  disputes: { id: string; reason_code: string; status: string; summary: string | null; opened_at: string }[];
  promises: { id: string; amount: number; currency: string; promise_date: string; status: string }[];
  tasks: { id: string; title: string; due_on: string | null; status: string; source: string }[];
  payments: { id: string; external_id: string | null; amount: number; currency: string; source: string; invoice_external_id: string | null }[];
};
export const getCustomer = (id: string) => api.get<Customer360>(`/customers/${id}`);
export const updateCustomer = (id: string, body: { segment?: string | null; collectorUserId?: string | null }) =>
  api.patch<{ customer: Customer360["customer"] }>(`/customers/${id}`, body);
export const assignStrategy = (id: string, workflowId: string | null) =>
  api.post<{ ok: boolean }>(`/customers/${id}/strategy`, { workflowId });

export type DisputeListItem = {
  id: string;
  invoice_id: string | null;
  customer_id: string | null;
  reason_code: string;
  status: string;
  summary: string | null;
  customer_name: string | null;
  external_id: string | null;
  amount_due: number | null;
  currency: string | null;
  opened_at: string;
};
export const getDisputes = (status?: string) => api.get<{ disputes: DisputeListItem[] }>(`/disputes${qs({ status })}`);
export const getDispute = (id: string) =>
  api.get<{ dispute: DisputeListItem & { resolution: string | null }; notes: { id: string; body: string; created_at: string; display_name: string | null; email: string | null }[] }>(
    `/disputes/${id}`,
  );
export const updateDispute = (id: string, body: { status?: string; reasonCode?: string; resolution?: string | null; summary?: string | null }) =>
  api.patch(`/disputes/${id}`, body);
export const addDisputeNote = (id: string, body: string) => api.post(`/disputes/${id}/notes`, { body });

export type PromiseListItem = {
  id: string;
  invoice_id: string | null;
  customer_name: string | null;
  external_id: string | null;
  amount: number;
  currency: string;
  promise_date: string;
  status: string;
};
export const getPromises = (status?: string) => api.get<{ promises: PromiseListItem[] }>(`/promises${qs({ status })}`);
export const createPromise = (body: { invoiceId: string; promiseDate: string; amount?: number }) =>
  api.post<{ promise: PromiseListItem }>("/promises", body);

export const getTasks = (params?: { status?: string; mine?: boolean }) =>
  api.get<{ tasks: { id: string; title: string; due_on: string | null; status: string; customer_name: string | null; customer_id: string | null }[] }>(
    `/tasks${qs({ status: params?.status, mine: params?.mine ? "1" : undefined })}`,
  );
export const createTask = (body: { title: string; dueOn?: string; customerId?: string; ownerUserId?: string }) =>
  api.post("/tasks", body);
export const updateTask = (id: string, body: { status?: string; ownerUserId?: string | null; dueOn?: string | null }) =>
  api.patch(`/tasks/${id}`, body);
export const addContact = (customerId: string, body: { name?: string; email?: string; phone?: string; role?: string }) =>
  api.post(`/customers/${customerId}/contacts`, body);
export const deleteContact = (customerId: string, contactId: string) => api.del(`/customers/${customerId}/contacts/${contactId}`);
export const createDispute = (body: { invoiceId: string; reasonCode?: string; summary?: string }) => api.post<{ dispute: { id: string } }>("/disputes", body);
export const createWorkflow = (body: { name: string; segment?: string | null; minRisk?: number | null; maxRisk?: number | null }) =>
  api.post<{ workflow: WorkflowDto }>("/workflows", body);

export type InvoiceDto = {
  id: string;
  customerId: string | null;
  customerName: string | null;
  customerEmail: string | null;
  externalId: string | null;
  source: string;
  amountDue: number;
  currency: string;
  issueDate: string | null;
  dueDate: string | null;
  status: string;
  paymentLink: string | null;
  lineItems: unknown;
  nextStepIndex: number;
  nextStepDueAt: string | null;
  snoozedUntil?: string | null;
  lastPaymentFailure?: { at: string; reason: string | null } | null;
  createdAt: string;
  updatedAt: string;
};

export type InvoiceListResponse = { invoices: InvoiceDto[]; limit: number; offset: number; hasMore: boolean };

export async function getInvoices(params?: { status?: string; source?: string; q?: string; limit?: number; offset?: number }) {
  return api.get<InvoiceListResponse>(`/invoices${qs(params)}`);
}

export type TimelineEntry = {
  id: string;
  kind: "send" | "reply";
  stepIndex: number | null;
  channel: string;
  status: string;
  sentAt: string | null;
  error?: string | null;
  content: string | null;
  classification: string | null;
  promiseDate: string | null;
};

export type InvoiceDetailResponse = { invoice: InvoiceDto; timeline: TimelineEntry[] };

export const getInvoice = (id: string) => api.get<InvoiceDetailResponse>(`/invoices/${id}`);

export type InvoiceAction = "pause" | "resume" | "mark_paid" | "mark_uncollectible" | "reopen" | "send_now";
export async function invoiceAction(id: string, action: InvoiceAction | string): Promise<{ ok: boolean; status: string; sent?: boolean }> {
  return api.post(`/invoices/${id}/actions`, { action });
}

export async function createPayLink(id: string): Promise<{ paymentLink: string }> {
  return api.post<{ paymentLink: string }>(`/invoices/${id}/pay-link`);
}

// ─── Workflows / templates ──────────────────────────────────────────────────

export type WorkflowStepDto = { order: number; delayDays: number; channel: "email" | "sms" | string; templateId: string | null };

export type WorkflowDto = {
  id: string;
  name: string;
  isDefault: boolean;
  enabled: boolean;
  steps: WorkflowStepDto[];
  createdAt: string;
  segment?: string | null;
  minRisk?: number | null;
  maxRisk?: number | null;
  priority?: number;
};

export const getWorkflows = () => api.get<{ workflows: WorkflowDto[]; smsAvailable: boolean }>("/workflows");

export async function updateWorkflow(id: string, body: { enabled?: boolean; name?: string; steps?: WorkflowStepDto[] }): Promise<{ workflow: WorkflowDto }> {
  return api.put<{ workflow: WorkflowDto }>(`/workflows/${id}`, body);
}

export type TemplateDto = {
  id: string;
  stepKey: string;
  subject: string;
  body: string;
  approved: boolean;
  createdAt: string;
  unknownPlaceholders?: string[];
};

export const getTemplates = () => api.get<{ templates: TemplateDto[]; variables?: string[] }>("/templates");

export async function updateTemplate(id: string, body: { subject?: string; body?: string; approved?: boolean }): Promise<{ template: TemplateDto }> {
  return api.put<{ template: TemplateDto }>(`/templates/${id}`, body);
}

export async function draftTemplates(): Promise<{ drafts: { stepKey: string; subject: string; body: string }[] }> {
  return api.post<{ drafts: { stepKey: string; subject: string; body: string }[] }>("/templates/draft");
}

// ─── Dashboard / activity / replies ─────────────────────────────────────────

export type DashboardRangeKey = "7d" | "30d" | "90d";
export type DashboardRange = { from: string; to: string; asOf: string; lastUpdatedAt: string | null };
export type DashboardCurrency = string;
export type DashboardCredits = { balance: number; monthlyAllowance: number; periodStart: string | null; periodEnd: string | null; subscriptionStatus: string | null };

export type DashboardSummaryDto = {
  outstandingTotal: number;
  overdueTotal: number;
  recovered30d: number;
  avgDsoDays: number | null;
  aging: { bucket: string; count: number; amount: number }[];
  openCount: number;
  paidCount30d: number;
  range: DashboardRange;
  currency: DashboardCurrency;
  credits: DashboardCredits;
  cei?: number | null;
  cashCollected?: { date: string; amount: number }[];
  dsoTrend?: { date: string; days: number | null }[];
  disputeKpis?: { open: number; resolvedInRange: number; avgDaysToResolve: number | null };
  promiseKpis?: { open: number; kept: number; broken: number; keptRate: number | null };
};

export const getDashboard = (range: DashboardRangeKey = "30d") => api.get<DashboardSummaryDto>(`/dashboard?range=${range}`);

export type ActivityResponse = {
  audit: { id: string; actor: string; action: string; detail: unknown; createdAt: string }[];
  messages: { id: string; channel: string; status: string; sentAt: string | null; stepIndex: number; invoiceNumber: string | null; customerName: string | null }[];
  replies: { id: string; classification: string; content: string; createdAt: string; invoiceNumber: string | null; customerName: string | null }[];
};

export const getActivity = () => api.get<ActivityResponse>("/activity");
export type SecurityEventDto = {
  id: string;
  actor: string | null;
  action: string;
  method: string | null;
  ip: string | null;
  device: string | null;
  createdAt: string;
};
export const getSecurityLog = () => api.get<{ events: SecurityEventDto[] }>("/activity/security");

export type ReplyInboxItem = {
  id: string;
  invoiceId: string | null;
  content: string;
  classification: string;
  suggestedBody: string | null;
  needsReview: boolean;
  reviewReason: string | null;
  confidence: number | null;
  resolved: boolean;
  createdAt: string;
  customerName: string | null;
  customerEmail: string | null;
  invoiceNumber: string | null;
};

export const getReplies = () => api.get<{ replies: ReplyInboxItem[] }>("/replies");

export async function replyAction(id: string, action: "send" | "regenerate" | "resolve", body?: string) {
  return api.put<{ ok: boolean; action: string; suggestedBody?: string | null }>(`/replies/${id}`, body !== undefined ? { action, body } : { action });
}

// ─── Billing ────────────────────────────────────────────────────────────────

export type PlanDto = {
  key: string;
  name: string;
  monthlyPriceCents: number;
  invoiceLimit: number | null;
  seatLimit: number | null;
  creditsPerMonth: number;
  whiteLabel: boolean;
  available: boolean;
};

export type BillingDto = {
  plan: string;
  planName?: string;
  invoiceLimit: number | null;
  invoicesUsed: number;
  seatLimit?: number | null;
  seatsUsed?: number;
  credits?: { balance: number; perMonth: number; sentLast30Days: number };
  subscription?: { status: string; currentPeriodEnd: string | null; cancelAtPeriodEnd: boolean; managedByStripe: boolean };
  canManageBilling?: boolean;
  mode?: "stripe" | "mock" | "disabled";
  plans?: PlanDto[];
};

export const getBilling = () => api.get<BillingDto>("/billing");
export const billingCheckout = (plan: string) => api.post<{ url: string; plan: string; mode?: string }>("/billing/checkout", { plan });
export const billingPortal = () => api.post<{ url: string }>("/billing/portal");

// ─── Team ───────────────────────────────────────────────────────────────────

export type MemberDto = {
  id: string;
  email: string | null;
  displayName?: string | null;
  role: Role | string;
  createdAt: string;
  lastLoginAt?: string | null;
  isYou?: boolean;
};

export const getMembers = () => api.get<{ members: MemberDto[] }>("/users");
export const changeMemberRole = (id: string, role: Role) => api.put<{ ok: boolean }>(`/users/${id}/role`, { role });
export const removeMember = (id: string) => api.del<{ ok: boolean }>(`/users/${id}`);
export const leaveWorkspace = () => api.post<{ ok: boolean }>("/users/leave");

export type InvitationDto = { id: string; email: string; role: string; status: string; expiresAt: string; createdAt: string };

export const getInvitations = () => api.get<{ invitations: InvitationDto[] }>("/invitations");
export const sendInvitation = (email: string, role = "member") => api.post<{ invitation: InvitationDto }>("/invitations", { email, role });
export const resendInvitation = (id: string) => api.post<{ ok: boolean }>(`/invitations/${id}/resend`);
export const revokeInvitation = (id: string) => api.del<{ ok: boolean }>(`/invitations/${id}`);

export type InvitationPreview = { email: string; role: string; organizationName: string; accountExists: boolean };
export const previewInvitation = (id: string, token: string) =>
  api.get<InvitationPreview>(`/invitations/${encodeURIComponent(id)}/preview?token=${encodeURIComponent(token)}`);
export async function acceptInvitation(id: string, token: string, account?: { displayName: string; password: string }) {
  return api.post<{ ok: boolean; message: string; tenantId: string }>(`/invitations/${encodeURIComponent(id)}/accept`, { token, ...account });
}

// ─── CSV import ─────────────────────────────────────────────────────────────

export type CsvImportResult = {
  imported: number;
  failed: number;
  total: number;
  errors: { row: number; error: string }[];
  mapping?: Record<string, string>;
};

export async function importCsv(file: File, opts: { dateFormat?: "mdy" | "dmy" } = {}): Promise<CsvImportResult> {
  const fd = new FormData();
  if (opts.dateFormat) fd.append("dateFormat", opts.dateFormat);
  fd.append("file", file);
  return request<CsvImportResult>("/integrations/csv/import", { method: "POST", body: fd });
}

// ─── Mutation helper ────────────────────────────────────────────────────────

export function useApiMutation<TData, TVariables, TError extends ApiClientError, TContext = unknown>(
  mutationFn: (vars: TVariables) => Promise<TData>,
  options?: Omit<UseMutationOptions<TData, TError, TVariables, TContext>, "mutationFn" | "onError">,
) {
  const { showToast } = useToast();
  return useMutation<TData, TError, TVariables, TContext>({
    mutationFn,
    ...options,
    onError: (error) => showToast(error.message, "error"),
  });
}

export type CashPayment = { id: string; customer_id: string | null; customer_name: string | null; source: string; external_id: string; amount: number; unapplied: number; currency: string; reference: string | null };
export const getCashPayments = () => api.get<{ payments: CashPayment[] }>("/cash/payments?unapplied=1");
export const recordCash = (body: { customerId?: string | null; externalId: string; amount: number; currency?: string; reference?: string }) =>
  api.post<{ payment: { id: string } }>("/cash/payments", body);
export const cashSuggestions = (id: string) =>
  api.get<{
    suggestions: { invoiceId: string; amount: number; method: string; reason: string; confidence: number; externalId?: string | null }[];
    invoices: { id: string; externalId: string | null; amountDue: number; currency: string }[];
  }>(`/cash/payments/${id}/suggestions`);
export const applyCash = (id: string, lines: { invoiceId: string; amount: number }[], acceptSuggestion = false) =>
  api.post(`/cash/payments/${id}/apply`, { lines, acceptSuggestion });
export const dismissCash = (id: string) => api.post<{ ok: boolean }>(`/cash/payments/${id}/dismiss`);
export async function importCashCsv(file: File): Promise<{ imported: number; failed: number; errors: { row: number; error: string }[] }> {
  const fd = new FormData();
  fd.append("file", file);
  return request("/cash/import", { method: "POST", body: fd });
}
export const getSavedFilters = () => api.get<{ filters: { id: string; name: string; scope: string; query: Record<string, string> }[] }>("/filters");
export const saveFilter = (body: { name: string; scope: "invoices" | "worklist" | "cash" | "disputes"; query: Record<string, string> }) =>
  api.post("/filters", body);
export const deleteFilter = (id: string) => api.del(`/filters/${id}`);
export type CreditReview = { id: string; customer_id: string; customer_name: string | null; status: string; notes: string | null };
export const getCreditReviews = () => api.get<{ reviews: CreditReview[] }>("/credit/reviews");
export const decideCreditReview = (id: string, body: { status: "approved" | "held" | "rejected"; notes?: string }) =>
  api.post(`/credit/reviews/${id}`, body);
export const markNotificationRead = (id: string) => api.post(`/notifications/${id}/read`);

export type CreditRow = { id: string; name: string | null; creditLimit: number | null; creditStatus: string; riskScore: number; exposure: number; recommended: string; reason: string | null };
export const getCredit = () => api.get<{ customers: CreditRow[] }>("/credit/customers");
export const setCredit = (id: string, body: { creditLimit?: number | null; creditStatus?: string; holdReason?: string | null }) =>
  api.patch(`/credit/customers/${id}`, body);

export const getForecast = (grain: "week" | "month" = "week") =>
  api.get<{ grain: string; keepRate: number; buckets: { period: string; expectedCents: number; invoiceCount: number }[] }>(`/forecast?grain=${grain}`);
export const getProcessAnalytics = () =>
  api.get<{ funnel: { bucket: string; count: number; amount: number }[]; collectors: { email: string | null; accounts: number; collected: number }[]; steps: { channel: string; step_index: number; sent: number; engaged: number }[]; bottlenecks: { kind: string; count: number }[] }>("/analytics/process");

export const bulkInvoices = (ids: string[], action: "pause" | "resume") => api.post<{ updated: number }>("/invoices/bulk", { ids, action });
export const exportInvoicesUrl = (format: "csv" | "xls" = "csv", filters?: { status?: string; source?: string; q?: string }) => {
  const params = new URLSearchParams({ format });
  if (filters?.status && filters.status !== "all") params.set("status", filters.status);
  if (filters?.source && filters.source !== "all") params.set("source", filters.source);
  if (filters?.q) params.set("q", filters.q);
  return apiUrl(`/exports/invoices?${params.toString()}`);
};
export const searchWorkspace = (q: string) => api.get<{ customers: { id: string; name: string | null }[]; invoices: { id: string; external_id: string | null }[] }>(`/search?q=${encodeURIComponent(q)}`);
export const getNotifications = () => api.get<{ notifications: { id: string; title: string; body: string | null; href: string | null; read_at: string | null }[] }>("/notifications");

/** Human message for any thrown value. */
export function errorMessage(err: unknown, fallback = "Something went wrong"): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

// ─── "Paid faster" tracker ───────────────────────────────────────────────────

export type DsoProgressDto =
  | { status: "no_baseline" }
  | { status: "collecting"; baselineDays: number; sample: number; needed: number }
  | { status: "ready"; baselineDays: number; currentDays: number; daysFaster: number; sample: number; guaranteeMet: boolean };

export type DsoDto = {
  baselineDays: number | null;
  baselineSetAt: string | null;
  baselineEditable: boolean;
  progress: DsoProgressDto;
  rules: { minSample: number; windowDays: number; guaranteeDays: number; editWindowDays: number };
};

export const getDso = () => api.get<DsoDto>("/dso");
export const setDsoBaseline = (days: number) => api.put<DsoDto>("/dso/baseline", { days });

// ─── Onboarding / activation ────────────────────────────────────────────────

export type OnboardingStepId = "source" | "sequence" | "first_reminder" | "first_payment";
export type OnboardingDto = {
  steps: { id: OnboardingStepId; done: boolean }[];
  completed: number;
  total: number;
  detail: { invoiceCount: number; unapprovedTemplates: number; workflowEnabled: boolean };
};
export const getOnboarding = () => api.get<OnboardingDto>("/onboarding");

// ─── Firm (multi-client) ─────────────────────────────────────────────────
export type FirmWorkspaceDto = {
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
  current: boolean;
};
export type FirmOverviewDto = {
  workspaces: FirmWorkspaceDto[];
  firm: { canAddClients: boolean; reason: string | null; clientCount: number; clientLimit: number; clientPlan: string };
};
export type ClientRowDto = { name: string; timezone?: string; reportEmail?: string };
export const getFirmOverview = () => api.get<FirmOverviewDto>("/firm/overview");
export const previewClients = (csv: string) =>
  api.post<{ rows: ClientRowDto[]; errors: string[]; remaining: number }>("/firm/clients", { csv, dryRun: true });
export const createClients = (csv: string) =>
  api.post<{ created: { id: string; name: string }[]; remaining: number }>("/firm/clients", { csv });

export type MonthlyReportDto = {
  tenantId: string;
  orgName: string;
  firmName: string | null;
  currency: string;
  month: { start: string; end: string; label: string };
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
export type ReportSettingsDto = { enabled: boolean; recipients: string[]; lastSentMonth?: string | null };
export const getMonthlyReport = (month?: string) =>
  api.get<MonthlyReportDto>(`/reports/monthly${month ? `?month=${encodeURIComponent(month)}` : ""}`);
export const getReportSettings = () => api.get<ReportSettingsDto>("/reports/settings");
export const updateReportSettings = (s: ReportSettingsDto) =>
  api.put<ReportSettingsDto>("/reports/settings", { enabled: s.enabled, recipients: s.recipients });
