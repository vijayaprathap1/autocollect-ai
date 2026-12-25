import { clsx, type ClassValue } from "clsx";
import type { ButtonHTMLAttributes, HTMLAttributes, ReactNode } from "react";

export function cn(...inputs: ClassValue[]) {
  return clsx(inputs);
}

// ─── Icons ───────────────────────────────────────────────────────────────────
// One stroke icon set (24px grid, 1.7 stroke) used across the app shell and pages.

export const ICONS = {
  home: "M3 10.5L12 3l9 7.5V20a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1v-9.5z",
  invoice: "M7 3h7l5 5v12a1 1 0 01-1 1H7a1 1 0 01-1-1V4a1 1 0 011-1zM14 3v5h5M9 13h6M9 17h4",
  list: "M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01",
  users: "M16 19v-1a4 4 0 00-4-4H7a4 4 0 00-4 4v1M9.5 10a3 3 0 100-6 3 3 0 000 6zM21 19v-1a4 4 0 00-3-3.9M15.5 4.1a3 3 0 010 5.8",
  alert: "M12 9v4M12 17h.01M10.3 3.9L2.6 17.3A2 2 0 004.3 20h15.4a2 2 0 001.7-2.7L13.7 3.9a2 2 0 00-3.4 0z",
  handshake: "M8 12l3 3 6-6M21 12a9 9 0 11-18 0 9 9 0 0118 0z",
  cash: "M3 7h18v10H3zM12 15a3 3 0 100-6 3 3 0 000 6zM6 10v.01M18 14v.01",
  shield: "M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6l8-3z",
  trend: "M3 17l6-6 4 4 8-8M15 7h6v6",
  chart: "M4 20V10M10 20V4M16 20v-7M22 20H2",
  flow: "M6 3v6M6 15v6M18 9v6M6 9a3 3 0 100 6M18 9a3 3 0 100-6M18 21a3 3 0 100-6M8.5 12h4a3 3 0 003-3",
  mail: "M4 6h16v12H4zM4 7l8 6 8-6",
  inbox: "M3 13l3-8h12l3 8v6a1 1 0 01-1 1H4a1 1 0 01-1-1v-6zM3 13h5l1 3h6l1-3h5",
  activity: "M3 12h4l3-8 4 16 3-8h4",
  settings: "M12 15a3 3 0 100-6 3 3 0 000 6zM19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z",
  search: "M11 19a8 8 0 100-16 8 8 0 000 16zM21 21l-4.3-4.3",
  bell: "M18 8a6 6 0 10-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 01-3.4 0",
  sun: "M12 17a5 5 0 100-10 5 5 0 000 10zM12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4",
  moon: "M21 12.8A9 9 0 1111.2 3a7 7 0 009.8 9.8z",
  logout: "M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9",
  menu: "M3 6h18M3 12h18M3 18h18",
  close: "M18 6L6 18M6 6l12 12",
  arrowRight: "M5 12h14M13 6l6 6-6 6",
  arrowUp: "M12 19V5M5 12l7-7 7 7",
  arrowDown: "M12 5v14M19 12l-7 7-7-7",
  spark: "M12 3l1.9 5.6L19.5 10l-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.4L12 3zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15z",
  check: "M5 12.5l4.5 4.5L19 7.5",
  clock: "M12 7v5l3 2M21 12a9 9 0 11-18 0 9 9 0 0118 0z",
  credit: "M2 7a2 2 0 012-2h16a2 2 0 012 2v10a2 2 0 01-2 2H4a2 2 0 01-2-2V7zM2 10h20M6 15h4",
  forecast: "M3 3v18h18M7 14l4-4 3 3 5-6M19 7v3M19 7h-3",
  chevronDown: "M6 9l6 6 6-6",
  briefcase: "M4 7h16a1 1 0 011 1v11a1 1 0 01-1 1H4a1 1 0 01-1-1V8a1 1 0 011-1zM9 7V5a1 1 0 011-1h4a1 1 0 011 1v2M3 13h18",
  printer: "M6 9V3h12v6M6 18H4a1 1 0 01-1-1v-6a1 1 0 011-1h16a1 1 0 011 1v6a1 1 0 01-1 1h-2M6 14h12v7H6z",
  user: "M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2M12 11a4 4 0 100-8 4 4 0 000 8z",
} as const;

