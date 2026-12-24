import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Badge, Button, Card, Input } from "@/components/ui";
import { getDso, setDsoBaseline } from "@/lib/api";
import { useMe } from "@/lib/me";

/**
 * Baseline days-to-pay (before AutoCollect) vs invoices AutoCollect chased.
 * Backs the "paid 2 weeks faster" promise with the workspace's own numbers.
 */
export function PaidFasterCard() {
  const me = useMe();
  const canEdit = me.user.role === "owner" || me.user.role === "admin";
  const queryClient = useQueryClient();
  const { data } = useQuery({ queryKey: ["dso"], queryFn: getDso, staleTime: 60_000 });
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  const save = useMutation({
    mutationFn: (days: number) => setDsoBaseline(days),
    onSuccess: (next) => {
      queryClient.setQueryData(["dso"], next);
      setEditing(false);
    },
  });

  if (!data) return null;
  const p = data.progress;
  const { minSample, windowDays, editWindowDays } = data.rules;

  function submit(e: FormEvent) {
    e.preventDefault();
    const days = Number(value);
    if (Number.isInteger(days) && days >= 1 && days <= 365) save.mutate(days);
  }

  const form = (
    <form onSubmit={submit} className="mt-4 flex flex-wrap items-end gap-3">
      <label className="flex flex-col gap-1.5 text-[12.5px] font-medium text-ink">
        Days customers usually took to pay
        <Input type="number" inputMode="numeric" min={1} max={365} required value={value} onChange={(e) => setValue(e.target.value)} placeholder="e.g. 45" className="w-36" />
      </label>
      <Button type="submit" disabled={save.isPending}>
        {save.isPending ? "Saving…" : "Save baseline"}
      </Button>
      {data.baselineDays != null && (
        <Button type="button" variant="ghost" onClick={() => setEditing(false)}>
          Cancel
        </Button>
      )}
      {save.isError && <p className="w-full text-[12.5px] text-danger">{(save.error as Error).message}</p>}
      <p className="w-full text-[12px] text-muted">You can change it for {editWindowDays} days after saving; then it locks so the comparison stays fair.</p>
    </form>
  );

  return (
    <Card className="mt-4 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold text-ink">Paid-faster tracker</h2>
          <p className="mt-1 text-[13px] text-muted">Your average days-to-pay before AutoCollect, compared with invoices AutoCollect chased in the last {windowDays} days.</p>
        </div>
        {p.status === "ready" && (p.guaranteeMet ? <Badge tone="success">2+ weeks faster</Badge> : <Badge tone="info">Tracking</Badge>)}
      </div>

      {p.status === "no_baseline" && (canEdit ? form : <p className="mt-4 text-[13px] text-muted">An admin can set the baseline to start tracking.</p>)}

      {p.status !== "no_baseline" && editing && form}

      {p.status === "collecting" && !editing && (
        <div className="mt-4">
          <p className="text-[13.5px] text-ink">
            Baseline <span className="tnum font-semibold">{p.baselineDays} days</span>. Measuring: {p.sample} of {minSample} paid invoices so far.
          </p>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-line" aria-hidden="true">
            <div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, (p.sample / minSample) * 100)}%` }} />
          </div>
        </div>
      )}

      {p.status === "ready" && !editing && (
        <div className="mt-4 flex flex-wrap items-end gap-x-8 gap-y-3">
          <div>
            <p className="text-[12px] text-muted">Before</p>
            <p className="tnum text-2xl font-semibold text-ink">{p.baselineDays} days</p>
          </div>
          <div>
            <p className="text-[12px] text-muted">With AutoCollect</p>
            <p className="tnum text-2xl font-semibold text-ink">{p.currentDays} days</p>
          </div>
          <div>
            <p className="text-[12px] text-muted">Difference</p>
            <p className={`tnum text-2xl font-semibold ${p.daysFaster > 0 ? "text-success" : "text-ink"}`}>
              {p.daysFaster > 0 ? `${p.daysFaster} days faster` : p.daysFaster === 0 ? "No change yet" : `${-p.daysFaster} days slower`}
            </p>
          </div>
          <p className="text-[12px] text-muted">Based on {p.sample} paid invoices.</p>
        </div>
      )}

      {p.status !== "no_baseline" && !editing && canEdit && data.baselineEditable && (
        <button
          type="button"
          className="mt-3 text-[12.5px] font-medium text-primary hover:underline"
          onClick={() => {
            setValue(String(data.baselineDays ?? ""));
            setEditing(true);
          }}
        >
          Change baseline
        </button>
      )}
    </Card>
  );
}
