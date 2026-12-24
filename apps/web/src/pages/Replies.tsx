import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Badge, Button, EmptyState, Icon, PageHeader, Skeleton, cn } from "@/components/ui";
import { getReplies, replyAction, type ReplyInboxItem } from "@/lib/api";
import { timeAgo } from "@/lib/format";
import { useMe } from "@/lib/me";

/** "paid_claim" -> "paid claim" for display. */
function label(classification: string): string {
  return classification.replace(/_/g, " ");
}

type Filter = "open" | "review" | "resolved";

const WHAT_HAPPENED: Record<string, string> = {
  dispute: "Reminders paused and a dispute was opened.",
  promise: "Reminders snoozed until the day after the promised date.",
  paid_claim: "Reminders paused until you confirm the payment.",
  question: "Reminders continue. Answer the question below.",
  junk: "Ignored. Nothing changed on the invoice.",
};

function Avatar({ name }: { name: string }) {
  const palette = ["from-indigo-500 to-violet-500", "from-emerald-500 to-teal-500", "from-sky-500 to-cyan-500", "from-amber-500 to-orange-500", "from-rose-500 to-pink-500"];
  const idx = [...name].reduce((h, c) => h + c.charCodeAt(0), 0) % palette.length;
  return (
    <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br text-[11px] font-bold text-white", palette[idx])}>
      {name.slice(0, 2).toUpperCase()}
    </span>
  );
}

function ConfidenceMeter({ value }: { value: number | null }) {
  if (value == null) return null;
  const pct = Math.round(value * 100);
  const tone = pct >= 80 ? "bg-success" : pct >= 50 ? "bg-warning" : "bg-danger";
  return (
    <div className="flex items-center gap-2" title="How sure the AI is about this classification">
      <span className="text-[11px] font-medium text-muted">AI confidence</span>
      <div className="h-1.5 w-20 overflow-hidden rounded-full bg-subtle">
        <div className={cn("h-full rounded-full", tone)} style={{ width: `${pct}%` }} />
      </div>
      <span className="tnum text-[11px] font-semibold text-ink">{pct}%</span>
    </div>
  );
}

