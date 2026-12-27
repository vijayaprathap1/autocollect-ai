# Marketplace listings — copy and checklist

Ready-to-paste copy for the Xero App Store, the Intuit QuickBooks App Store and the Stripe
Partner directory, plus the assets each one asks for. The founder submits these; nothing
here is live until then. Check each marketplace's current form, because requirements change.

Public URLs every listing needs (all live):

| What | URL |
|---|---|
| Website | https://autocollect-ai-lake.vercel.app/ (switch to the custom domain once it exists) |
| Privacy policy | …/privacy |
| Terms of service | …/terms |
| Security overview | …/security |
| Data Processing Agreement | …/dpa |
| Support | support@botly.in |
| Vulnerability contact | …/.well-known/security.txt |

## Shared copy

**Name:** AutoCollect AI

**Tagline (≤ 60 chars):** Get paid faster with reminders that write themselves

**Short description (≤ 160 chars):**
Automatic, well-timed payment reminders for your unpaid invoices. AI sorts customer replies,
pauses for disputes and records payments back in your books.

**Long description:**

> Chasing invoices is slow, awkward and easy to forget. AutoCollect AI does it for you.
>
> Connect your accounting system and AutoCollect AI picks up every unpaid invoice. It sends
> polite, escalating reminders by email (and SMS if you want), at the right local time for each
> customer, with a one-click payment link. When customers reply, AI reads the reply: a promise to
> pay snoozes reminders until that date, and a dispute pauses them so your team can step in.
> When an invoice is paid, reminders stop straight away, and the payment is recorded back in
> your books.
>
> - Reminder sequences that start in minutes, with templates you approve
> - Payment links on every reminder
> - AI reply handling: promises, disputes, questions
> - A daily worklist of who to call and why
> - Cash application, forecasts and a monthly "collected for you" report
> - Built for accounting firms too: one login, many client workspaces
>
> Your data is isolated per workspace at the database level, connection tokens are encrypted and
> we never sell data or train AI on it. Read more at /security.

**Categories:** Invoicing / Accounts receivable, Payments, Practice management (for firms)

**Pricing line:** Free plan available. Paid plans from $49/month. Accounting firms $399/month
for up to 25 client workspaces. *(Confirm the Firm deal first — see FOUNDER-TODO.)*

## Screenshots to take (1440×900 or larger, real-looking demo data, no banners)

1. Dashboard: overdue total, collected this month, DSO.
2. Worklist: today's follow-ups.
3. Invoice detail: reminder timeline with a payment link.
4. Replies: an AI-classified promise to pay and a dispute.
5. Settings → Integrations: the Xero or QuickBooks card, connected (use the one for that listing).
6. Monthly report (for firm-focused listings).

Use a workspace with plenty of credits (the low-credit banner must not show) and fictional
customer names. A 60–90 second demo video, connect → first reminder → reply → paid, is
required by Xero and strongly recommended elsewhere.

## Xero App Store

- [ ] App type **Web app**, and production keys set (GO-LIVE → Phase 10 → Xero).
- [ ] An uncertified app can connect up to 25 organisations. Listing needs certification:
      apply in the Xero developer portal → **App Store** → *Become an app partner*.
- [ ] Certification checks (prepare answers):
  - **Sign up / connect:** "Connect Xero" in Settings → Integrations uses the standard Xero
    OAuth consent screen. (Optional extra: "Sign up with Xero".)
  - **Organisation:** one organisation per workspace. If several are authorised, the first is
    used and the user is told. Connecting an organisation already linked elsewhere is refused.
  - **Token handling:** refresh tokens rotate on every use and are stored encrypted. Refresh
    runs under a row lock so it never runs twice. Disconnect deletes the tokens.
  - **Rate limits:** HTTP 429 stops the sync and retries next cycle. Syncs are incremental
    (`If-Modified-Since`), every 15 minutes, plus webhooks.
  - **Data written to Xero:** only Payments (opt-in), into a bank account the user chooses.
  - **Scopes:** `offline_access accounting.invoices accounting.payments accounting.contacts.read accounting.settings.read`.
  - **Webhooks:** signature checked; 401 for a bad signature (intent to receive passes).
- [ ] Listing: copy above, logo (square PNG), screenshots, demo video, support URL,
      privacy URL, pricing, regions (UK, AU, NZ first).

## Intuit QuickBooks App Store

- [ ] Production keys need Intuit's **app assessment** questionnaire (security, data use,
      hosting). Answer from /security and /privacy. Data is hosted in South Korea (Seoul),
      sub-processors are mainly in the US.
- [ ] Listing: copy above, logo, 3–5 screenshots, a short video, support email, "Get app now"
      URL = /signup, Launch URL = /settings?tab=integrations.
- [ ] Scope: `com.intuit.quickbooks.accounting`. Disconnect URL = Settings → Integrations.

## Stripe

There is no listing to file for a Connect-based product. Instead:
- [ ] Connect branding: Stripe Dashboard → Settings → **Connect → Branding**: name, icon,
      colour, so the OAuth screen looks right.
- [ ] Optional: apply to the **Stripe Partner** directory once there are live customers.

## Security questionnaires (all marketplaces and larger customers)

Answer from /security. Facts to reuse:

| Question | Answer |
|---|---|
| Tenant isolation | Postgres row-level security plus explicit workspace filters; least-privilege DB roles |
| Encryption in transit | HTTPS only, HSTS |
| Encryption at rest | Database encrypted by Neon; OAuth tokens and 2FA secrets AES-256-GCM in the application, keys rotatable |
| Passwords | argon2id |
| MFA | TOTP authenticator apps with recovery codes; Google sign-in |
| Hosting / region | Vercel + Neon Postgres, South Korea (Seoul) |
| Backups | Neon point-in-time restore (window set in Neon; see GO-LIVE 3.2) |
| Logging / audit | Per-workspace audit log; admin security log of sign-ins (method, device, IP), failed sign-ins, password/2FA changes and device sign-outs, kept 1 year; error monitoring (Sentry) with emails, phones, card-like numbers and secrets scrubbed |
| Data deletion | Self-serve export and deletion; removed within 30 days |
| AI | OpenAI/Anthropic business APIs, which don't train on API data; AI output is a suggestion |
| Vulnerability reports | support@botly.in, /.well-known/security.txt |
| Pen test / SOC 2 | Not yet. Say so honestly. |
