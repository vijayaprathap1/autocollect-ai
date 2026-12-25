# Implementation plan — profit roadmap

Turns the profit plan (Dec 2026) into engineering sprints. Each sprint is one PR, shippable on its own.
Business tasks that need the founder (accounts, DNS, legal, sales) are in the last section.

Status key: ✅ done · 🔨 in progress · ⏳ next

## Sprint 1 — Pricing v2 ✅ (PR #13)

Goal: price for a $10k → $50k MRR business, aimed at bookkeeping firms.

| Plan | Price | Open invoices | Reminders / month | Seats |
|------|-------|---------------|-------------------|-------|
| Starter | Free | 25 | 50 | 1 |
| Growth | $49 | Unlimited | 1,000 | 3 |
| Pro | $149 | Unlimited | 5,000 | Unlimited |
| Firm (key `agency`) | $399 | Unlimited | 20,000 | Unlimited + white-label |

- [x] `apps/api/src/lib/billing.ts` PLANS updated (display name "Firm", internal key unchanged so no DB migration).
- [x] Landing page plans, billing settings tab, branding gate copy, API error message.
- [x] Integration test updated (Growth grant = 1,000 credits).
- [x] `docs/GO-LIVE.md`: new Stripe prices and how grandfathering works.
- Existing workspaces keep their stored `invoice_limit`; existing Stripe subscribers keep their price
  (plan resolved from `metadata.plan`).
- **Founder action:** create the three new Stripe prices and swap `BILLING_*_PRICE_ID` in Vercel.
- Later: per-client-workspace add-on ($15 over 10) and annual billing (2 months free) via Stripe prices.

## Sprint 2 — Proof: DSO baseline + "paid faster" guarantee 🔨 (branch `feat/dso-guarantee`)

Goal: every workspace can show "you get paid X days faster than before AutoCollect".

- [x] Migration 034: `invoices.paid_at` + `paid_while_tracked`, kept by a trigger (open/paused → paid counts; imported-as-paid does not; reopening clears it). Tenants get `baseline_dso_days` / `baseline_dso_set_at`.
- [x] `lib/dso.ts` (pure, unit-tested): 14-day baseline edit window, 5-invoice minimum, 60-day window, 14-day guarantee.
- [x] `GET /dso`, `PUT /dso/baseline` (admin; locked after 14 days); super-admin `GET /admin/tenants/:id/dso` and audited `PUT /admin/tenants/:id/dso-baseline`.
- [x] Dashboard "Paid-faster tracker" card; dashboard DSO now uses the real paid date.
- [x] Landing: guarantee banner under pricing + FAQ entry with the measurement rules.
- [ ] Founder: add the guarantee terms to the Terms page; decide who handles claims.
- Later: use the provider's own payment date from Stripe/QuickBooks instead of the sync time; measure the baseline automatically from imported payment history.

## Sprint 3 — Activation and measurement ✅ (branch `feat/activation`)

- [x] Dashboard checklist (`GET /onboarding`, derived from real data): import invoices → turn on the sequence → first reminder sent → first invoice paid. Dismissable per workspace.
- [x] PostHog, **server-side** (`POSTHOG_KEY`, no browser SDK so the "no analytics cookies" privacy promise stays true): `signup`, `activated`, `first_payment`, `upgrade`. Workspace id only, no PII.
- [x] Sentry for API and web via one `SENTRY_DSN`: the browser posts to `POST /client-errors` (same-origin, rate-limited, query strings stripped), which forwards to the existing envelope sink.
- [x] Activation nudges to the verified owner at 24 h and 72 h if nothing was sent (`activation` job: hourly on the worker, daily via Vercel cron). Claim-before-send, never repeated, never to workspaces older than 7 / 10 days.
- [ ] Founder: create the PostHog + Sentry projects and set `POSTHOG_KEY` / `SENTRY_DSN` in Vercel (GO-LIVE 9.1b–c).

## Sprint 4 — Firm features ✅

