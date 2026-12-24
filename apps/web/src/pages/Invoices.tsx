import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Badge, Button, Card, EmptyState, Input, PageHeader, Pagination, Spinner, useToast } from "@/components/ui";
import { useConfirmDialog } from "@/components/ConfirmDialog";
import { bulkInvoices, deleteFilter, exportInvoicesUrl, getInvoices, getSavedFilters, invoiceAction, saveFilter, type InvoiceDto } from "@/lib/api";
import { daysUntil, formatDate, formatMoney } from "@/lib/format";
import { useMe } from "@/lib/me";

type Filter = "all" | "open" | "overdue" | "paid" | "paused" | "void" | "uncollectible";

const FILTERS: { value: Filter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "open", label: "Open" },
  { value: "overdue", label: "Overdue" },
  { value: "paid", label: "Paid" },
  { value: "paused", label: "Paused" },
  { value: "void", label: "Void" },
];

export function Invoices() {
  const me = useMe();
  const { open, close, setLoading, ConfirmDialog } = useConfirmDialog();
  const [filter, setFilter] = useState<Filter>("all");
  const [source, setSource] = useState<string>("all");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<string[]>([]);
  const [filterName, setFilterName] = useState("");
  const pageSize = 25;

  const statusParam = filter === "all" ? undefined : filter;
  const sourceParam = source === "all" ? undefined : source;

  const saved = useQuery({ queryKey: ["saved-filters"], queryFn: getSavedFilters });
  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: ["invoices", statusParam, sourceParam, q, page],
    queryFn: () => getInvoices({ status: statusParam, source: sourceParam, q: q || undefined, limit: pageSize, offset: page * pageSize }),
  });

  const invoices = useMemo(() => data?.invoices ?? [], [data]);

  const { showToast } = useToast();

  async function runAction(inv: InvoiceDto, action: string) {
    try {
      await invoiceAction(inv.id, action);
      await refetch();
      showToast("Action completed successfully", "success");
    } catch (err) {
      console.error(err);
      const apiErr = err as { message?: string };
      showToast(apiErr.message ?? "Action failed", "error");
    }
  }

  // Confirm dialog handlers
  const confirmPause = (inv: InvoiceDto) => open(
    "Pause invoice",
    `Are you sure you want to pause reminders for "${inv.customerName ?? inv.externalId ?? "this invoice"}"?`,
    () => { setLoading(true); runAction(inv, "pause").finally(() => { setLoading(false); close(); }); },
    { variant: "secondary", confirmText: "Pause", cancelText: "Keep active" }
  );

  const confirmResume = (inv: InvoiceDto) => open(
    "Resume invoice",
    `Resume automated reminders for "${inv.customerName ?? inv.externalId ?? "this invoice"}"?`,
    () => { setLoading(true); runAction(inv, "resume").finally(() => { setLoading(false); close(); }); },
    { variant: "primary", confirmText: "Resume", cancelText: "Stay paused" }
  );

  const confirmMarkPaid = (inv: InvoiceDto) => open(
    "Mark as paid",
    `Mark "${inv.customerName ?? inv.externalId ?? "this invoice"}" as paid? This will stop all future reminders.`,
    () => { setLoading(true); runAction(inv, "mark_paid").finally(() => { setLoading(false); close(); }); },
    { variant: "danger", confirmText: "Mark paid", cancelText: "Cancel" }
  );

  const noSource = !me.tenant?.invoiceCount;

  return (
    <div>
      <PageHeader
        title="Invoices"
        subtitle="Track what's owed and what's on the way."
        actions={
          <span className="flex gap-2">
            {selected.length > 0 && (
              <>
                <Button type="button" variant="secondary" onClick={() => bulkInvoices(selected, "pause").then((r) => { showToast(`Paused ${r.updated}`, "success"); setSelected([]); void refetch(); }).catch((e) => showToast((e as Error).message, "error"))}>
                  Pause selected
                </Button>
                <Button type="button" variant="secondary" onClick={() => bulkInvoices(selected, "resume").then((r) => { showToast(`Resumed ${r.updated}`, "success"); setSelected([]); void refetch(); }).catch((e) => showToast((e as Error).message, "error"))}>
                  Resume selected
                </Button>
              </>
            )}
            <a className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line bg-surface px-3.5 text-[13px] font-semibold text-ink shadow-card transition hover:bg-subtle" href={exportInvoicesUrl("csv", { status: filter, source, q })}>CSV</a>
            <a className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line bg-surface px-3.5 text-[13px] font-semibold text-ink shadow-card transition hover:bg-subtle" href={exportInvoicesUrl("xls", { status: filter, source, q })}>Excel</a>
          </span>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="flex h-9 items-center gap-0.5 rounded-lg border border-line bg-surface p-0.5 shadow-card">
          {FILTERS.map((f) => (
            <button
              key={f.value}
              onClick={() => {
                setFilter(f.value);
                setPage(0);
              }}
              className={
                "h-full rounded-md px-3 text-[13px] font-semibold transition-colors " +
                (filter === f.value ? "bg-ink text-surface shadow-sm" : "text-muted hover:text-ink")
              }
            >
              {f.label}
            </button>
          ))}
        </div>
        <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); if (!filterName.trim()) return; saveFilter({ name: filterName.trim(), scope: "invoices", query: { status: filter, source, q } }).then(() => { setFilterName(""); showToast("View saved", "success"); void saved.refetch(); }).catch((err) => showToast((err as Error).message, "error")); }}>
          <Input aria-label="Saved view name" value={filterName} onChange={(e) => setFilterName(e.target.value)} placeholder="Save this view" />
          <Button type="submit" variant="secondary" disabled={!filterName.trim()}>Save</Button>
        </form>
        {(saved.data?.filters ?? []).filter((f) => f.scope === "invoices").map((f) => (
          <span key={f.id} className="inline-flex h-8 items-center gap-1.5 rounded-full border border-primary/20 bg-primary/[0.06] px-3 text-[13px] font-medium text-primary">
            <button type="button" onClick={() => { const query = f.query ?? {}; if (query.status) setFilter(query.status as Filter); if (query.source) setSource(query.source); setQ(query.q ?? ""); setPage(0); }}>{f.name}</button>
            <button type="button" aria-label={`Delete view ${f.name}`} className="text-muted" onClick={() => deleteFilter(f.id).then(() => saved.refetch()).catch((err) => showToast((err as Error).message, "error"))}>×</button>
          </span>
        ))}
        <select
          value={source}
          onChange={(e) => {
            setSource(e.target.value);
            setPage(0);
          }}
          className="h-9 rounded-lg border border-line bg-surface px-3 text-[13px] font-medium text-ink shadow-card outline-none focus:border-primary focus:ring-4 focus:ring-primary/15"
        >
          <option value="all">All sources</option>
          <option value="stripe">Stripe</option>
          <option value="csv">CSV</option>
        </select>
        <Input
          placeholder="Search client…"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setPage(0);
          }}
          className="max-w-xs"
        />
      </div>

      {isLoading ? (
        <Card>
          <Spinner label="Loading invoices…" />
        </Card>
      ) : invoices.length === 0 ? (
        <EmptyState
          title={noSource ? "No invoices yet" : "No invoices match"}
          description={
            noSource
              ? "Connect Stripe or upload a CSV to pull in your invoices. They'll appear here in seconds."
              : "Try adjusting your filters or search."
          }
          action={
            noSource ? (
              <Link to="/settings">
                <Button>Connect a source</Button>
              </Link>
            ) : undefined
          }
        />
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-muted">
                <th className="px-4 py-3 font-medium"><span className="sr-only">Select</span></th>
                <th className="px-4 py-3 font-medium">Client</th>
                <th className="px-4 py-3 font-medium">Amount</th>
                <th className="px-4 py-3 font-medium">Due</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Source</th>
                <th className="px-4 py-3 font-medium" />
              </tr>
            </thead>
            <tbody>
              {invoices.map((inv) => {
                const due = daysUntil(inv.dueDate);
                const overdue = inv.status === "open" && due !== null && due < 0;
                const dueLabel =
                  inv.status !== "paid" && due !== null
                    ? due < 0
                      ? `${Math.abs(due)}d overdue`
                      : due === 0
                        ? "due today"
                        : `${due}d`
                    : inv.dueDate
                      ? formatDate(inv.dueDate)
                      : "—";
                return (
                  <tr key={inv.id} className="border-b border-line last:border-0 hover:bg-bg">
                    <td className="px-4 py-3">
                      <input aria-label={`Select ${inv.externalId ?? inv.id}`} type="checkbox" checked={selected.includes(inv.id)} onChange={(e) => setSelected((cur) => e.target.checked ? [...cur, inv.id] : cur.filter((id) => id !== inv.id))} />
                    </td>
                    <td className="px-4 py-3">
                      <Link to={`/invoices/${inv.id}`} className="font-medium text-ink hover:text-primary">
                        {inv.customerName ?? "Unknown client"}
                      </Link>
                      <div className="text-xs text-muted">{inv.customerEmail ?? inv.externalId}</div>
                    </td>
                    <td className="px-4 py-3 font-semibold">
                      {formatMoney(inv.amountDue, inv.currency)}
                    </td>
                    <td className={"px-4 py-3 " + (overdue ? "font-medium text-danger" : "")}>
                      {dueLabel}
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={overdue ? "overdue" : inv.status}>{overdue ? "overdue" : inv.status}</Badge>
                    </td>
                    <td className="px-4 py-3 capitalize text-muted">{inv.source}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        {inv.status === "open" || inv.status === "paused" ? (
                          <>
                            <Button
                              variant="secondary"
                              className="px-2 py-1 text-xs"
                              onClick={() => inv.status === "paused" ? confirmResume(inv) : confirmPause(inv)}
                            >
                              {inv.status === "paused" ? "Resume" : "Pause"}
                            </Button>
                            <Button
                              variant="secondary"
                              className="px-2 py-1 text-xs"
                              onClick={() => confirmMarkPaid(inv)}
                            >
                              Mark paid
                            </Button>
                          </>
                        ) : null}
                        {inv.paymentLink ? (
                          <a
                            href={inv.paymentLink}
                            target="_blank"
                            rel="noreferrer"
                            className="rounded-md px-2 py-1 text-xs font-medium text-primary hover:bg-primary/10"
                          >
                            Pay link
                          </a>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <Pagination page={page} hasMore={data?.hasMore ?? false} onPageChange={setPage} disabled={isFetching} />
        </Card>
      )}
  
      {ConfirmDialog()}
    </div>
  );
}