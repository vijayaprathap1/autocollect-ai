import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Button,
  Card,
  Icon,
  Input,
  PageHeader,
  Panel,
  Spinner,
} from "@/components/ui";
import { useToast } from "@/components/Toast";
import {
  getMonthlyReport,
  getReportSettings,
  updateReportSettings,
  type MonthlyReportDto,
} from "@/lib/api";
import { formatMoney } from "@/lib/format";
import { useMe } from "@/lib/me";

/** The last 12 months as YYYY-MM, newest first; index 0 is the current month. */
function recentMonths(now = new Date()): { value: string; label: string }[] {
  return Array.from({ length: 12 }, (_, i) => {
    const d = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1),
    );
    const label = d.toLocaleString(undefined, {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });
    return {
      value: d.toISOString().slice(0, 7),
      label: i === 0 ? `${label} (so far)` : label,
    };
  });
}

/**
 * Printable monthly collection report — the same numbers as the email that
 * goes out on the 1st. "Print / Save as PDF" uses the browser's print dialog.
 */
export function MonthlyReport() {
  const months = useMemo(() => recentMonths(), []);
  const [params, setParams] = useSearchParams();
  const month =
    params.get("month") && months.some((m) => m.value === params.get("month"))
      ? params.get("month")!
      : months[1].value;
  const { data, isLoading, error } = useQuery({
    queryKey: ["monthly-report", month],
    queryFn: () => getMonthlyReport(month),
  });

  return (
    <div>
      <div className="print:hidden">
        <PageHeader
          title="Monthly report"
          subtitle="What was collected, what's still owed, and how fast customers paid. Sent to your report recipients on the 1st of each month."
          actions={
            <>
              <select
                aria-label="Report month"
                className="h-9 rounded-lg border border-line bg-surface px-3 text-[13px] font-medium text-ink"
                value={month}
                onChange={(e) =>
                  setParams({ month: e.target.value }, { replace: true })
                }
              >
                {months.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
              <Button
                variant="secondary"
                onClick={() => window.print()}
                disabled={!data}
              >
                <Icon name="printer" className="h-4 w-4" />
                Print / Save as PDF
              </Button>
            </>
          }
        />
      </div>
      {isLoading ? (
        <Card>
          <Spinner label="Building report…" />
        </Card>
      ) : error || !data ? (
        <Card>
          <p className="text-sm text-danger">
            {(error as Error)?.message ?? "Could not load the report."}
          </p>
        </Card>
      ) : (
        <ReportBody r={data} />
      )}
      <div className="mt-6 print:hidden">
        <ReportSettings />
      </div>
    </div>
  );
}

function ReportBody({ r }: { r: MonthlyReportDto }) {
  const m = (c: number) => formatMoney(c, r.currency);
  const base = r.baselineDays ?? r.previousDaysToPay;
  const versus =
    r.baselineDays != null ? "before AutoCollect" : "the month before";
  const faster =
    r.daysToPay != null && base != null
      ? Math.round((base - r.daysToPay) * 10) / 10
      : null;
  const tiles = [
    { label: "Invoices paid", value: String(r.invoicesPaid) },
    { label: "Paid after a reminder", value: m(r.collectedAfterReminder) },
    { label: "Reminders sent", value: r.remindersSent.toLocaleString() },
    { label: "Still outstanding", value: m(r.outstanding) },
    {
      label: `Overdue (${r.overdueCount})`,
      value: m(r.overdue),
      danger: r.overdue > 0,
    },
    {
      label: "Average days to pay",
      value: r.daysToPay == null ? "—" : `${r.daysToPay} days`,
    },
  ];
  return (
    <Card className="p-8 print:border-0 print:p-0 print:shadow-none">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-6">
        <div>
          <div className="text-xs font-semibold uppercase tracking-[0.12em] text-muted">
            Collection report · {r.month.label}
          </div>
          <h2 className="mt-1 text-2xl font-semibold tracking-tight text-ink">
            {r.orgName}
          </h2>
        </div>
        <div className="text-right text-xs text-muted">
          Prepared by {r.firmName ?? "AutoCollect AI"}
        </div>
      </div>
      <div className="py-8">
        <div className="text-sm text-muted">Collected in {r.month.label}</div>
        <div className="mt-1 text-[40px] font-semibold leading-none tracking-[-0.03em] text-ink tabular-nums">
          {m(r.collected)}
        </div>
        {r.daysToPay != null && (
          <p className="mt-3 text-sm text-muted">
            Customers paid in{" "}
            <span className="font-semibold text-ink">{r.daysToPay} days</span>{" "}
            on average
            {faster != null && faster > 0 ? (
              <>
                ,{" "}
                <span className="font-semibold text-success">
                  {faster} days faster
                </span>{" "}
                than {versus} ({base} days).
              </>
            ) : (
              "."
            )}
          </p>
        )}
      </div>
      <div className="grid gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-3">
        {tiles.map((t) => (
          <div key={t.label} className="bg-surface p-4">
            <div className="text-xs text-muted">{t.label}</div>
            <div
              className={`mt-1 text-lg font-semibold tabular-nums ${t.danger ? "text-danger" : "text-ink"}`}
            >
              {t.value}
            </div>
          </div>
        ))}
      </div>
      {r.topOverdue.length > 0 && (
        <div className="mt-8">
          <h3 className="text-sm font-semibold text-ink">
            Largest overdue balances
          </h3>
          <table className="mt-2 w-full text-sm">
            <tbody>
              {r.topOverdue.map((o, i) => (
                <tr
                  key={`${o.customer}-${i}`}
                  className="border-b border-line last:border-0"
                >
                  <td className="py-2">{o.customer}</td>
                  <td className="py-2 text-right text-muted">
                    {o.daysOverdue} days overdue
                  </td>
                  <td className="py-2 text-right font-medium tabular-nums">
                    {m(o.amount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-8 text-xs text-muted">
        Outstanding and overdue balances are as of today. Amounts in{" "}
        {r.currency.toUpperCase()}.
      </p>
    </Card>
  );
}

function ReportSettings() {
  const me = useMe();
  const isAdmin = me.user.role === "owner" || me.user.role === "admin";
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { data } = useQuery({
    queryKey: ["report-settings"],
    queryFn: getReportSettings,
  });
  const [enabled, setEnabled] = useState(true);
  const [recipients, setRecipients] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!data) return;
    setEnabled(data.enabled);
    setRecipients(data.recipients.join(", "));
  }, [data]);

  async function save() {
    const list = recipients
      .split(/[\s,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    setBusy(true);
    try {
      await updateReportSettings({ enabled, recipients: list });
      await queryClient.invalidateQueries({ queryKey: ["report-settings"] });
      showToast("Report settings saved.", "success");
    } catch (err) {
      showToast((err as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel
      title="Monthly email"
      description="Goes out on the 1st with last month's numbers. Months with no activity are skipped."
    >
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={enabled}
          disabled={!isAdmin}
          onChange={(e) => setEnabled(e.target.checked)}
        />
        Send the monthly report email
      </label>
      <label
        className="mt-4 block text-sm font-medium text-ink"
        htmlFor="report-recipients"
      >
        Recipients
      </label>
      <Input
        id="report-recipients"
        className="mt-1.5"
        value={recipients}
        disabled={!isAdmin}
        placeholder="Leave empty to send to the workspace owners and admins"
        onChange={(e) => setRecipients(e.target.value)}
      />
      <p className="mt-1.5 text-xs text-muted">
        Up to 10 addresses, separated by commas. Add your client's address to
        send it to them.
      </p>
      {isAdmin && (
        <Button className="mt-4" onClick={save} disabled={busy}>
          {busy ? "Saving…" : "Save"}
        </Button>
      )}
    </Panel>
  );
}
