import { config } from "../config.js";
import { increment } from "./observability.js";

/**
 * Server-side product analytics (PostHog capture API, no SDK, no browser
 * cookies — the privacy page promises there are no analytics cookies).
 *
 * The distinct id is the workspace id, so funnels are per workspace. Never put
 * PII (names, emails, invoice amounts, customer names) in `properties`.
 * Env-gated: without POSTHOG_KEY this is a no-op. Never throws.
 */
export type ProductEvent = "signup" | "activated" | "first_payment" | "upgrade";

export async function track(
  event: ProductEvent,
  tenantId: string,
  properties: Record<string, string | number | boolean | null> = {},
  at: Date = new Date(),
): Promise<void> {
  increment("autocollect_product_events_total", 1, { event });
  if (!config.posthogKey) return;
  try {
    await fetch(`${config.posthogHost.replace(/\/+$/, "")}/capture/`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        api_key: config.posthogKey,
        event,
        distinct_id: tenantId,
        properties: { ...properties, source: "api", release: config.version },
        timestamp: at.toISOString(),
      }),
      signal: AbortSignal.timeout(3000),
    });
  } catch {
    // Analytics must never break the product.
  }
}
