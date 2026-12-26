import { useQuery } from "@tanstack/react-query";
import { Badge, Card, Spinner } from "@/components/ui";
import { getSecurityLog } from "@/lib/api";
import { timeAgo } from "@/lib/format";

const LABELS: Record<string, string> = {
  sign_in: "Signed in",
  sign_in_failed: "Failed sign-in (wrong password)",
  password_changed: "Changed password",
  password_reset: "Reset password by email",
  session_revoked: "Signed out a device",
  other_sessions_revoked: "Signed out all other devices",
  two_factor_enabled: "Turned on two-factor",
  two_factor_disabled: "Turned off two-factor",
  recovery_codes_regenerated: "Made new recovery codes",
};

const METHODS: Record<string, string> = {
  password: "password",
  "password+2fa": "password + 2FA",
  google: "Google",
  stripe: "Stripe",
  email_link: "email link",
  invite: "invitation",
  dev: "dev login",
};

/** Admin-only: sign-ins and account security changes by members of this workspace. */
export function SecurityLog() {
  const { data, isLoading, error } = useQuery({
    queryKey: ["security-log"],
    queryFn: getSecurityLog,
  });
  return (
    <Card>
      <h2 className="text-lg font-semibold">Security log</h2>
      <p className="mt-1 text-sm text-muted">
        Sign-ins and account security changes by members of this workspace. Kept
        for a year.
      </p>
      {isLoading && <Spinner label="Loading security log…" />}
      {error && (
        <p className="mt-3 text-sm text-danger">{(error as Error).message}</p>
      )}
      {data && data.events.length === 0 && (
        <p className="mt-3 text-sm text-muted">Nothing yet.</p>
      )}
      {data && data.events.length > 0 && (
        <ul className="mt-3 divide-y divide-line">
          {data.events.map((e) => (
            <li
              key={e.id}
              className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2.5 text-sm"
            >
              <span className="flex min-w-0 items-center gap-2">
                {e.action === "sign_in_failed" && (
                  <Badge tone="failed">failed</Badge>
                )}
                <span className="truncate">
                  <span className="font-medium">{e.actor ?? "Unknown"}</span> ·{" "}
                  {LABELS[e.action] ?? e.action}
                  {e.method && e.action === "sign_in"
                    ? ` with ${METHODS[e.method] ?? e.method}`
                    : ""}
                </span>
              </span>
              <span className="text-xs text-muted">
                {[e.device, e.ip].filter(Boolean).join(" · ")}
                {e.device || e.ip ? " · " : ""}
                <time
                  dateTime={e.createdAt}
                  title={new Date(e.createdAt).toLocaleString()}
                >
                  {timeAgo(e.createdAt)}
                </time>
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
