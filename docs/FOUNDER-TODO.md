# Founder to-do list

Status as of **25 Dec 2026**. Production: https://autocollect-ai-lake.vercel.app (main `e6ab6df`, Sprints 1–3 live).
Engineering roadmap: [IMPLEMENTATION-PLAN.md](IMPLEMENTATION-PLAN.md). Step-by-step setup: [GO-LIVE.md](GO-LIVE.md).

## Current Stripe setup (for reference)

Production uses the **"botly" Stripe account in _test mode_** (`acct_1UBAsyCBceW5K75j`). No real money is charged yet.

| Plan | Price | Stripe product | Price ID (in Vercel) |
|---|---|---|---|
| Growth | $49 / month | `prod_VfAtw571BvcXgV` | `BILLING_GROWTH_PRICE_ID` = `price_1UqW9VCBceW5K75jRDuiHMbU` |
| Pro | $149 / month | `prod_VfAuWZlVT9iMRf` | `BILLING_PRO_PRICE_ID` = `price_1UqWBYCBceW5K75jo0r0XOpj` |
| Firm (Agency) | $399 / month | `prod_VfAvqBBzKd8zn4` | `BILLING_AGENCY_PRICE_ID` = `price_1UqWDICBceW5K75jU422rTha` |

The old $29 / $59 / $199 prices still exist on the same products. Existing subscribers stay on them (grandfathered).

---

## 1. Do first (this week)

- [ ] **Test checkout end to end.** Sign in on production → Settings → Billing → Growth → pay with test card
      `4242 4242 4242 4242` (any future date, any CVC). Checkout must show **$49/month** and the plan must switch to Growth.
- [ ] **Rotate the exposed OpenAI key** (platform.openai.com → API keys → revoke old, create new) → update
      `OPENAI_API_KEY` in Vercel → redeploy. Also fix the stray space in `OPENAI_API_KEY =` in your local `.env.local`.
- [ ] **Archive the unused sandbox products.** In the Stripe sandbox "Autocollect ai" (`acct_1UBBAcCFOoMkTRP2`), archive
      "AutoCollect AI Growth / Pro / Firm" — they were created by mistake and are not used.
- [ ] **Update Stripe product descriptions** (botly test mode) so they match the new limits:
      Growth 1,000 reminders/mo · 3 seats; Pro 5,000 reminders/mo · unlimited seats; Firm 20,000 reminders/mo · white-label.

## 2. Before charging real customers

- [ ] **Activate botly live mode** (Stripe → "Verify your business": company details, bank account).
- [ ] In **live mode**, create the same three monthly prices ($49 / $149 / $399).
- [ ] In Vercel, switch to live values: `STRIPE_SECRET_KEY` (`sk_live_…`), `STRIPE_WEBHOOK_SECRET`,
      `STRIPE_BILLING_WEBHOOK_SECRET`, `STRIPE_CONNECT_CLIENT_ID`, and the three `BILLING_*_PRICE_ID`s → redeploy.
      (Create live webhook endpoints first — see GO-LIVE.md, Stripe section.)
- [ ] Do one real $49 checkout with your own card, then refund it.
- [ ] **Guarantee terms**: add "Paid 2 weeks faster in 60 days, or 3 months free" to the Terms page (how the baseline is
      measured, the 60-day window, how to claim, that the credit is 3 months of the plan fee). Decide who handles claims.
      Admins can already view/set a workspace's baseline via the platform admin console.
- [ ] Register the company, open a business bank account, have the Terms / Privacy / DPA reviewed.

## 3. Email deliverability

- [ ] Buy a domain (e.g. `autocollect.ai`) and attach it in Vercel → set `APP_URL` / `WEB_ORIGIN` to it.
- [ ] Business email on the domain (Google Workspace / Zoho).
- [ ] Postmark: verify the sending domain, add **SPF, DKIM, DMARC** and a custom return-path. Reminders from a
      `vercel.app` address land in spam.

## 3a. Trust pages (before marketplace listings or larger customers)

- [ ] **Confirm the data location.** The site now says data is stored in **South Korea (Seoul)**, matching `vercel.json`
      (`icn1`, "next to the database"). Check Neon → project → region. If it is different, change `DATA_LOCATION` in
      `apps/web/src/pages/Legal.tsx` and `regions` in `vercel.json`.
- [ ] Have a lawyer review `/dpa` (and `/terms`, `/privacy`) before relying on them with EU/UK customers.
- [ ] Status page: create a free one (Better Stack or UptimeRobot) monitoring `/api/health`, then set `VITE_STATUS_URL`
      in Vercel (Production) and redeploy. A **Status** link appears in the footer.
- [ ] Marketplace submissions: copy, screenshots and certification answers are in [LISTINGS.md](LISTINGS.md).

## 3b. Xero (needed for UK / AU / NZ firms)

- [ ] Create the Xero app and set `XERO_CLIENT_ID` / `XERO_CLIENT_SECRET` in Vercel (GO-LIVE → Phase 10 → Xero), then
      test with the Xero Demo Company.