function ReplyDetail({ reply }: { reply: ReplyInboxItem }) {
  const queryClient = useQueryClient();
  const [body, setBody] = useState(reply.suggestedBody ?? "");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const name = reply.customerName ?? reply.customerEmail ?? "Client";

  useEffect(() => {
    setBody(reply.suggestedBody ?? "");
    setError(null);
  }, [reply.id, reply.suggestedBody]);

  async function act(action: "send" | "regenerate" | "resolve", sendBody?: string) {
    setBusy(action);
    setError(null);
    try {
      const res = await replyAction(reply.id, action, action === "send" ? sendBody : undefined);
      if (action === "regenerate" && res.suggestedBody !== undefined) setBody(res.suggestedBody ?? "");
      await queryClient.invalidateQueries({ queryKey: ["replies"] });
      await queryClient.invalidateQueries({ queryKey: ["activity"] });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed");
    } finally {
      setBusy(null);
    }
  }

  return (
    <article className="flex h-full flex-col">
      <header className="flex flex-wrap items-start gap-3 border-b border-line px-6 py-5">
        <Avatar name={name} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[15px] font-semibold text-ink">{name}</h2>
            {reply.customerEmail && reply.customerName && <span className="text-xs text-muted">{reply.customerEmail}</span>}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
            {reply.invoiceNumber && reply.invoiceId ? (
              <Link to={`/invoices/${reply.invoiceId}`} className="inline-flex items-center gap-1 font-medium text-primary hover:underline">
                <Icon name="invoice" className="h-3.5 w-3.5" /> {reply.invoiceNumber}
              </Link>
            ) : null}
            <span>· {timeAgo(reply.createdAt)}</span>
          </div>
        </div>
        {reply.resolved && <Badge tone="resolved">Resolved</Badge>}
      </header>

      <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
        {/* What the customer wrote */}
        <div className="relative rounded-2xl rounded-tl-md border border-line bg-subtle/60 px-4 py-3.5 text-[14px] leading-relaxed text-ink">
          {reply.content}
        </div>

        {/* AI verdict */}
        <section className="rounded-2xl border border-line bg-surface p-4 shadow-card">
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-md bg-gradient-to-br from-primary to-fuchsia-500 text-white">
              <Icon name="spark" className="h-3.5 w-3.5" />
            </span>
            <span className="text-[13px] font-semibold">AI classified this as</span>
            <Badge tone={reply.classification}>{label(reply.classification)}</Badge>
            <span className="ml-auto">
              <ConfidenceMeter value={reply.confidence} />
            </span>
          </div>
          {reply.needsReview ? (
            <div className="mt-3 flex gap-2.5 rounded-xl border border-warning/25 bg-warning/[0.07] px-3.5 py-3 text-[13px] text-ink">
              <Icon name="alert" className="mt-0.5 h-4 w-4 text-warning" />
              <div>
                <div className="font-semibold text-warning">Needs your review</div>
                <div className="mt-0.5 text-ink/80">{reply.reviewReason ?? "The AI wasn't sure enough to act on its own."}</div>
              </div>
            </div>
          ) : (
            <p className="mt-2.5 flex items-center gap-2 text-[13px] text-muted">
              <Icon name="check" className="h-4 w-4 text-success" strokeWidth={2.2} />
              {WHAT_HAPPENED[reply.classification] ?? "Handled automatically."}
            </p>
          )}
        </section>

        {/* Draft */}
        {!reply.resolved && (
          <section>
            <div className="mb-2 flex items-center justify-between">
              <label htmlFor={`draft-${reply.id}`} className="text-[13px] font-semibold text-ink">
                Suggested reply
              </label>
              <span className="text-[11px] text-muted">Edit before sending. Nothing goes out without you.</span>
            </div>
            <textarea
              id={`draft-${reply.id}`}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={6}
              className="w-full resize-y rounded-xl border border-line bg-surface px-4 py-3 text-[14px] leading-relaxed text-ink shadow-card outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/15"
              placeholder={reply.suggestedBody ? "" : "No suggestion — write a reply or regenerate."}
            />
            {error && <div className="mt-2 text-sm text-danger">{error}</div>}
          </section>
        )}
      </div>

      {!reply.resolved && (
        <footer className="flex flex-wrap items-center gap-2 border-t border-line bg-subtle/40 px-6 py-4">
          <Button onClick={() => void act("send", body)} disabled={busy !== null || !body.trim()}>
            <Icon name="mail" className="h-4 w-4" />
            {busy === "send" ? "Sending…" : "Send reply"}
          </Button>
          <Button variant="secondary" onClick={() => void act("regenerate")} disabled={busy !== null}>
            <Icon name="spark" className="h-4 w-4" />
            {busy === "regenerate" ? "Drafting…" : "Regenerate"}
          </Button>
          <Button variant="secondary" className="ml-auto" onClick={() => void act("resolve")} disabled={busy !== null}>
            <Icon name="check" className="h-4 w-4" /> Mark done
          </Button>
        </footer>
      )}
    </article>
  );
}