- [x] **Clients page** (`/firm`, `GET /firm/overview`): every workspace the user belongs to with outstanding, overdue, collected this month, replies to review + open disputes, and days to pay; one click switches into a workspace. Shown in the nav to users with several workspaces or on Firm.
- [x] **Bulk client workspaces** (`POST /firm/clients`, CSV `name[,timezone][,report email]`, with a dry-run preview). Firm plan only, up to **25** clients per firm (`FIRM_MAX_CLIENTS`). Clients are linked by `tenants.parent_tenant_id`, owned by the person who created them, copy the firm's currency / send hour / weekend setting.
- [x] **Firm coverage**: while the parent is on Firm, each client gets **Growth limits** (unlimited invoices, 3 seats, 1,000 reminders/month), topped up monthly by the `firm` job. If the firm leaves Firm, clients drop to Starter (`syncFirmClients` in `setTenantPlan`). A client paying for its own subscription is left alone.
- [x] **Monthly report** (`/reports/monthly`, `GET /reports/monthly?month=YYYY-MM`): collected, paid after a reminder, reminders sent, outstanding, overdue, days to pay vs baseline or prior month, largest overdue balances. "Print / Save as PDF" uses the browser print view.
- [x] **Monthly email** on the 1st (`firm` job, hourly on the worker / daily via cron), claimed per workspace and month so it never repeats; skipped for empty months. Recipients default to verified owners/admins, or up to 10 addresses set on the report page (e.g. the client's AP contact). Branded with the firm's name for client workspaces.
- Pricing decision to confirm: Firm = $399 covering up to 25 client workspaces at Growth limits. Change `FIRM_MAX_CLIENTS` / `FIRM_CLIENT_PLAN` in `apps/api/src/lib/billing.ts` and the pricing copy if you want a different deal.

## Sprint 5 — Xero integration ✅

- [x] **OAuth 2.0 connect** (`/integrations/xero/connect|callback`) with Xero's granular scopes; tokens encrypted; the rotating refresh token is refreshed under a row lock so two syncs never spend it twice. One Xero organisation per workspace (a second workspace is refused).
- [x] **Sync** (`xero-sync` job every 15 min, also via `/cron/dunning`, plus "Sync now"): sales invoices (AUTHORISED / PAID / VOIDED; drafts skipped), contacts (emails looked up when the invoice omits them), customer payments into the cash ledger. Incremental via `If-Modified-Since`; 429s stop the run and retry next cycle.
- [x] **Payment write-back**: when a Xero invoice is paid through an AutoCollect pay link, a `xero_writebacks` row is queued and the sync records the payment in Xero, in the bank account chosen in Settings (off by default; up to 5 attempts; turning it on retries skipped ones). Payments we wrote are not imported back.
- [x] **Webhooks** (`/integrations/xero/webhook`, HMAC-verified, 401 on a bad signature as Xero requires): flag the connection and queue a sync.
- [x] Invoice numbers: new `invoices.display_number` (Xero's INV-0001) is shown in reminders, replies, activity and lists instead of the provider id.
- [x] Fix found on the way: "collected" in the Clients page and monthly report now counts applied cash (paid invoices end with `amount_due` 0 after cash application).
- Founder: register the Xero app and set `XERO_CLIENT_ID` / `XERO_CLIENT_SECRET` (GO-LIVE → Phase 10 → Xero). App Store certification is needed beyond 25 connected organisations.

## Sprint 6 — Trust and listings ✅

- [x] Public `/security` page: RLS isolation, encryption, 2FA, OAuth and webhooks, AI (no training), data location, audit trail, export and deletion, vulnerability reporting. Every claim was checked against the code.
- [x] `/dpa` page: a GDPR Art. 28 DPA, part of the Terms, with SCCs and UK addendum by reference, a 14-day sub-processor notice, breach notice within 72h where feasible, and 30-day deletion. **The founder should have it reviewed by a lawyer.**
- [x] `/.well-known/security.txt` (also served in single-container mode).
- [x] Footer links Security and DPA. An optional **Status** link appears when `VITE_STATUS_URL` is set at build time.
- [x] Privacy Policy corrected: data location is South Korea (Seoul), not the US; added the Xero, Anthropic, Upstash, Sentry and PostHog sub-processors and a server-side analytics note. One `DATA_LOCATION` constant feeds every page.
- [x] Marketplace listing copy, screenshot shot list, and Xero / Intuit certification answers in [LISTINGS.md](LISTINGS.md).

## Founder track (not code)

The full, current checklist lives in [FOUNDER-TODO.md](FOUNDER-TODO.md).

- [x] Merge PRs #12–#15 to production.
- [x] Create the $49 / $149 / $399 Stripe prices (botly test mode) and update Vercel env.
- Rotate the exposed OpenAI key; fix `OPENAI_API_KEY =` in `.env.local`.
- Domain, business email, SPF / DKIM / DMARC, Postmark custom return-path.
- Register the company, bank account, legal pages review.
- Demo video, one-pager, Calendly, CRM; start 3 hours/day outreach.
