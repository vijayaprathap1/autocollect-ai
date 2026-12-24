import { useId, useState, type InputHTMLAttributes, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Input, cn } from "@/components/ui";
import { apiUrl, getProviders } from "@/lib/api";

/** Split-screen layout shared by every signed-out page: form on the left, product story on the right. */
export function AuthLayout({ title, subtitle, children, footer }: { title: string; subtitle?: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="grid min-h-screen bg-bg lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      <div className="relative flex flex-col px-6 py-8 sm:px-10">
        <Link to="/" className="inline-flex items-center gap-2.5 text-[15px] font-semibold tracking-tight text-ink">
          <BrandMark />
          AutoCollect AI
        </Link>
        <div className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-[380px] animate-rise">
            <h1 className="text-[26px] font-semibold tracking-[-0.02em] text-ink">{title}</h1>
            {subtitle && <p className="mt-1.5 text-sm text-muted">{subtitle}</p>}
            <div className="mt-7">{children}</div>
            {footer && <div className="mt-6 text-sm text-muted">{footer}</div>}
          </div>
        </div>
        <p className="text-xs text-muted">© {new Date().getFullYear()} AutoCollect AI</p>
      </div>
      <AuthShowcase />
    </div>
  );
}

function BrandMark() {
  return (
    <span className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-primary shadow-glow">
      <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 17l5-5 3.5 3.5L20 8" />
        <path d="M15 8h5v5" />
      </svg>
    </span>
  );
}

/** Right-hand brand panel. Everything shown mirrors real product behaviour. */
function AuthShowcase() {
  return (
    <aside className="relative hidden overflow-hidden bg-navy p-12 text-white lg:flex lg:flex-col lg:justify-between">
      <div className="pointer-events-none absolute -right-24 -top-24 h-[420px] w-[420px] rounded-full bg-indigo-500/40 blur-[110px]" />
      <div className="pointer-events-none absolute -bottom-32 -left-20 h-[380px] w-[380px] rounded-full bg-emerald-400/20 blur-[110px]" />
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.07]"
        style={{ backgroundImage: "linear-gradient(white 1px, transparent 1px), linear-gradient(90deg, white 1px, transparent 1px)", backgroundSize: "40px 40px", maskImage: "radial-gradient(70% 60% at 50% 40%, black, transparent)" }}
      />
      <div className="relative">
        <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-medium text-white/70">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> Accounts receivable automation
        </span>
        <h2 className="mt-6 max-w-md text-[34px] font-semibold leading-[1.1] tracking-[-0.02em]">
          Get paid faster,{" "}
          <span className="bg-gradient-to-r from-indigo-300 via-sky-300 to-emerald-300 bg-clip-text text-transparent">without the chasing.</span>
        </h2>
        <p className="mt-4 max-w-md text-[15px] leading-relaxed text-white/60">
          Well-timed reminders with a pay link, AI that reads every reply, and one place to work disputes, promises and cash.
        </p>
      </div>

      {/* Product vignette */}
      <div className="relative mx-auto w-full max-w-md space-y-3">
        <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-4 backdrop-blur-md">
          <div className="flex items-center gap-3">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-amber-400 to-orange-500 text-[11px] font-bold">HP</span>
            <div className="min-w-0 flex-1">
              <div className="text-[13px] font-semibold">Harbor &amp; Pine</div>
              <div className="text-xs text-white/50">Re: Invoice INV-1042</div>
            </div>
            <span className="text-[11px] text-white/40">just now</span>
          </div>
          <p className="mt-3 rounded-xl rounded-tl-sm bg-white/[0.07] px-3 py-2 text-[13px] text-white/80">“Thanks for the nudge, we will pay this on Friday.”</p>
        </div>
        <div className="ml-8 rounded-2xl border border-indigo-300/20 bg-indigo-500/15 p-4 backdrop-blur-md">
          <div className="flex items-center gap-2 text-[12.5px]">
            <span className="flex h-5 w-5 items-center justify-center rounded-md bg-gradient-to-br from-indigo-400 to-fuchsia-500">
              <svg viewBox="0 0 24 24" className="h-3 w-3" fill="none" stroke="white" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3l1.9 5.6L19.5 10l-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.4L12 3z" /></svg>
            </span>
            <span className="font-semibold">Promise to pay</span>
            <span className="ml-auto rounded-full bg-emerald-400/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">Reminders snoozed</span>
          </div>
          <p className="mt-2 text-xs text-white/55">Next reminder only if it is still unpaid the day after the promised date.</p>
        </div>
      </div>

      <ul className="relative grid grid-cols-3 gap-4 border-t border-white/10 pt-6 text-xs text-white/55">
        <li><div className="text-[13px] font-semibold text-white">Stripe &amp; QuickBooks</div>Invoices sync in</li>
        <li><div className="text-[13px] font-semibold text-white">You approve</div>Nothing sends unseen</li>
        <li><div className="text-[13px] font-semibold text-white">Row-level security</div>Isolated workspaces</li>
      </ul>
    </aside>
  );
}

