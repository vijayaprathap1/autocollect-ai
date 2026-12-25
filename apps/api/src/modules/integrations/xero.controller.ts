import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { config, isDevLike } from "../../config.js";
import { requireRole } from "../../plugins/tenant.js";
import { servicePool } from "../../lib/db.js";
import { badRequest, notFound } from "../../lib/errors.js";
import { decodeState, encodeState } from "../../lib/oauth.js";
import { extractCookieToken } from "../../lib/auth.js";
import { encryptSecret } from "../../lib/crypto.js";
import { enqueueJob } from "../../lib/job-queue.js";
import {
  XERO_MOCK_TENANT,
  verifyXeroSignature,
  xeroAuthorizeUrl,
  xeroConnections,
  xeroEnabled,
  xeroExchangeCode,
  xeroListBankAccounts,
  xeroMockBankAccounts,
  type XeroTokens,
} from "../../lib/xero.js";
import {
  syncXeroForTenant,
  xeroAccessToken,
  type XeroSettings,
} from "./xero.sync.service.js";

function webBase(): string {
  return config.webOrigin.split(",")[0];
}

export async function xeroRoutes(app: FastifyInstance) {
  /** Begin Xero OAuth. Returns `{ url }` to send the browser to. */
  app.post(
    "/integrations/xero/connect",
    { preHandler: requireRole("admin") },
    async (req) => {
      const sessionToken = extractCookieToken(req);
      if (!sessionToken) throw badRequest("Missing session cookie");
      if (!xeroEnabled && !isDevLike)
        throw badRequest(
          "Xero is not configured on this server",
          "XERO_NOT_CONFIGURED",
        );
      const state = await encodeState(req.user.tenantId, "xero", sessionToken);
      const url = xeroEnabled
        ? xeroAuthorizeUrl(state)
        : `${config.appUrl}/integrations/xero/callback?state=${encodeURIComponent(state)}&code=dev_xero_code`;
      return { url };
    },
  );

  /** OAuth redirect target: exchange the code, pick the organisation, store encrypted tokens. */
  app.get(
    "/integrations/xero/callback",
    { config: { public: true } },
    async (req, reply) => {
      const q = req.query as { code?: string; state?: string; error?: string };
      const fail = (reason: string) =>
        reply.redirect(
          `${webBase()}/settings?tab=integrations&xero=error&reason=${reason}`,
        );
      if (q.error) return fail("cancelled");
      if (!q.code || !q.state) return fail("invalid_request");
      const sessionToken = extractCookieToken(req);
      if (!sessionToken) return fail("signed_out");
      let tenantId: string;
      try {
        tenantId = await decodeState(q.state, "xero", sessionToken);
      } catch {
        return fail("expired");
      }

      let tokens: XeroTokens;
      let org: { tenantId: string; tenantName: string };
      let orgCount = 1;
      try {
        if (xeroEnabled) {
          tokens = await xeroExchangeCode(q.code);
          const orgs = await xeroConnections(tokens.accessToken);
          if (!orgs.length) return fail("no_organisation");
          org = orgs[0];
          orgCount = orgs.length;
        } else {
          if (!isDevLike || q.code !== "dev_xero_code")
            return fail("invalid_request");
          tokens = {
            accessToken: "dev_token",
            refreshToken: "dev_refresh",
            expiresAt: new Date(Date.now() + 1_800_000).toISOString(),
          };
          // Unique per workspace so the one-organisation-per-workspace rule can be exercised locally.
          org = {
            ...XERO_MOCK_TENANT,
            tenantId: `${XERO_MOCK_TENANT.tenantId}_${tenantId.slice(0, 8)}`,
          };
        }
      } catch (err) {
        req.log.error({ err }, "xero token exchange failed");
        return fail("exchange_failed");
      }

      // One Xero organisation feeds one workspace; a second would chase the same customers twice.
      const taken = await servicePool.query(
        `SELECT 1 FROM integrations WHERE source = 'xero' AND status = 'active' AND tenant_id <> $1 AND credentials->>'xero_tenant_id' = $2 LIMIT 1`,
        [tenantId, org.tenantId],
      );
      if (taken.rows[0]) return fail("already_connected");

      await servicePool.query(
        `INSERT INTO integrations (tenant_id, source, status, credentials, settings)
       VALUES ($1, 'xero', 'active', $2::jsonb, '{}'::jsonb)
       ON CONFLICT (tenant_id, source) DO UPDATE
         SET status = 'active', credentials = EXCLUDED.credentials,
             settings = CASE WHEN integrations.credentials->>'xero_tenant_id' = EXCLUDED.credentials->>'xero_tenant_id'
                             THEN COALESCE(integrations.settings, '{}'::jsonb) - 'last_error'
                             ELSE '{}'::jsonb END,
             updated_at = now()`,
        [
          tenantId,
          JSON.stringify({
            xero_tenant_id: org.tenantId,
            xero_tenant_name: org.tenantName,
            access_token: encryptSecret(tokens.accessToken),
            refresh_token: encryptSecret(tokens.refreshToken),
            expires_at: tokens.expiresAt,
          }),
        ],
      );
      await servicePool.query(
        `INSERT INTO audit_log (tenant_id, actor, action, detail) VALUES ($1, 'xero', 'xero_connected', $2::jsonb)`,
        [
          tenantId,
          JSON.stringify({
            organisation: org.tenantName,
            organisations_authorised: orgCount,
          }),
        ],
      );
      const extra = orgCount > 1 ? "&orgs=multiple" : "";
      return reply.redirect(
        `${webBase()}/settings?tab=integrations&xero=connected${extra}`,
      );
    },
  );

  app.post(
    "/integrations/xero/disconnect",
    { preHandler: requireRole("admin") },
    async (req) => {
      const row = await req.db.query(
        `SELECT 1 FROM integrations WHERE tenant_id = $1 AND source = 'xero' AND status <> 'disconnected'`,
        [req.user.tenantId],
      );
      if (!row.rows[0]) throw badRequest("Xero is not connected");
      await req.db.query(
        `UPDATE integrations SET status = 'disconnected', credentials = '{}'::jsonb, updated_at = now() WHERE tenant_id = $1 AND source = 'xero'`,
        [req.user.tenantId],
      );
      await req.db.query(
        `INSERT INTO audit_log (tenant_id, actor, action, detail) VALUES ($1, $2, 'xero_disconnected', '{}'::jsonb)`,
        [req.user.tenantId, req.user.email],
      );
      return { ok: true };
    },
  );

  app.post(
    "/integrations/xero/sync",
    { preHandler: requireRole("admin") },
    async (req) => {
      try {
        const result = await syncXeroForTenant(req.user.tenantId);
        return { ...result, lastSyncAt: new Date().toISOString() };
      } catch (err) {
        throw badRequest(err instanceof Error ? err.message : "Sync failed");
      }
    },
  );

  /** Bank accounts in the connected organisation, for the write-back account picker. */
  app.get(
    "/integrations/xero/accounts",
    { preHandler: requireRole("admin") },
    async (req) => {
      const row = await req.db.query<{ id: string }>(
        `SELECT id FROM integrations WHERE tenant_id = $1 AND source = 'xero' AND status = 'active'`,
        [req.user.tenantId],
      );
      if (!row.rows[0]) throw badRequest("Xero is not connected");
      const accounts = xeroEnabled
        ? await (async () => {
            const auth = await xeroAccessToken(row.rows[0].id);
            return xeroListBankAccounts(auth.token, auth.xeroTenantId);
          })()
        : xeroMockBankAccounts();
      return {
        accounts: accounts.map((a) => ({
          id: a.AccountID,
          code: a.Code ?? null,
          name: a.Name ?? "Bank account",
          currency: a.CurrencyCode ?? null,
        })),
      };
    },
  );

  /** Payment write-back: record payments AutoCollect collects in Xero, into the chosen bank account. */
  app.put(
    "/integrations/xero/settings",
    { preHandler: requireRole("admin") },
    async (req) => {
      const body = z
        .object({
          writebackEnabled: z.boolean(),
          paymentAccountId: z
            .string()
            .trim()
            .min(1)
            .max(64)
            .nullable()
            .optional(),
          paymentAccountName: z.string().trim().max(150).nullable().optional(),
        })
        .parse(req.body ?? {});
      if (body.writebackEnabled && !body.paymentAccountId)
        throw badRequest(
          "Choose the bank account payments should be recorded in",
        );
      const patch: XeroSettings = {
        writeback_enabled: body.writebackEnabled,
        payment_account_id: body.paymentAccountId ?? undefined,
        payment_account_name: body.paymentAccountName ?? undefined,
      };
      const updated = await req.db.query(
        `UPDATE integrations SET settings = (COALESCE(settings, '{}'::jsonb) - 'payment_account_id' - 'payment_account_name') || $2::jsonb, updated_at = now()
        WHERE tenant_id = $1 AND source = 'xero' AND status <> 'disconnected'`,
        [req.user.tenantId, JSON.stringify(patch)],
      );
      if (!updated.rowCount) throw badRequest("Xero is not connected");
      // Turning write-back on retries anything skipped while it was off.
      if (body.writebackEnabled) {
        await req.db.query(
          `UPDATE xero_writebacks SET status = 'pending', attempts = 0, last_error = NULL, updated_at = now()
          WHERE tenant_id = $1 AND status IN ('skipped', 'failed')`,
          [req.user.tenantId],
        );
      }
      await req.db.query(
        `INSERT INTO audit_log (tenant_id, actor, action, detail) VALUES ($1, $2, 'xero_settings', $3::jsonb)`,
        [
          req.user.tenantId,
          req.user.email,
          JSON.stringify({ writeback_enabled: body.writebackEnabled }),
        ],
      );
      return { ok: true };
    },
  );

  /**
   * Xero webhooks (invoice/contact changes). Xero requires 401 for a bad
   * signature and a 2xx within 5 s otherwise, so this only flags the
   * connection and queues a sync.
   */
  app.post(
    "/integrations/xero/webhook",
    { config: { public: true, rawBody: true, rateLimit: false } },
    async (req, reply) => {
      if (!config.xeroWebhookKey)
        throw notFound("Webhook endpoint disabled (XERO_WEBHOOK_KEY not set)");
      const raw = (req as { rawBody?: Buffer | string }).rawBody ?? "";
      if (
        !verifyXeroSignature(
          raw,
          req.headers["x-xero-signature"] as string | undefined,
        )
      )
        return reply.code(401).send();
      const body = (req.body ?? {}) as {
        events?: { tenantId?: string; eventCategory?: string }[];
      };
      const orgIds = [
        ...new Set(
          (body.events ?? [])
            .map((e) => e.tenantId)
            .filter((v): v is string => Boolean(v)),
        ),
      ];
      if (orgIds.length) {
        const flagged = await servicePool.query(
          `UPDATE integrations SET settings = COALESCE(settings, '{}'::jsonb) || jsonb_build_object('sync_requested_at', now()::text)
          WHERE source = 'xero' AND status = 'active' AND credentials->>'xero_tenant_id' = ANY($1::text[])`,
          [orgIds],
        );
        if (flagged.rowCount)
          await enqueueJob(
            "xero-sync",
            {},
            { singletonKey: "xero-sync", maxAttempts: 3 },
          );
      }
      return reply.code(200).send();
    },
  );
}
