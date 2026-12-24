# Implementation plan — profit roadmap

Turns the profit plan (Dec 2026) into engineering sprints. Each sprint is one PR, shippable on its own.
Business tasks that need the founder (accounts, DNS, legal, sales) are in the last section.

Status key: ✅ done · 🔨 in progress · ⏳ next

## Sprint 1 — Pricing v2 🔨 (branch `feat/pricing-v2`)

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

## Sprint 2 — Proof: DSO baseline + "paid faster" guarantee ⏳

Goal: every workspace can show "you get paid X days faster than before AutoCollect".

- Migration: `tenant_dso_baselines` (tenant_id, baseline_dso_days, measured_at, invoices_sampled) with RLS + grants.
- Compute baseline from imported paid invoices (issue → paid date) at first import / first sync; recompute rolling 60-day DSO nightly in housekeeping.
- Dashboard card: "Baseline 47 days → now 31 days · 16 days faster".
- Admin view: per-tenant baseline vs current (to honour the guarantee).
- Landing page + pricing: add the guarantee only once this ships (truthfulness rule), with terms in the FAQ and Terms page.
- Unit tests for the DSO maths (pure function in `lib/`).

## Sprint 3 — Activation and measurement ⏳

- In-app onboarding checklist: connect a source → review the sequence → send the first reminder → first payment collected.
- PostHog (env-gated `VITE_POSTHOG_KEY`): signup, activated, first_payment, upgrade events. No PII in event properties.
- Sentry (env-gated `SENTRY_DSN` / `VITE_SENTRY_DSN`) for API and web.
- Activation email nudges at 24 h and 72 h if no reminder was sent.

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

- Merge PR #12; rotate the exposed OpenAI key; fix `OPENAI_API_KEY =` in `.env.local`.
- Create new Stripe prices (Sprint 1) and update Vercel env.
- Domain, business email, SPF / DKIM / DMARC, Postmark custom return-path.
- Register the company, bank account, legal pages review.
- Demo video, one-pager, Calendly, CRM; start 3 hours/day outreach.
