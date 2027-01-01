import { Link } from "react-router-dom";
import { cn } from "@/components/ui";

/** Shared pieces of the public site (landing, terms, privacy). */

export const CONTACT_EMAIL = "support@botly.in";
/** Public status page (e.g. Better Stack or UptimeRobot). Footer link appears only when set at build time. */
export const STATUS_URL = (import.meta.env.VITE_STATUS_URL as string | undefined)?.trim() || null;

const focusRing = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2";
const btnBase = "inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold transition-all duration-200";
export const btnPrimary = cn(
  btnBase,
  focusRing,
  "bg-primary text-white shadow-[0_8px_24px_-8px_rgb(79_70_229/0.7)] hover:-translate-y-px hover:bg-primary-hover focus-visible:outline-primary",
);
export const btnGhost = cn(btnBase, focusRing, "border border-slate-300 bg-white text-navy hover:border-slate-400 hover:bg-slate-50 focus-visible:outline-primary");
export const btnInverse = cn(
  btnBase,
  focusRing,
  "bg-white text-navy shadow-[0_10px_30px_-10px_rgba(255,255,255,0.45)] hover:-translate-y-px hover:bg-slate-100 focus-visible:outline-white",
);
export const btnOnDark = cn(
  btnBase,
  focusRing,
  "border border-white/15 bg-white/[0.04] text-white backdrop-blur hover:border-white/30 hover:bg-white/10 focus-visible:outline-white",
);

/** The same mark as the app's sidebar and sign-in screens. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "flex h-8 w-8 items-center justify-center rounded-[10px] bg-gradient-to-br from-indigo-500 via-primary to-violet-600 shadow-[0_6px_20px_-6px_rgb(99_102_241/0.8)]",
        className,
      )}
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4 17l5-5 3.5 3.5L20 8" />
        <path d="M15 8h5v5" />
      </svg>
    </span>
  );
}

export function Logo({ light = false }: { light?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5 text-[15px] font-bold tracking-tight", light ? "text-white" : "text-navy")}>
      <LogoMark />
      AutoCollect AI
    </span>
  );
}

export function SiteFooter({ links = [], dark = false, homeTo = "/" }: { links?: { href: string; label: string }[]; dark?: boolean; homeTo?: string }) {
  const linkClass = dark ? "text-slate-400 transition-colors hover:text-white" : "text-muted transition-colors hover:text-ink";
  return (
    <footer className={cn("border-t", dark ? "border-white/10 bg-[#070A14]" : "border-slate-200 bg-white")}>
      <div className="mx-auto grid max-w-6xl gap-10 px-5 lg:px-8 py-14 md:grid-cols-[1.4fr_2fr]">
        <div>
          <Link to={homeTo} aria-label="AutoCollect AI home">
            <Logo light={dark} />
          </Link>
          <p className={cn("mt-4 max-w-xs text-sm leading-relaxed", dark ? "text-slate-400" : "text-muted")}>
            Accounts receivable on autopilot: well-timed reminders, AI reply handling and one place to work every unpaid invoice.
          </p>
        </div>
        <nav aria-label="Footer" className="grid grid-cols-2 gap-10">
          <div>
            <p className={cn("text-xs font-semibold uppercase tracking-[0.14em]", dark ? "text-slate-500" : "text-slate-400")}>Product</p>
            <ul className="mt-4 space-y-2.5 text-sm">
              {links.map((l) => (
                <li key={l.href}>
                  <a href={l.href} className={linkClass}>
                    {l.label}
                  </a>
                </li>
              ))}
              <li>
                <Link to="/login" className={linkClass}>
                  Sign in
                </Link>
              </li>
            </ul>
          </div>
          <div>
            <p className={cn("text-xs font-semibold uppercase tracking-[0.14em]", dark ? "text-slate-500" : "text-slate-400")}>Company</p>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <Link to="/terms" className={linkClass}>
                  Terms
                </Link>
              </li>
              <li>
                <Link to="/privacy" className={linkClass}>
                  Privacy
                </Link>
              </li>
              <li>
                <Link to="/security" className={linkClass}>
                  Security
                </Link>
              </li>
              <li>
                <Link to="/dpa" className={linkClass}>
                  DPA
                </Link>
              </li>
              {STATUS_URL && (
                <li>
                  <a href={STATUS_URL} className={linkClass} target="_blank" rel="noopener noreferrer">
                    Status
                  </a>
                </li>
              )}
              <li>
                <a href={`mailto:${CONTACT_EMAIL}`} className={linkClass}>
                  Contact
                </a>
              </li>
            </ul>
          </div>
        </nav>
      </div>
      <div className={cn("border-t", dark ? "border-white/10" : "border-slate-200")}>
        <div className={cn("mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 lg:px-8 py-6 text-xs", dark ? "text-slate-500" : "text-muted")}>
          <p>&copy; {new Date().getFullYear()} AutoCollect AI. All rights reserved.</p>
          <p>Built for finance teams that would rather not chase.</p>
        </div>
      </div>
    </footer>
  );
}
