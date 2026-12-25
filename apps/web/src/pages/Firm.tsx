import { useMemo, useState, type ChangeEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Badge,
  Button,
  Card,
  PageHeader,
  Panel,
  Spinner,
  StatCard,
  Textarea,
} from "@/components/ui";
import { useToast } from "@/components/Toast";
import {
  createClients,
  getFirmOverview,
  previewClients,
  switchOrganization,
  type ClientRowDto,
  type FirmWorkspaceDto,
} from "@/lib/api";
import { formatMoney } from "@/lib/format";

const SAMPLE =
  "name,timezone,report email\nAcme Ltd,Europe/London,ap@acme.example\nBolt Inc,America/New_York,";

/**
 * Firm overview: every workspace the user belongs to, with what needs
 * attention, plus bulk creation of client workspaces on the Firm plan.
 */
export function Firm() {
  const { data, isLoading } = useQuery({
    queryKey: ["firm-overview"],
    queryFn: getFirmOverview,
  });
  const workspaces = data?.workspaces ?? [];

  // Totals only make sense in one currency: sum the most common one.
  const totals = useMemo(() => {
    if (!workspaces.length) return null;
    const counts = new Map<string, number>();
    for (const w of workspaces)
      counts.set(w.currency, (counts.get(w.currency) ?? 0) + 1);
    const currency = [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
    const same = workspaces.filter((w) => w.currency === currency);
    return {
      currency,
      mixed: same.length !== workspaces.length,
      outstanding: same.reduce((s, w) => s + w.outstanding, 0),
      overdue: same.reduce((s, w) => s + w.overdue, 0),
      collected: same.reduce((s, w) => s + w.collectedThisMonth, 0),
      needsReview: workspaces.reduce(
        (s, w) => s + w.needsReview + w.openDisputes,
        0,
      ),
    };
  }, [workspaces]);

  return (
    <div>
      <PageHeader
        title="Clients"
        subtitle="Every workspace you belong to, with what needs attention today."
      />
      {isLoading || !data ? (
        <Card>
          <Spinner label="Loading workspaces…" />
        </Card>
      ) : (
        <div className="space-y-6">
          {totals && (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard
                label="Outstanding"
                value={formatMoney(totals.outstanding, totals.currency)}
                icon="invoice"
                hint={
                  totals.mixed
                    ? `${totals.currency.toUpperCase()} workspaces only`
                    : `${workspaces.length} workspace${workspaces.length === 1 ? "" : "s"}`
                }
              />
              <StatCard
                label="Overdue"
                value={formatMoney(totals.overdue, totals.currency)}
                icon="alert"
                tone="danger"
              />
              <StatCard
                label="Collected this month"
                value={formatMoney(totals.collected, totals.currency)}
                icon="cash"
                tone="success"
              />
              <StatCard
                label="Needs a person"
                value={totals.needsReview}
                icon="inbox"
                tone="warning"
                hint="Replies to review and open disputes"
              />
            </div>
          )}
          <WorkspaceTable workspaces={workspaces} />
          <AddClients firm={data.firm} />
        </div>
      )}
    </div>
  );
}

function WorkspaceTable({ workspaces }: { workspaces: FirmWorkspaceDto[] }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [busy, setBusy] = useState<string | null>(null);

  async function open(w: FirmWorkspaceDto, to = "/dashboard") {
    if (w.current) return navigate(to);
    setBusy(w.id);
    try {
      await switchOrganization(w.id);
      queryClient.clear();
      navigate(to, { replace: true });
    } catch (err) {
      showToast((err as Error).message, "error");
      setBusy(null);
    }
  }

  return (
    <Card className="overflow-x-auto p-0">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-muted">
            <th className="px-4 py-3 font-medium">Workspace</th>
            <th className="px-4 py-3 text-right font-medium">Outstanding</th>
            <th className="px-4 py-3 text-right font-medium">Overdue</th>
            <th className="px-4 py-3 text-right font-medium">
              Collected this month
            </th>
            <th className="px-4 py-3 text-right font-medium">Needs review</th>
            <th className="px-4 py-3 text-right font-medium">Days to pay</th>
            <th className="px-4 py-3" />
          </tr>
        </thead>
        <tbody>
          {workspaces.map((w) => {
            const attention = w.needsReview + w.openDisputes;
            return (
              <tr
                key={w.id}
                className="border-b border-line last:border-0 hover:bg-bg"
              >
                <td className="px-4 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-ink">{w.name}</span>
                    {w.parentTenantId ? (
                      <Badge tone="info">Client</Badge>
                    ) : w.plan === "agency" ? (
                      <Badge tone="primary">Firm</Badge>
                    ) : null}
                    {w.current && <Badge tone="neutral">Current</Badge>}
                  </div>
                  <div className="mt-0.5 text-xs capitalize text-muted">
                    {w.role}
                  </div>
                </td>
                <td className="px-4 py-3 text-right tabular-nums">
                  {formatMoney(w.outstanding, w.currency)}
                </td>
                <td className="px-4 py-3 text-right tabular-nums">
                  <span
                    className={
                      w.overdue > 0 ? "font-medium text-danger" : "text-muted"
                    }
                  >
                    {formatMoney(w.overdue, w.currency)}
                  </span>
                  {w.overdueCount > 0 && (
                    <div className="text-xs text-muted">
                      {w.overdueCount} invoice{w.overdueCount === 1 ? "" : "s"}
                    </div>
                  )}
                </td>
                <td className="px-4 py-3 text-right tabular-nums">
                  {formatMoney(w.collectedThisMonth, w.currency)}
                </td>
                <td className="px-4 py-3 text-right tabular-nums">
                  {attention > 0 ? (
                    <button
                      type="button"
                      className="font-semibold text-warning hover:underline"
                      onClick={() =>
                        open(w, w.needsReview > 0 ? "/replies" : "/disputes")
                      }
                    >
                      {attention}
                    </button>
                  ) : (
                    <span className="text-muted">0</span>
                  )}
                </td>
                <td className="px-4 py-3 text-right tabular-nums">
                  {w.daysToPay == null ? (
                    <span className="text-muted">—</span>
                  ) : (
                    `${w.daysToPay} d`
                  )}
                  {w.baselineDays != null && w.daysToPay != null && (
                    <div className="text-xs text-muted">
                      was {w.baselineDays} d
                    </div>
                  )}
                </td>
                <td className="px-4 py-3 text-right">
                  <Button
                    variant="secondary"
                    disabled={busy !== null}
                    onClick={() => open(w)}
                  >
                    {busy === w.id ? "Opening…" : "Open"}
                  </Button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Card>
  );
}

function AddClients({
  firm,
}: {
  firm: {
    canAddClients: boolean;
    reason: string | null;
    clientCount: number;
    clientLimit: number;
  };
}) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [csv, setCsv] = useState("");
  const [preview, setPreview] = useState<{
    rows: ClientRowDto[];
    errors: string[];
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const remaining = firm.clientLimit - firm.clientCount;

  if (!firm.canAddClients) {
    return (
      <Panel
        title="Add client workspaces"
        description="Collect for each client in their own workspace, with their own customers, reminders and reports."
      >
        <p className="text-sm text-muted">{firm.reason}</p>
        {firm.reason?.includes("Firm plan") && (
          <Link
            to="/settings?tab=billing"
            className="mt-3 inline-block text-sm font-semibold text-primary hover:underline"
          >
            See the Firm plan
          </Link>
        )}
      </Panel>
    );
  }

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 64 * 1024)
      return showToast("That file is larger than 64 KB.", "error");
    setCsv(await file.text());
    setPreview(null);
  }

  async function check() {
    setBusy(true);
    try {
      setPreview(await previewClients(csv));
    } catch (err) {
      showToast((err as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function create() {
    setBusy(true);
    try {
      const res = await createClients(csv);
      showToast(
        `Created ${res.created.length} client workspace${res.created.length === 1 ? "" : "s"}.`,
        "success",
      );
      setCsv("");
      setPreview(null);
      await queryClient.invalidateQueries({ queryKey: ["firm-overview"] });
      await queryClient.invalidateQueries({ queryKey: ["organizations"] });
      await queryClient.invalidateQueries({ queryKey: ["me"] });
    } catch (err) {
      showToast((err as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel
      title="Add client workspaces"
      description={`One line per client: name, then optional time zone and the email that gets their monthly report. ${remaining} of ${firm.clientLimit} left on your Firm plan.`}
      actions={
        <label className="cursor-pointer text-[13px] font-semibold text-primary hover:underline">
          Upload CSV
          <input
            type="file"
            accept=".csv,text/csv,text/plain"
            className="sr-only"
            onChange={onFile}
          />
        </label>
      }
    >
      <Textarea
        rows={6}
        value={csv}
        placeholder={SAMPLE}
        aria-label="Client list"
        className="font-mono text-[13px]"
        onChange={(e) => {
          setCsv(e.target.value);
          setPreview(null);
        }}
      />
      <p className="mt-2 text-xs text-muted">
        Each client gets Growth limits (unlimited invoices, 1,000 reminders a
        month, 3 seats) while you stay on Firm. You become the owner; invite
        your team or the client from their workspace.
      </p>
      {preview && (
        <div className="mt-4 space-y-2 text-sm">
          {preview.errors.length > 0 && (
            <ul className="space-y-1 rounded-lg bg-danger/10 p-3 text-danger">
              {preview.errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          )}
          {preview.rows.length > 0 && (
            <ul className="divide-y divide-line rounded-lg border border-line">
              {preview.rows.map((r) => (
                <li
                  key={r.name}
                  className="flex flex-wrap justify-between gap-2 px-3 py-2"
                >
                  <span className="font-medium">{r.name}</span>
                  <span className="text-muted">
                    {[
                      r.timezone ?? "Firm's time zone",
                      r.reportEmail ?? "Report to owners",
                    ].join(" · ")}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <div className="mt-4 flex gap-2">
        {!preview || preview.errors.length > 0 ? (
          <Button onClick={check} disabled={busy || !csv.trim()}>
            {busy ? "Checking…" : "Check list"}
          </Button>
        ) : (
          <>
            <Button
              onClick={create}
              disabled={busy || preview.rows.length === 0}
            >
              {busy
                ? "Creating…"
                : `Create ${preview.rows.length} workspace${preview.rows.length === 1 ? "" : "s"}`}
            </Button>
            <Button
              variant="secondary"
              onClick={() => setPreview(null)}
              disabled={busy}
            >
              Edit list
            </Button>
          </>
        )}
      </div>
    </Panel>
  );
}
