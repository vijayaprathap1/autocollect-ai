import { Link } from "react-router-dom";
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Badge, Button, Card, EmptyState, Icon, PageHeader, Panel, Skeleton, StatCard, OnboardingModal, cn, shouldShowOnboarding } from "@/components/ui";
import { getDashboard, getReplies, seedDemo, type DashboardRangeKey, type DashboardSummaryDto } from "@/lib/api";
import { formatDate, formatMoney, timeAgo } from "@/lib/format";
import { useMe } from "@/lib/me";
import { StripeWelcome } from "@/components/StripeWelcome";
import { PaidFasterCard } from "@/components/PaidFasterCard";
import { ActivationChecklist } from "@/components/ActivationChecklist";

// ─── Charts (dependency-free SVG) ────────────────────────────────────────────

function compactMoney(cents: number, currency: string) {
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency: currency.toUpperCase(), notation: "compact", maximumFractionDigits: 1 }).format(cents / 100);
  } catch {
    return formatMoney(cents, currency);
  }
}

/** Smooth area chart of cash collected per day, with a hover read-out. */
function CashAreaChart({ points, currency }: { points: { date: string; amount: number }[]; currency: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 640;
  const H = 220;
  const PAD = { t: 16, r: 8, b: 26, l: 8 };
  const max = Math.max(...points.map((p) => p.amount), 1);
  const innerW = W - PAD.l - PAD.r;
  const innerH = H - PAD.t - PAD.b;
  const x = (i: number) => PAD.l + (points.length <= 1 ? innerW / 2 : (i / (points.length - 1)) * innerW);
  const y = (v: number) => PAD.t + innerH - (v / max) * innerH;

  const { line, area } = useMemo(() => {
    if (points.length === 0) return { line: "", area: "" };
    // Catmull-Rom → cubic Bézier for a gentle curve that still passes through each point.
    const pts = points.map((p, i) => [x(i), y(p.amount)] as const);
    let d = `M${pts[0][0]},${pts[0][1]}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] ?? pts[i];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const p3 = pts[i + 2] ?? p2;
      const c1x = p1[0] + (p2[0] - p0[0]) / 6;
      const c1y = Math.min(PAD.t + innerH, p1[1] + (p2[1] - p0[1]) / 6);
      const c2x = p2[0] - (p3[0] - p1[0]) / 6;
      const c2y = Math.min(PAD.t + innerH, p2[1] - (p3[1] - p1[1]) / 6);
      d += ` C${c1x},${c1y} ${c2x},${c2y} ${p2[0]},${p2[1]}`;
    }
    const base = PAD.t + innerH;
    return { line: d, area: `${d} L${pts[pts.length - 1][0]},${base} L${pts[0][0]},${base} Z` };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [points, max]);

  if (points.length === 0) {
    return <div className="flex h-[220px] items-center justify-center rounded-xl bg-subtle/60 text-sm text-muted">No payments recorded in this range yet.</div>;
  }

  const ticks = [0, 0.5, 1].map((f) => PAD.t + innerH - f * innerH);
  const labelIdx = points.length <= 1 ? [0] : [0, Math.floor((points.length - 1) / 2), points.length - 1];
  const hp = hover == null ? null : points[hover];

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-[220px] w-full overflow-visible"
        role="img"
        aria-label="Cash collected per day over the selected range"
        onMouseLeave={() => setHover(null)}
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const rel = ((e.clientX - rect.left) / rect.width) * W;
          const i = Math.round(((rel - PAD.l) / innerW) * (points.length - 1));
          setHover(Math.max(0, Math.min(points.length - 1, i)));
        }}
      >
        <defs>
          <linearGradient id="cashFill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="rgb(var(--color-primary))" stopOpacity="0.28" />
            <stop offset="100%" stopColor="rgb(var(--color-primary))" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="cashStroke" x1="0" x2="1" y1="0" y2="0">
            <stop offset="0%" stopColor="rgb(var(--color-primary))" />
            <stop offset="100%" stopColor="rgb(var(--accent))" />
          </linearGradient>
        </defs>
        {ticks.map((t) => (
          <line key={t} x1={PAD.l} x2={W - PAD.r} y1={t} y2={t} stroke="rgb(var(--line))" strokeDasharray="3 4" />
        ))}
        <path d={area} fill="url(#cashFill)" />
        <path d={line} fill="none" stroke="url(#cashStroke)" strokeWidth="2.5" strokeLinecap="round" pathLength={1} strokeDasharray="1" className="animate-draw" />
        {hp && hover != null && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={PAD.t} y2={PAD.t + innerH} stroke="rgb(var(--color-primary))" strokeOpacity="0.35" />
            <circle cx={x(hover)} cy={y(hp.amount)} r="5" fill="rgb(var(--surface))" stroke="rgb(var(--color-primary))" strokeWidth="2.5" />
          </g>
        )}
        {labelIdx.map((i) => (
          <text key={i} x={x(i)} y={H - 6} textAnchor={i === 0 ? "start" : i === points.length - 1 ? "end" : "middle"} className="fill-muted text-[11px]">
            {formatDate(points[i].date)}
          </text>
        ))}
      </svg>
      {hp && hover != null && (
        <div
          className="pointer-events-none absolute top-0 -translate-x-1/2 rounded-lg border border-line bg-surface px-3 py-2 text-xs shadow-lift"
          style={{ left: `${(x(hover) / W) * 100}%` }}
        >
          <div className="text-muted">{formatDate(hp.date)}</div>
          <div className="tnum mt-0.5 font-semibold text-ink">{formatMoney(hp.amount, currency)}</div>
        </div>
      )}
      <div className="pointer-events-none absolute right-0 top-0 text-[11px] text-muted">peak {compactMoney(max, currency)}</div>
    </div>
  );
}

const AGING = [
  { bucket: "0-30", label: "1–30 days", color: "rgb(var(--info))" },
  { bucket: "31-60", label: "31–60 days", color: "rgb(var(--warning))" },
  { bucket: "61-90", label: "61–90 days", color: "#F97316" },
  { bucket: "90+", label: "90+ days", color: "rgb(var(--danger))" },
];

function AgingDonut({ aging, currency, total }: { aging: DashboardSummaryDto["aging"]; currency: string; total: number }) {
  const rows = AGING.map((a) => ({ ...a, ...(aging.find((x) => x.bucket === a.bucket) ?? { count: 0, amount: 0 }) }));
  const sum = rows.reduce((t, r) => t + r.amount, 0);
  const R = 52;
  const C = 2 * Math.PI * R;
  let offset = 0;
  return (
    <div className="flex flex-col items-center gap-5">
      <div className="relative h-[148px] w-[148px] shrink-0">
        <svg viewBox="0 0 140 140" className="h-full w-full -rotate-90" role="img" aria-label="Overdue balance by age">
          <circle cx="70" cy="70" r={R} fill="none" stroke="rgb(var(--subtle))" strokeWidth="16" />
          {sum > 0 &&
            rows.map((r) => {
              const len = (r.amount / sum) * C;
              const el = (
                <circle
                  key={r.bucket}
                  cx="70"
                  cy="70"
                  r={R}
                  fill="none"
                  stroke={r.color}
                  strokeWidth="16"
                  strokeDasharray={`${Math.max(len - 2, 0)} ${C}`}
                  strokeDashoffset={-offset}
                  className="transition-all duration-700"
                />
              );
              offset += len;
              return el;
            })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-[11px] font-medium text-muted">Overdue</span>
          <span className="tnum text-lg font-semibold tracking-tight">{compactMoney(total, currency)}</span>
        </div>
      </div>
      <ul className="w-full space-y-2.5" aria-label="Overdue invoice aging">
        {rows.map((r) => (
          <li key={r.bucket} className="flex items-center gap-3 text-[13px]">
            <span className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: r.color }} />
            <span className="flex-1 whitespace-nowrap text-ink/80">{r.label}</span>
            <span className="w-10 text-right text-xs text-muted">{r.count} inv</span>
            <span className="tnum whitespace-nowrap text-right font-medium">{formatMoney(r.amount, currency)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Radial gauge for a 0–100 percentage. */
function Gauge({ value, label, tone = "primary" }: { value: number | null | undefined; label: string; tone?: "primary" | "success" }) {
  const v = value == null ? 0 : Math.max(0, Math.min(100, value));
  const R = 34;
  const C = 2 * Math.PI * R;
  return (
    <div className="relative h-[84px] w-[84px] shrink-0">
      <svg viewBox="0 0 84 84" className="h-full w-full -rotate-90" role="img" aria-label={`${label}: ${value == null ? "no data" : `${value}%`}`}>
        <circle cx="42" cy="42" r={R} fill="none" stroke="rgb(var(--subtle))" strokeWidth="8" />
        {v > 0 && <circle
          cx="42"
          cy="42"
          r={R}
          fill="none"
          stroke={tone === "success" ? "rgb(var(--success))" : "rgb(var(--color-primary))"}
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={`${(v / 100) * C} ${C}`}
          className="transition-all duration-700"
        />}
      </svg>
      <span className="tnum absolute inset-0 flex items-center justify-center text-[15px] font-semibold">{value == null ? "—" : `${value}%`}</span>
    </div>
  );
}

// ─── AI reply inbox preview ──────────────────────────────────────────────────

function ReplyInboxPreview() {
  const { data, isLoading } = useQuery({ queryKey: ["replies"], queryFn: getReplies, staleTime: 30_000 });
  const items = (data?.replies ?? []).filter((r) => !r.resolved).slice(0, 5);
  const reviewCount = (data?.replies ?? []).filter((r) => !r.resolved && r.needsReview).length;
  return (
    <Panel
      title={
        <span className="flex items-center gap-2">
          <span className="flex h-6 w-6 items-center justify-center rounded-md bg-gradient-to-br from-primary to-fuchsia-500 text-white">
            <Icon name="spark" className="h-3.5 w-3.5" />
          </span>
          AI reply inbox
        </span>
      }
      description="Customer replies classified by AI. Anything uncertain waits for you."
      actions={
        <>
          {reviewCount > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-warning/10 px-2 py-0.5 text-[11.5px] font-semibold text-warning">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-warning" />
              {reviewCount} need{reviewCount === 1 ? "s" : ""} review
            </span>
          )}
          <Link to="/replies" className="text-[13px] font-semibold text-primary hover:underline">
            Open inbox
          </Link>
        </>
      }
      bodyClassName="p-0"
    >
      {isLoading ? (
        <div className="space-y-3 p-5">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-10" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="px-5 py-10 text-center text-sm text-muted">No open replies. Customer answers to your reminders will land here.</div>
      ) : (
        <ul className="divide-y divide-line">
          {items.map((r) => (
            <li key={r.id}>
              <Link to={r.invoiceId ? `/invoices/${r.invoiceId}` : "/replies"} className="flex items-start gap-3 px-5 py-3.5 transition hover:bg-subtle/60">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-subtle text-[11px] font-semibold text-muted">
                  {(r.customerName ?? r.customerEmail ?? "?").slice(0, 2).toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate text-[13px] font-semibold text-ink">{r.customerName ?? r.customerEmail ?? "Customer"}</span>
                    {r.invoiceNumber && <span className="text-xs text-muted">· {r.invoiceNumber}</span>}
                    <span className="ml-auto text-[11px] text-muted">{timeAgo(r.createdAt)}</span>
                  </div>
                  <p className="mt-0.5 truncate text-[13px] text-muted">{r.content}</p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <Badge tone={r.classification}>{r.classification.replace(/_/g, " ")}</Badge>
                  {r.needsReview && <span className="text-[10.5px] font-semibold uppercase tracking-wide text-warning">Review</span>}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

// ─── Page ────────────────────────────────────────────────────────────────────

const RANGES: { key: DashboardRangeKey; label: string }[] = [
  { key: "7d", label: "7D" },
  { key: "30d", label: "30D" },
  { key: "90d", label: "90D" },
];

function RangeSwitch({ value, onChange }: { value: DashboardRangeKey; onChange: (v: DashboardRangeKey) => void }) {
  return (
    <div role="radiogroup" aria-label="Dashboard range" className="inline-flex h-9 items-center rounded-lg border border-line bg-surface p-0.5 shadow-card">
      {RANGES.map((r) => (
        <button
          key={r.key}
          type="button"
          role="radio"
          aria-checked={value === r.key}
          onClick={() => onChange(r.key)}
          className={cn(
            "h-full rounded-md px-3 text-xs font-semibold transition",
            value === r.key ? "bg-ink text-surface shadow-sm" : "text-muted hover:text-ink",
          )}
        >
          {r.label}
        </button>
      ))}
    </div>
  );
}

export function Dashboard() {
  const me = useMe();
  const tenant = me.tenant;
  const firstName = me.user.displayName?.trim().split(/\s+/)[0];
  const hour = new Date().getHours();
  const timeGreeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
  const greeting = `${new URLSearchParams(window.location.search).get("welcome") ? "Welcome" : timeGreeting}, ${firstName || tenant?.name || "there"}`;
  const queryClient = useQueryClient();
  const [selectedRange, setSelectedRange] = useState<DashboardRangeKey>("30d");
  const { data, isLoading, isError } = useQuery({
    queryKey: ["dashboard", selectedRange],
    queryFn: () => getDashboard(selectedRange),
    enabled: Boolean(tenant && tenant.invoiceCount > 0),
    placeholderData: (prev) => prev,
  });
  const seedMutation = useMutation({
    mutationFn: seedDemo,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["me"] });
      await queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    },
  });
  const [showOnboarding, setShowOnboarding] = useState(false);

  useEffect(() => {
    // After "Continue with Stripe" the welcome panel is the onboarding; don't stack the modal on it.
    const fromStripe = new URLSearchParams(window.location.search).get("welcome") === "stripe";
    if (tenant && shouldShowOnboarding(me) && !fromStripe) {
      setShowOnboarding(true);
    }
  }, [tenant, me]);

  useEffect(() => {
    const handleLoadDemo = () => {
      seedMutation.mutate();
    };
    window.addEventListener("onboarding:load-demo", handleLoadDemo);
    return () => window.removeEventListener("onboarding:load-demo", handleLoadDemo);
  }, [seedMutation]);

  if (!tenant) {
    return (
      <div>
        <PageHeader title="Dashboard" />
        <EmptyState
          title="Welcome to AutoCollect AI"
          description="Connect your invoicing source to start automating collections."
          action={
            <Link to="/settings">
              <Button>Connect a source</Button>
            </Link>
          }
        />
      </div>
    );
  }

  if (isLoading) {
    return (
      <div aria-busy="true">
        <PageHeader title={greeting} subtitle="Here's where your cash stands." />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Card key={i} className="min-h-[136px] p-5">
              <Skeleton className="w-24" />
              <Skeleton className="mt-5 h-7 w-36" />
              <Skeleton className="mt-4 h-3 w-20" />
            </Card>
          ))}
        </div>
        <div className="mt-4 grid gap-4 xl:grid-cols-3">
          <Card className="h-[320px] xl:col-span-2"><Skeleton className="h-full" /></Card>
          <Card className="h-[320px]"><Skeleton className="h-full" /></Card>
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <div>
        <PageHeader title={greeting} subtitle="Here's where your cash stands." />
        <Card className="border-danger/30 bg-danger/[0.06]" role="alert">
          <h2 className="font-semibold text-danger">Dashboard data unavailable</h2>
          <p className="mt-1 text-sm text-danger">We couldn't load your latest collection summary. Please try again.</p>
          <Button variant="secondary" className="mt-4" onClick={() => window.location.reload()}>Try again</Button>
        </Card>
      </div>
    );
  }

  if (!data) {
    const steps = [
      { label: "Connect Stripe or upload a CSV", hint: "Bring your open invoices in", done: tenant.invoiceCount > 0, href: "/settings", icon: "invoice" as const },
      { label: "Approve reminder templates", hint: "Nothing is sent until you approve", done: !tenant.hasUnapprovedTemplates, href: "/templates", icon: "mail" as const },
      { label: "Enable your dunning workflow", hint: "Reminders go out on your schedule", done: tenant.workflowEnabled, href: "/workflows", icon: "flow" as const },
    ];
    const doneCount = steps.filter((s) => s.done).length;
    const pct = Math.round((doneCount / steps.length) * 100);
    return (
      <div>
        <PageHeader title={greeting} subtitle="Three steps and AutoCollect starts chasing invoices for you." />
        <StripeWelcome />
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
          <section className="relative overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
            <div className="bg-aurora pointer-events-none absolute inset-0" />
            <div className="relative p-6 lg:p-8">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">Getting started</span>
                  <h2 className="mt-2 text-xl font-semibold">Activate automated collections</h2>
                </div>
                <span className="tnum rounded-full bg-surface px-3 py-1 text-xs font-semibold text-primary shadow-card ring-1 ring-primary/15" role="status" aria-label={`Onboarding ${pct}% complete`}>
                  {pct}% complete
                </span>
              </div>
              <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-primary/10" role="progressbar" aria-label="Onboarding progress" aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={doneCount}>
                <div className="h-full rounded-full bg-gradient-to-r from-primary to-accent transition-all duration-700" style={{ width: `${Math.max(pct, 4)}%` }} />
              </div>
              <ol className="mt-6 space-y-3">
                {steps.map((step, i) => (
                  <li key={step.href}>
                    <Link
                      to={step.href}
                      className={cn(
                        "group flex items-center gap-4 rounded-xl border px-4 py-3.5 transition",
                        step.done ? "border-line bg-surface/70" : "border-primary/20 bg-surface shadow-card hover:border-primary/40 hover:shadow-lift",
                      )}
                    >
                      <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-xl", step.done ? "bg-success/10 text-success" : "bg-primary/10 text-primary")}>
                        <Icon name={step.done ? "check" : step.icon} className="h-[18px] w-[18px]" strokeWidth={step.done ? 2.4 : 1.7} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className={cn("block text-[13.5px] font-semibold", step.done ? "text-muted line-through decoration-muted/40" : "text-ink")}>
                          {i + 1}. {step.label}
                        </span>
                        <span className="block text-xs text-muted">{step.hint}</span>
                      </span>
                      {!step.done && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-primary">
                          {i === 0 ? "Connect" : "Review"} <Icon name="arrowRight" className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
                        </span>
                      )}
                    </Link>
                  </li>
                ))}
              </ol>
            </div>
          </section>
          <aside className="flex flex-col gap-4">
            {tenant.invoiceCount === 0 && (
              <div className="relative overflow-hidden rounded-2xl bg-navy p-6 text-white shadow-lift">
                <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-primary/40 blur-3xl" />
                <div className="pointer-events-none absolute -bottom-16 left-0 h-40 w-40 rounded-full bg-emerald-400/20 blur-3xl" />
                <Icon name="spark" className="relative h-6 w-6 text-emerald-300" />
                <h3 className="relative mt-3 text-[15px] font-semibold">See it with sample data</h3>
                <p className="relative mt-1 text-[13px] leading-relaxed text-white/60">Load demo invoices, customers and replies to explore every screen before connecting your books.</p>
                <button
                  type="button"
                  disabled={seedMutation.isPending}
                  onClick={() => seedMutation.mutate()}
                  className="relative mt-4 inline-flex h-9 items-center gap-2 rounded-lg bg-white px-3.5 text-[13px] font-semibold text-navy transition hover:bg-white/90 disabled:opacity-60"
                >
                  {seedMutation.isPending ? "Loading demo data…" : "Load demo data"}
                </button>
              </div>
            )}
            {[
              { label: "Connect a source", description: "Stripe, QuickBooks or CSV", href: "/settings", icon: "credit" as const },
              { label: "Review invoices", description: "Track your outstanding balance", href: "/invoices", icon: "invoice" as const },
              { label: "Add customers", description: "Keep your client records organized", href: "/customers", icon: "users" as const },
            ].map((item) => (
              <Link key={item.href} to={item.href} className="group flex items-center gap-3 rounded-2xl border border-line bg-surface p-4 shadow-card transition hover:border-primary/30 hover:shadow-lift">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-subtle text-muted transition group-hover:bg-primary/10 group-hover:text-primary">
                  <Icon name={item.icon} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[13.5px] font-semibold text-ink">{item.label}</span>
                  <span className="block text-xs text-muted">{item.description}</span>
                </span>
                <Icon name="arrowRight" className="h-4 w-4 text-muted transition group-hover:translate-x-0.5 group-hover:text-primary" />
              </Link>
            ))}
          </aside>
        </div>
      </div>
    );
  }

  const overdueInvoiceCount = data.aging.reduce((total, bucket) => total + bucket.count, 0);
  const currency = data.currency;
  const rangeLabels: Record<DashboardRangeKey, string> = { "7d": "7 days", "30d": "30 days", "90d": "90 days" };
  const cash = data.cashCollected ?? [];
  const cashTotal = cash.reduce((sum, row) => sum + row.amount, 0);
  const overdueShare = data.outstandingTotal > 0 ? Math.round((data.overdueTotal / data.outstandingTotal) * 100) : 0;
  const creditPct = data.credits.monthlyAllowance ? Math.round((data.credits.balance / data.credits.monthlyAllowance) * 100) : null;
  const creditPeriod = data.credits.periodStart && data.credits.periodEnd
    ? `${formatDate(data.credits.periodStart)} – ${formatDate(data.credits.periodEnd)}`
    : "Current billing period";
  const dsoPoints = (data.dsoTrend ?? []).filter((p) => p.days != null);

  return (
    <>
      <div className="animate-rise">
        <PageHeader
          title={greeting}
          subtitle={`Data as of ${formatDate(data.range.asOf)} · updated ${timeAgo(data.range.lastUpdatedAt)}`}
          actions={
            <>
              <RangeSwitch value={selectedRange} onChange={setSelectedRange} />
              <Link to="/invoices">
                <Button variant="secondary">
                  <Icon name="invoice" className="h-4 w-4" /> Review invoices
                </Button>
              </Link>
            </>
          }
        />
        <p className="sr-only" role="status">Showing {rangeLabels[selectedRange]}</p>
        <StripeWelcome />
        <ActivationChecklist />

        {/* KPI row */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="relative overflow-hidden rounded-2xl bg-navy p-5 text-white shadow-lift sm:col-span-2 xl:col-span-1">
            <div className="pointer-events-none absolute -right-12 -top-16 h-44 w-44 rounded-full bg-primary/50 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-20 -left-10 h-40 w-40 rounded-full bg-emerald-400/20 blur-3xl" />
            <div className="relative flex items-center justify-between">
              <span className="text-[12.5px] font-medium text-white/60">Outstanding</span>
              <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-medium text-white/80">{data.openCount} open</span>
            </div>
            <div className="tnum relative mt-3 text-[30px] font-semibold leading-none tracking-tight">{formatMoney(data.outstandingTotal, currency)}</div>
            <div className="relative mt-4">
              <div className="flex h-1.5 overflow-hidden rounded-full bg-white/10">
                <div className="h-full bg-gradient-to-r from-emerald-400 to-teal-300" style={{ width: `${100 - overdueShare}%` }} />
                <div className="h-full bg-rose-400" style={{ width: `${overdueShare}%` }} />
              </div>
              <div className="mt-2 flex justify-between text-[11px] text-white/55">
                <span>{100 - overdueShare}% current</span>
                <span>{overdueShare}% overdue</span>
              </div>
            </div>
          </div>
          <StatCard
            label="Overdue"
            icon="alert"
            tone="danger"
            value={<span className="text-danger">{formatMoney(data.overdueTotal, currency)}</span>}
            hint={`${overdueInvoiceCount} invoice${overdueInvoiceCount === 1 ? "" : "s"} past due`}
          />
          <StatCard
            label="Recovered (30d)"
            icon="trend"
            tone="success"
            value={<span className="text-success">{formatMoney(data.recovered30d, currency)}</span>}
            hint={`${data.paidCount30d} paid invoice${data.paidCount30d === 1 ? "" : "s"}`}
          />
          <StatCard
            label="Avg DSO"
            icon="clock"
            tone="info"
            value={
              <>
                {data.avgDsoDays ?? "—"}
                <span className="ml-1 text-sm font-medium text-muted">days</span>
              </>
            }
            hint="Average days to collect"
          >
            {dsoPoints.length > 1 && (
              <div className="mt-3 flex h-7 items-end gap-1" aria-hidden="true">
                {dsoPoints.map((p, i) => {
                  const max = Math.max(...dsoPoints.map((d) => d.days ?? 0), 1);
                  return <span key={i} className="flex-1 rounded-sm bg-info/25" style={{ height: `${Math.max(((p.days ?? 0) / max) * 100, 10)}%` }} />;
                })}
              </div>
            )}
          </StatCard>
        </div>

        <PaidFasterCard />

        {/* Charts row */}
        <div className="mt-4 grid gap-4 xl:grid-cols-3">
          <Panel
            className="xl:col-span-2"
            title="Cash collected"
            description={`Payments received over the last ${rangeLabels[selectedRange]}`}
            actions={<span className="tnum text-lg font-semibold tracking-tight">{formatMoney(cashTotal, currency)}</span>}
          >
            <CashAreaChart points={cash} currency={currency} />
          </Panel>
          <Panel
            title="Aging"
            description={overdueInvoiceCount > 0 ? `${overdueInvoiceCount} overdue invoice${overdueInvoiceCount === 1 ? "" : "s"}` : "Grouped by days past due"}
            actions={
              <Link to="/invoices" className="text-[13px] font-semibold text-primary hover:underline">
                View
              </Link>
            }
          >
            {data.aging.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center gap-3 py-8 text-center">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-success/10 text-success">
                  <Icon name="check" strokeWidth={2.4} />
                </span>
                <p className="text-sm font-medium text-success">Nothing overdue right now. Nice work.</p>
              </div>
            ) : (
              <AgingDonut aging={data.aging} currency={currency} total={data.overdueTotal} />
            )}
          </Panel>
        </div>

        {/* AI + health */}
        <div className="mt-4 grid gap-4 xl:grid-cols-3">
          <div className="xl:col-span-2">
            <ReplyInboxPreview />
          </div>
          <Panel title="Collection health" description="How well your process is converting">
            <div className="space-y-5">
              <div className="flex items-center gap-4">
                <Gauge value={data.cei} label="Collection effectiveness" />
                <div>
                  <div className="text-[13px] font-semibold">Collection effectiveness</div>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted">Collected versus what was collectible in this range.</p>
                </div>
              </div>
              <div className="flex items-center gap-4">
                <Gauge value={data.promiseKpis?.keptRate} label="Promises kept" tone="success" />
                <div>
                  <div className="text-[13px] font-semibold">Promises kept</div>
                  <p className="mt-0.5 text-xs text-muted">
                    {data.promiseKpis?.kept ?? 0} kept · {data.promiseKpis?.broken ?? 0} broken · {data.promiseKpis?.open ?? 0} open
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 border-t border-line pt-4">
                <Link to="/disputes" className="rounded-xl bg-subtle/70 p-3 transition hover:bg-subtle">
                  <div className="text-[11.5px] font-medium text-muted">Open disputes</div>
                  <div className="tnum mt-1 text-xl font-semibold">{data.disputeKpis?.open ?? 0}</div>
                  <div className="mt-0.5 text-[11px] text-muted">avg {data.disputeKpis?.avgDaysToResolve ?? "—"}d to resolve</div>
                </Link>
                <Link to="/settings?tab=billing" className="rounded-xl bg-subtle/70 p-3 transition hover:bg-subtle">
                  <div className="text-[11.5px] font-medium text-muted">Credits left</div>
                  <div className="tnum mt-1 text-xl font-semibold">{data.credits.balance.toLocaleString()}</div>
                  <div className="mt-0.5 truncate text-[11px] text-muted" title={creditPeriod}>
                    {creditPct == null ? creditPeriod : `${creditPct}% of ${data.credits.monthlyAllowance}/mo`}
                  </div>
                </Link>
              </div>
            </div>
          </Panel>
        </div>
      </div>
      <OnboardingModal isOpen={showOnboarding} onClose={() => setShowOnboarding(false)} />
    </>
  );
}
