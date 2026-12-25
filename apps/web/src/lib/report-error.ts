import { API_BASE } from "./api";

/**
 * Forward browser errors to the API (`POST /client-errors`), which sends them
 * to the same Sentry / webhook sink as server errors. Same-origin, so no CSP
 * change and no third-party script. Production builds only; at most 5 reports
 * per page load and never the same message twice.
 */
const MAX_REPORTS = 5;
const seen = new Set<string>();

export function reportError(
  error: unknown,
  kind: "render" | "error" | "unhandledrejection" = "error",
): void {
  if (!import.meta.env.PROD) return;
  const err =
    error instanceof Error
      ? error
      : new Error(typeof error === "string" ? error : "Unknown error");
  const message = (err.message || "Unknown error").slice(0, 500);
  // Noise from extensions and aborted navigations is not actionable.
  if (
    /ResizeObserver loop|Script error\.?$|AbortError|chrome-extension:\/\//i.test(
      `${message} ${err.stack ?? ""}`,
    )
  )
    return;
  if (seen.has(message) || seen.size >= MAX_REPORTS) return;
  seen.add(message);
  try {
    void fetch(`${API_BASE}/client-errors`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-requested-with": "XMLHttpRequest",
      },
      body: JSON.stringify({
        kind,
        message,
        name: err.name?.slice(0, 80),
        stack: err.stack?.slice(0, 4000),
        url: window.location.pathname, // never the query string: it can carry tokens
      }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Reporting must never throw.
  }
}

export function installGlobalErrorReporting(): void {
  window.addEventListener("error", (e) =>
    reportError(e.error ?? e.message, "error"),
  );
  window.addEventListener("unhandledrejection", (e) =>
    reportError(e.reason, "unhandledrejection"),
  );
}
