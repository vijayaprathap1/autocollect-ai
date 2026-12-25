import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Icon, cn } from "@/components/ui";
import { getOnboarding, type OnboardingStepId } from "@/lib/api";
import { useMe } from "@/lib/me";

const COPY: Record<
  OnboardingStepId,
  { label: string; hint: string; href?: string; cta?: string }
> = {
  source: {
    label: "Import invoices",
    hint: "Stripe, QuickBooks or CSV",
    href: "/settings?tab=integrations",
    cta: "Connect",
  },
  sequence: {
    label: "Turn on your sequence",
    hint: "Approve the reminders, then switch it on",
    href: "/workflows",
    cta: "Review",
  },
  first_reminder: {
    label: "First reminder sent",
    hint: "Goes out at your send hour once the sequence is on",
  },
  first_payment: {
    label: "First invoice paid",
    hint: "Counted when a chased invoice is marked paid",
  },
};

/**
 * Four real milestones from signup to "AutoCollect got me paid". Hidden once
 * every step is done, or when the user dismisses it (per workspace).
 */
export function ActivationChecklist() {
  const me = useMe();
  const tenantId = me.tenant?.id ?? "none";
  const storageKey = `autocollect.activation.dismissed.${tenantId}`;
  const [dismissed, setDismissed] = useState(
    () => localStorage.getItem(storageKey) === "1",
  );
  const { data } = useQuery({
    queryKey: ["onboarding"],
    queryFn: getOnboarding,
    staleTime: 60_000,
    enabled: !dismissed,
  });

  if (dismissed || !data || data.completed >= data.total) return null;
  const pct = Math.round((data.completed / data.total) * 100);
  const nextId = data.steps.find((s) => !s.done)?.id;

  return (
    <section
      aria-labelledby="activation-title"
      className="mb-5 rounded-2xl border border-line bg-surface p-5 shadow-card"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2
            id="activation-title"
            className="text-[15px] font-semibold text-ink"
          >
            Get your first invoice paid
          </h2>
          <p className="mt-0.5 text-[12.5px] text-muted">
            {data.completed} of {data.total} done
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            localStorage.setItem(storageKey, "1");
            setDismissed(true);
          }}
          className="rounded-lg p-1.5 text-muted transition hover:bg-subtle hover:text-ink"
          aria-label="Hide checklist"
        >
          <Icon name="close" className="h-4 w-4" />
        </button>
      </div>
      <div
        className="mt-3 h-1.5 overflow-hidden rounded-full bg-primary/10"
        role="progressbar"
        aria-label="Activation progress"
        aria-valuemin={0}
        aria-valuemax={data.total}
        aria-valuenow={data.completed}
      >
        <div
          className="h-full rounded-full bg-gradient-to-r from-primary to-accent transition-all duration-700"
          style={{ width: `${Math.max(pct, 4)}%` }}
        />
      </div>
      <ol className="mt-4 grid gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
        {data.steps.map((step, i) => {
          const copy = COPY[step.id];
          const isNext = step.id === nextId;
          const body = (
            <>
              <span
                className={cn(
                  "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[12px] font-semibold",
                  step.done
                    ? "bg-success/10 text-success"
                    : isNext
                      ? "bg-primary text-white"
                      : "bg-subtle text-muted",
                )}
              >
                {step.done ? (
                  <Icon name="check" className="h-4 w-4" strokeWidth={2.4} />
                ) : (
                  i + 1
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span
                  className={cn(
                    "block text-[13px] font-semibold",
                    step.done ? "text-muted" : "text-ink",
                  )}
                >
                  {copy.label}
                </span>
                <span className="block text-[11.5px] leading-snug text-muted">
                  {copy.hint}
                </span>
              </span>
              {isNext && copy.href && (
                <span className="inline-flex items-center gap-0.5 text-[12px] font-semibold text-primary">
                  {copy.cta} <Icon name="arrowRight" className="h-3.5 w-3.5" />
                </span>
              )}
            </>
          );
          const cls = cn(
            "flex items-center gap-3 rounded-xl border px-3 py-2.5 transition",
            isNext ? "border-primary/30 bg-primary/[0.04]" : "border-line",
            isNext && copy.href && "hover:border-primary/50",
          );
          return (
            <li key={step.id}>
              {!step.done && copy.href ? (
                <Link to={copy.href} className={cls}>
                  {body}
                </Link>
              ) : (
                <div className={cls}>{body}</div>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