export type IconName = keyof typeof ICONS;

export function Icon({ name, className, strokeWidth = 1.7 }: { name: IconName; className?: string; strokeWidth?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={cn("h-[18px] w-[18px] shrink-0", className)}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={ICONS[name]} />
    </svg>
  );
}

// ─── Buttons ─────────────────────────────────────────────────────────────────

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

const buttonStyles: Record<ButtonVariant, string> = {
  primary:
    "bg-primary text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.15),0_1px_2px_rgb(15_23_42/0.2)] hover:bg-primary-hover",
  secondary: "bg-surface text-ink border border-line shadow-card hover:border-ink/15 hover:bg-subtle",
  ghost: "text-primary hover:bg-primary/10",
  danger: "bg-danger text-white shadow-sm hover:brightness-95",
};

export function Button({
  variant = "primary",
  className,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant }) {
  return (
    <button
      className={cn(
        "inline-flex h-9 items-center justify-center gap-2 whitespace-nowrap rounded-lg px-3.5 text-[13px] font-semibold transition-all duration-150 active:scale-[0.98]",
        "disabled:pointer-events-none disabled:opacity-50",
        buttonStyles[variant],
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}

// ─── Surfaces ────────────────────────────────────────────────────────────────

export function Card({ className, children, ...rest }: HTMLAttributes<HTMLDivElement> & { children: ReactNode }) {
  return (
    <div className={cn("rounded-2xl border border-line bg-surface p-6 shadow-card", className)} {...rest}>
      {children}
    </div>
  );
}

/** A card with a titled header row; the body sits flush below a hairline. */
export function Panel({
  title,
  description,
  actions,
  className,
  bodyClassName,
  children,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  className?: string;
  bodyClassName?: string;
  children: ReactNode;
}) {
  return (
    <section className={cn("overflow-hidden rounded-2xl border border-line bg-surface shadow-card", className)}>
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-4">
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold text-ink">{title}</h2>
          {description && <p className="mt-0.5 text-xs text-muted">{description}</p>}
        </div>
        {actions && <div className="flex items-center gap-2">{actions}</div>}
      </header>
      <div className={cn("p-5", bodyClassName)}>{children}</div>
    </section>
  );
}

type Tone = "primary" | "success" | "warning" | "danger" | "info" | "neutral";

const toneSoft: Record<Tone, string> = {
  primary: "bg-primary/10 text-primary",
  success: "bg-success/10 text-success",
  warning: "bg-warning/10 text-warning",
  danger: "bg-danger/10 text-danger",
  info: "bg-info/10 text-info",
  neutral: "bg-subtle text-muted",
};

/** Headline KPI tile: label, big tabular value, optional trend and footnote. */
export function StatCard({
  label,
  value,
  hint,
  icon,
  tone = "primary",
  delta,
  children,
  className,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: IconName;
  tone?: Tone;
  delta?: { value: string; direction: "up" | "down"; good: boolean } | null;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("group relative overflow-hidden rounded-2xl border border-line bg-surface p-5 shadow-card transition-shadow hover:shadow-lift", className)}>
      <div className="flex items-center justify-between gap-3">
        <span className="text-[12.5px] font-medium text-muted">{label}</span>
        {icon && (
          <span className={cn("flex h-8 w-8 items-center justify-center rounded-lg", toneSoft[tone])}>
            <Icon name={icon} className="h-4 w-4" />
          </span>
        )}
      </div>
      <div className="tnum mt-3 text-[26px] font-semibold leading-none tracking-tight text-ink">{value}</div>
      <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-muted">
        {delta && (
          <span
            className={cn(
              "inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[11px] font-semibold",
              delta.good ? "bg-success/10 text-success" : "bg-danger/10 text-danger",
            )}
          >
            <Icon name={delta.direction === "up" ? "arrowUp" : "arrowDown"} className="h-3 w-3" strokeWidth={2.4} />
            {delta.value}
          </span>
        )}
        {hint}
      </div>
      {children}
    </div>
  );
}

// ─── Status badges ───────────────────────────────────────────────────────────

const badgeTones: Record<string, Tone> = {
  open: "primary",
  paid: "success",
  overdue: "danger",
  paused: "warning",
  void: "neutral",
  uncollectible: "danger",
  sent: "primary",
  delivered: "info",
  opened: "primary",
  clicked: "success",
  bounced: "danger",
  failed: "danger",
  dispute: "danger",
  disputed: "danger",
  promise: "success",
  question: "info",
  junk: "neutral",
  paid_claim: "warning",
  needs_review: "warning",
  kept: "success",
  broken: "danger",
  resolved: "success",
  active: "success",
  pending: "warning",
  draft: "neutral",
  approved: "success",
};

const dotTone: Record<Tone, string> = {
  primary: "bg-primary",
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-danger",
  info: "bg-info",
  neutral: "bg-muted/60",
};

export function Badge({ tone, children }: { tone: string; children: ReactNode }) {
  const t = badgeTones[tone] ?? (tone in toneSoft ? (tone as Tone) : "neutral");
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-[11.5px] font-medium capitalize", toneSoft[t])}>
      <span className={cn("h-1.5 w-1.5 rounded-full", dotTone[t])} aria-hidden="true" />
      {children}
    </span>
  );
}

// ─── Form controls ───────────────────────────────────────────────────────────

const fieldBase =
  "w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink shadow-[0_1px_1px_rgb(15_23_42/0.03)] outline-none transition placeholder:text-muted/70 hover:border-ink/20 focus:border-primary focus:ring-4 focus:ring-primary/15";

export function Input(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cn(fieldBase, props.className)} />;
}

