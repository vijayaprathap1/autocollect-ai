import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { captureException } from "../../lib/observability.js";

const Body = z.object({
  message: z.string().min(1).max(500),
  name: z.string().max(80).optional(),
  stack: z.string().max(4000).optional(),
  url: z.string().max(500).optional(),
  release: z.string().max(80).optional(),
  kind: z.enum(["render", "error", "unhandledrejection"]).default("error"),
});

/** Drop query strings and fragments: reset / verify / invite links carry tokens there. */
export function scrubUrl(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  try {
    const u = new URL(raw, "https://x.invalid");
    return u.pathname.slice(0, 200);
  } catch {
    return undefined;
  }
}

/**
 * Browser errors, forwarded to the same Sentry / webhook sink as API errors.
 * Same-origin (no CSP change, no browser SDK, no third-party cookies), public so
 * signed-out pages can report too, and tightly rate limited.
 */
export async function clientErrorRoutes(app: FastifyInstance) {
  app.post(
    "/client-errors",
    {
      config: { public: true, rateLimit: { max: 10, timeWindow: "1 minute" } },
      bodyLimit: 16 * 1024,
    },
    async (req, reply) => {
      const body = Body.parse(req.body);
      const err = new Error(body.message);
      err.name = body.name || "ClientError";
      if (body.stack) err.stack = body.stack;
      await captureException(err, {
        source: "web",
        kind: body.kind,
        path: scrubUrl(body.url),
        webRelease: body.release,
      });
      return reply.code(204).send();
    },
  );
}