export function Alert({ tone = "error", children }: { tone?: "error" | "success" | "info" | "warning"; children: ReactNode }) {
  const styles = {
    error: "border-danger/30 bg-danger/10 text-danger",
    success: "border-success/30 bg-success/10 text-success",
    info: "border-primary/25 bg-primary/10 text-primary",
    warning: "border-warning/40 bg-warning/10 text-warning",
  }[tone];
  return (
    <div role={tone === "error" ? "alert" : "status"} className={cn("rounded-lg border px-3 py-2.5 text-sm", styles)}>
      {children}
    </div>
  );
}

/** Label + input + hint/error, wired for screen readers. */
export function Field({
  label,
  hint,
  error,
  ...props
}: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: ReactNode; error?: string | null }) {
  const id = useId();
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium text-ink">
        {label}
      </label>
      <Input id={id} aria-invalid={Boolean(error)} aria-describedby={describedBy} {...props} />
      {error ? (
        <p id={`${id}-error`} className="mt-1 text-xs text-danger">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="mt-1 text-xs text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function passwordIssues(pw: string): string[] {
  const issues: string[] = [];
  if (pw.length < 8) issues.push("at least 8 characters");
  if (!/[a-zA-Z]/.test(pw)) issues.push("a letter");
  if (!/[0-9]/.test(pw)) issues.push("a number");
  return issues;
}

function strength(pw: string): { score: number; label: string } {
  let score = 0;
  if (pw.length >= 8) score++;
  if (pw.length >= 12) score++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score++;
  if (/[0-9]/.test(pw)) score++;
  if (/[^a-zA-Z0-9]/.test(pw)) score++;
  const labels = ["Too weak", "Weak", "Fair", "Good", "Strong", "Very strong"];
  return { score, label: labels[score] };
}

/** Password input with show/hide toggle and (optionally) a strength meter + requirements. */
export function PasswordField({
  label = "Password",
  value,
  onChange,
  showStrength = false,
  autoComplete = "current-password",
  error,
  autoFocus,
}: {
  label?: string;
  value: string;
  onChange: (v: string) => void;
  showStrength?: boolean;
  autoComplete?: string;
  error?: string | null;
  autoFocus?: boolean;
}) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const s = strength(value);
  const issues = passwordIssues(value);
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium text-ink">
        {label}
      </label>
      <div className="relative">
        <Input
          id={id}
          type={visible ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete}
          autoFocus={autoFocus}
          required
          maxLength={128}
          aria-invalid={Boolean(error)}
          className="pr-16"
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          className="absolute inset-y-0 right-0 px-3 text-xs font-medium text-muted hover:text-ink"
          aria-label={visible ? "Hide password" : "Show password"}
        >
          {visible ? "Hide" : "Show"}
        </button>
      </div>
      {error && <p className="mt-1 text-xs text-danger">{error}</p>}
      {showStrength && value.length > 0 && (
        <div className="mt-2" aria-live="polite">
          <div className="flex gap-1">
            {[0, 1, 2, 3, 4].map((i) => (
              <span
                key={i}
                className={cn(
                  "h-1 flex-1 rounded-full",
                  i < s.score ? (s.score <= 2 ? "bg-warning" : "bg-success") : "bg-line",
                )}
              />
            ))}
          </div>
          <p className="mt-1 text-xs text-muted">
            {issues.length ? `Needs ${issues.join(", ")}` : `${s.label} password`}
          </p>
        </div>
      )}
    </div>
  );
}