export function Textarea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={cn(fieldBase, props.className)} />;
}

// ─── Feedback ────────────────────────────────────────────────────────────────

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex items-center gap-2 text-sm text-muted">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-primary/25 border-t-primary" />
      {label}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("skeleton h-4", className)} aria-hidden="true" />;
}

export function EmptyState({
  title,
  description,
  action,
  icon = "spark",
}: {
  title: string;
  description: string;
  action?: ReactNode;
  icon?: IconName;
}) {
  return (
    <Card className="relative flex flex-col items-center gap-3 overflow-hidden py-16 text-center">
      <div className="bg-grid pointer-events-none absolute inset-0 opacity-50 [mask-image:radial-gradient(60%_60%_at_50%_30%,black,transparent)]" />
      <span className="relative flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary ring-8 ring-primary/5">
        <Icon name={icon} className="h-5 w-5" />
      </span>
      <h3 className="relative mt-1 text-base font-semibold">{title}</h3>
      <p className="relative max-w-md text-sm text-muted">{description}</p>
      {action && <div className="relative mt-1">{action}</div>}
    </Card>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-balance text-[26px] font-semibold leading-tight tracking-[-0.02em] text-ink">{title}</h1>
        {subtitle && <p className="mt-1.5 text-sm text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Pagination({
  page,
  hasMore,
  onPageChange,
  disabled = false,
}: {
  page: number;
  hasMore: boolean;
  onPageChange: (page: number) => void;
  disabled?: boolean;
}) {
  if (page === 0 && !hasMore) return null;

  return (
    <div className="flex items-center justify-between border-t border-line px-4 py-3">
      <span className="text-xs font-medium text-muted">Page {page + 1}</span>
      <div className="flex gap-2">
        <Button variant="secondary" className="h-8 px-3 text-xs" disabled={disabled || page === 0} onClick={() => onPageChange(page - 1)}>
          Previous
        </Button>
        <Button variant="secondary" className="h-8 px-3 text-xs" disabled={disabled || !hasMore} onClick={() => onPageChange(page + 1)}>
          Next
        </Button>
      </div>
    </div>
  );
}

export { ToastProvider, useToast, type ToastVariant } from "./Toast";
export { OnboardingModal, shouldShowOnboarding } from "./OnboardingModal";
