import type { Queryable } from "./db.js";

/**
 * Account security events (sign-ins, password and 2FA changes, session
 * revocations) in the per-workspace audit log.
 *
 * Accounts are not tied to one workspace, so an event is written once for
 * every workspace the user is an active member of: each workspace's admins see
 * activity on accounts that can reach their data. Users with no workspace
 * (platform admins, mid-signup) produce no rows.
 */
export const SECURITY_ACTIONS = [
  "sign_in",
  "sign_in_failed",
  "password_changed",
  "password_reset",
  "session_revoked",
  "other_sessions_revoked",
  "two_factor_enabled",
  "two_factor_disabled",
  "recovery_codes_regenerated",
] as const;
export type SecurityAction = (typeof SECURITY_ACTIONS)[number];

export type SignInMethod = "password" | "password+2fa" | "google" | "stripe" | "email_link" | "invite" | "dev";

/** "Chrome on Windows"-style summary, so the log is readable without storing the raw user agent. */
export function describeDevice(userAgent: string | null | undefined): string | null {
  if (!userAgent) return null;
  const ua = userAgent;
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /OPR\/|Opera/.test(ua)
      ? "Opera"
      : /Firefox\//.test(ua)
        ? "Firefox"
        : /Chrome\//.test(ua)
          ? "Chrome"
          : /Safari\//.test(ua)
            ? "Safari"
            : /curl|python|node|axios|Go-http|okhttp/i.test(ua)
              ? "Script"
              : "Browser";
  const os = /iPhone|iPad|iPod/.test(ua)
    ? "iOS"
    : /Android/.test(ua)
      ? "Android"
      : /Windows/.test(ua)
        ? "Windows"
        : /Mac OS X|Macintosh/.test(ua)
          ? "macOS"
          : /Linux/.test(ua)
            ? "Linux"
            : null;
  return os ? `${browser} on ${os}` : browser;
}

export type ClientInfo = { ip?: string | null; userAgent?: string | null };

export async function auditUserEvent(
  client: Queryable,
  userId: string,
  action: SecurityAction,
  info: ClientInfo = {},
  detail: Record<string, string | number | boolean | null> = {},
): Promise<void> {
  await client.query(
    `INSERT INTO audit_log (tenant_id, actor, action, detail)
     SELECT m.tenant_id, u.email, $2, $3::jsonb
       FROM users u
       JOIN memberships m ON m.user_id = u.id AND m.status = 'active'
      WHERE u.id = $1`,
    [userId, action, JSON.stringify({ ...detail, ip: info.ip ?? null, device: describeDevice(info.userAgent) })],
  );
}