- [ ] Optional: Xero webhooks → `XERO_WEBHOOK_KEY` (near-instant updates instead of every 15 minutes).
- [ ] Before the 25th connected organisation: apply for **Xero App Store** certification (listing copy, screenshots, demo
      video, security self-assessment, support/privacy URLs). Takes a few weeks — start once the first UK/AU firm signs.

## 3c. QuickBooks Online (US customers)

The integration is built. Until the keys are set, Settings → Integrations shows QuickBooks as "coming soon".

1. [ ] Sign up at **developer.intuit.com** (use the business email) → **Dashboard → Create an app** →
       **QuickBooks Online and Payments**. Name it "AutoCollect AI". Scope: **Accounting** (`com.intuit.quickbooks.accounting`).
2. [ ] **Development → Keys & credentials**: copy the sandbox **Client ID** and **Client Secret**, and add the redirect URI
       `https://autocollect-ai-lake.vercel.app/api/integrations/qbo/callback` (later also the custom-domain version).
3. [ ] Vercel → Settings → Environment Variables (Production): `QBO_CLIENT_ID`, `QBO_CLIENT_SECRET`, `QBO_ENV=sandbox`.
       Redeploy, then Settings → Integrations → Connect QuickBooks with the free **sandbox company** Intuit creates for you.
4. [ ] **Production → App details / compliance questionnaire** (Intuit reviews it before production keys work):
       - Host domain `autocollect-ai-lake.vercel.app` (or the custom domain)
       - Launch URL and Disconnect URL: `https://autocollect-ai-lake.vercel.app/settings?tab=integrations`
       - EULA: `/terms` · Privacy policy: `/privacy` (full URLs)
       - Security answers: see `docs/LISTINGS.md` (encryption, row-level security, OAuth only, no card data stored)
5. [ ] Once approved: copy the **production** Client ID / Secret, add the same redirect URI under production, and set
       `QBO_CLIENT_ID`, `QBO_CLIENT_SECRET`, `QBO_ENV=production` in Vercel. Redeploy. The "coming soon" label goes away by itself.

## 4. Monitoring and analytics (optional, free tiers)

- [ ] **Sentry**: sentry.io → Node.js project → copy DSN → `SENTRY_DSN` in Vercel → redeploy.
      Covers server and browser errors (GO-LIVE 9.1b).
- [ ] **PostHog**: posthog.com → project API key → `POSTHOG_KEY` in Vercel (`POSTHOG_HOST=https://eu.i.posthog.com`
      for an EU project) → redeploy. Build the funnel signup → activated → first_payment → upgrade (GO-LIVE 9.1c).
- [ ] Error alerts: `ERROR_WEBHOOK_URL` (Slack/Discord webhook). Uptime monitor on `/api/ready`.

## 5. Sales (the part that decides whether this works)

- [ ] **Confirm the Firm deal**: $399/month covers up to 25 client workspaces, each with Growth limits. Update the Firm
      card on the pricing page to say so once you agree ("Up to 25 client workspaces").

- [ ] Demo video (2 min), one-page PDF, Calendly link, simple CRM (a spreadsheet is fine).
- [ ] Outreach: 50 bookkeeping firms / fractional CFOs per week (US, UK, AU). Goal: **5 paying customers by day 90**
      (kill rule in the profit plan).
- [ ] No paid ads until 20 paying customers.
- [ ] Run the guarantee: set each new customer's baseline in their first 14 days.

---

## Version 2 — after the first paying clients

Version 1 is **email-only**, on purpose: B2B invoices are mostly paid by accounts teams who work from
email, and every competitor (Chaser, Upflow, Paidnice) treats SMS as a paid extra. Revisit once
clients ask for more channels.

- [ ] **SMS** — already built, switched off. To turn on: set `SMS_ENABLED=true` plus the `TWILIO_*` keys
      (US numbers need A2P 10DLC registration). Before that, make an SMS cost more credits than an
      email (UK/EU texts cost about 5–10¢ each), or charge for SMS separately.
- [ ] **Late fees and statutory interest** (UK late-payment law, EU €40 charge) in reminders.
- [ ] **WhatsApp** — only if you target UK/EU small businesses, India or the Middle East. Needs Meta
      business verification and approved message templates.
- [ ] **Yearly billing** (about 2 months free) and prices in £/€ without VAT for UK/EU (Stripe Tax).

## Engineering still to build (Claude can do these on request)

| Sprint | What | Status |
|---|---|---|
| 1 | Pricing v2 ($49 / $149 / $399, 25-invoice free tier) | ✅ live |
| 2 | Paid-faster tracker + 2-week guarantee | ✅ live |
| 3 | Activation checklist, 24 h / 72 h nudges, PostHog, Sentry | ✅ live (keys pending, see §4) |
| 4 | **Firm features**: Clients page, monthly "we collected $X for you" report + email, bulk client workspaces (25 per firm, Growth limits) | ✅ live |
| 5 | **Xero integration**: OAuth, invoice/contact/payment sync, payment write-back, webhooks | ✅ built (PR pending; needs Xero app keys) |
| 6 | **Trust**: `/security` page, `/dpa` page, security.txt, status page link, marketplace listing copy | ✅ built (PR pending) |
