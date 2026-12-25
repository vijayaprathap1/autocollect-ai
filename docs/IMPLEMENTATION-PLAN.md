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

## Sprint 4 — Firm features ⏳

- Firm dashboard: for users in several organisations, one overview of all client workspaces (overdue, collected this month, needs review), using the existing `switch-organization` membership model.
- Monthly client report email/PDF: "We collected $X for you this month" with DSO trend.
- Bulk workspace creation for firms (CSV of clients).

## Sprint 5 — Xero integration ⏳

- OAuth 2.0 connect, invoice + contact sync, payment write-back, modelled on the QuickBooks module.
- Job-queue sync job; webhook support if available.
- Marketplace listing requirements (Xero App Store).

## Sprint 6 — Trust and listings ⏳

- Public `/security` page (encryption, Postgres RLS isolation, data location, AI provider does not train on data).
- `/dpa` page (founder supplies reviewed legal text).
- Status page link in the footer.
- QuickBooks / Xero / Stripe marketplace listing assets.

## Founder track (not code)

The full, current checklist lives in [FOUNDER-TODO.md](FOUNDER-TODO.md).

- [x] Merge PRs #12–#15 to production.
- [x] Create the $49 / $149 / $399 Stripe prices (botly test mode) and update Vercel env.
- Rotate the exposed OpenAI key; fix `OPENAI_API_KEY =` in `.env.local`.
- Domain, business email, SPF / DKIM / DMARC, Postmark custom return-path.
- Register the company, bank account, legal pages review.
- Demo video, one-pager, Calendly, CRM; start 3 hours/day outreach.