export function Replies() {
  const me = useMe();
  const { data, isLoading } = useQuery({ queryKey: ["replies"], queryFn: getReplies });
  const [filter, setFilter] = useState<Filter>("open");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const all = data?.replies ?? [];
  const counts = {
    open: all.filter((r) => !r.resolved).length,
    review: all.filter((r) => !r.resolved && r.needsReview).length,
    resolved: all.filter((r) => r.resolved).length,
  };
  const list = useMemo(
    () => all.filter((r) => (filter === "resolved" ? r.resolved : !r.resolved && (filter === "open" || r.needsReview))),
    [all, filter],
  );
  const selected = list.find((r) => r.id === selectedId) ?? list[0] ?? null;

  if (!me.tenant?.invoiceCount) {
    return (
      <div>
        <PageHeader title="Replies" subtitle="Customer replies with AI-drafted responses, ready for your approval." />
        <EmptyState icon="inbox" title="No replies yet" description="Replies appear here when customers respond to your reminders." />
      </div>
    );
  }

  return (
    <div>
      <PageHeader title="Replies" subtitle="Customer replies with AI-drafted responses, ready for your approval." />

      {isLoading ? (
        <div className="grid gap-4 lg:grid-cols-[380px_1fr]">
          <div className="space-y-3 rounded-2xl border border-line bg-surface p-4">
            {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-16" />)}
          </div>
          <div className="rounded-2xl border border-line bg-surface p-6"><Skeleton className="h-64" /></div>
        </div>
      ) : (
        <div className="grid overflow-hidden rounded-2xl border border-line bg-surface shadow-card lg:h-[calc(100vh-230px)] lg:min-h-[560px] lg:grid-cols-[380px_minmax(0,1fr)]">
          {/* List */}
          <div className="flex min-h-0 flex-col border-b border-line lg:border-b-0 lg:border-r">
            <div className="flex gap-1 border-b border-line p-2" role="tablist" aria-label="Reply filter">
              {([
                ["open", "Inbox"],
                ["review", "To review"],
                ["resolved", "Resolved"],
              ] as [Filter, string][]).map(([key, text]) => (
                <button
                  key={key}
                  role="tab"
                  aria-selected={filter === key}
                  onClick={() => setFilter(key)}
                  className={cn(
                    "flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-[12.5px] font-semibold transition",
                    filter === key ? "bg-primary/10 text-primary" : "text-muted hover:bg-subtle hover:text-ink",
                  )}
                >
                  {text}
                  <span className={cn("tnum rounded-full px-1.5 text-[10.5px]", filter === key ? "bg-primary text-white" : "bg-subtle text-muted", key === "review" && counts.review > 0 && filter !== key && "bg-warning/15 text-warning")}>
                    {counts[key]}
                  </span>
                </button>
              ))}
            </div>
            <ul className="min-h-0 flex-1 overflow-y-auto">
              {list.length === 0 && (
                <li className="px-6 py-16 text-center text-sm text-muted">
                  {filter === "review" ? "Nothing waiting for review. The AI handled everything it was sure about." : filter === "resolved" ? "No resolved replies yet." : "No open replies. Inbound customer messages land here."}
                </li>
              )}
              {list.map((r) => {
                const name = r.customerName ?? r.customerEmail ?? "Client";
                const active = selected?.id === r.id;
                return (
                  <li key={r.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(r.id)}
                      className={cn(
                        "relative flex w-full gap-3 border-b border-line/70 px-4 py-3.5 text-left transition",
                        active ? "bg-primary/[0.06]" : "hover:bg-subtle/60",
                      )}
                    >
                      {active && <span className="absolute inset-y-0 left-0 w-[3px] bg-primary" />}
                      <Avatar name={name} />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          <span className="truncate text-[13px] font-semibold text-ink">{name}</span>
                          <span className="ml-auto shrink-0 text-[11px] text-muted">{timeAgo(r.createdAt)}</span>
                        </span>
                        <span className="mt-0.5 block truncate text-[12.5px] text-muted">{r.content}</span>
                        <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          <Badge tone={r.classification}>{label(r.classification)}</Badge>
                          {r.needsReview && !r.resolved ? <Badge tone="needs_review">Needs review</Badge> : null}
                          {r.invoiceNumber ? <span className="truncate text-[11px] text-muted">#{r.invoiceNumber}</span> : null}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Detail */}
          <div className="min-h-[420px] min-w-0">
            {selected ? (
              <ReplyDetail key={selected.id} reply={selected} />
            ) : (
              <div className="flex h-full flex-col items-center justify-center gap-3 p-10 text-center">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                  <Icon name="inbox" />
                </span>
                <p className="text-sm text-muted">Select a reply to see the AI's read and the suggested response.</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