/**
 * "or" divider plus every sign-in option the server has configured (Google,
 * Stripe). Renders nothing when neither is available.
 */
export function SocialSignIn({ mode = "signin" }: { mode?: "signin" | "signup" }) {
  const { data } = useQuery({ queryKey: ["auth-providers"], queryFn: getProviders, staleTime: 5 * 60_000 });
  if (!data?.google && !data?.stripe) return null;
  const verb = mode === "signup" ? "Sign up" : "Continue";
  return (
    <>
      <div className="my-4 flex items-center gap-3 text-xs text-muted">
        <span className="h-px flex-1 bg-line" /> or <span className="h-px flex-1 bg-line" />
      </div>
      <div className="space-y-2">
        {data.google && <GoogleLink label={`${verb} with Google`} />}
        {data.stripe && <StripeLink label={`${verb} with Stripe`} />}
      </div>
      {data.stripe && (
        <p className="mt-2 text-center text-xs text-muted">
          With Stripe, we import your open invoices and stay in sync as they change.
        </p>
      )}
    </>
  );
}

/** Kept for existing callers; prefer SocialSignIn. */
export function GoogleButton({ label = "Continue with Google" }: { label?: string }) {
  const { data } = useQuery({ queryKey: ["auth-providers"], queryFn: getProviders, staleTime: 5 * 60_000 });
  if (!data?.google) return null;
  return (
    <>
      <div className="my-4 flex items-center gap-3 text-xs text-muted">
        <span className="h-px flex-1 bg-line" /> or <span className="h-px flex-1 bg-line" />
      </div>
      <GoogleLink label={label} />
    </>
  );
}

function StripeLink({ label }: { label: string }) {
  return (
    <a
      href={apiUrl("/auth/stripe")}
      className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#635BFF] bg-[#635BFF] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#5249e6]"
    >
      <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
        <rect width="24" height="24" rx="5" fill="#fff" />
        <path
          fill="#635BFF"
          d="M11.1 9.4c0-.6.5-.9 1.3-.9 1.2 0 2.7.4 3.9 1V6.1a10.3 10.3 0 0 0-3.9-.7c-3.2 0-5.3 1.7-5.3 4.5 0 4.4 6 3.7 6 5.6 0 .7-.6 1-1.5 1-1.3 0-3-.5-4.3-1.3v3.6c1.5.6 2.9.9 4.3.9 3.3 0 5.6-1.6 5.6-4.5 0-4.7-6.1-3.9-6.1-5.8z"
        />
      </svg>
      {label}
    </a>
  );
}

function GoogleLink({ label }: { label: string }) {
  return (
    <>
      <a
        href={apiUrl("/auth/google")}
        className="flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-line bg-surface px-4 text-sm font-semibold text-ink shadow-card transition-colors hover:bg-subtle"
      >
        <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
          <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
          <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
          <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.3 0-9.7-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
          <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
        </svg>
        {label}
      </a>
    </>
  );
}

const OAUTH_ERRORS: Record<string, string> = {
  google_cancelled: "Google sign-in was cancelled.",
  google_failed: "Google sign-in failed. Please try again.",
  google_state: "Your sign-in link expired. Please try again.",
  google_unverified: "Your Google email address isn't verified.",
  google_unavailable: "Google sign-in isn't available right now.",
  stripe_cancelled: "Stripe sign-in was cancelled.",
  stripe_failed: "Stripe sign-in failed. Please try again.",
  stripe_state: "Your sign-in link expired. Please try again.",
  stripe_unavailable: "Stripe sign-in isn't available right now.",
  stripe_no_email: "Your Stripe account has no email address. Add one in Stripe, or sign up with email instead.",
  stripe_email_exists:
    "An AutoCollect account already uses your Stripe email. Sign in with that account, then connect Stripe in Settings → Integrations.",
  stripe_account_in_use:
    "This Stripe account is already connected to another AutoCollect workspace. Ask its owner to invite you, or sign in to that workspace.",
  admin_use_password: "Platform admins must sign in with a password on the admin page.",
  account_suspended: "This account has been suspended.",
};

export function oauthErrorMessage(code: string | null): string | null {
  if (!code) return null;
  return OAUTH_ERRORS[code] ?? "Sign-in failed. Please try again.";
}
