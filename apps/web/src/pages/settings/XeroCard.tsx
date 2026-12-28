import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Badge, Button, Card } from "@/components/ui";
import { useToast } from "@/components/Toast";
import {
  xeroAccounts,
  xeroConnect,
  xeroDisconnect,
  xeroSettings,
  xeroSync,
  type IntegrationDto,
} from "@/lib/api";
import { timeAgo } from "@/lib/format";

/** Xero: connect, sync, and optional payment write-back into a chosen bank account. */
export function XeroCard({
  xero,
  available,
  busy,
  setBusy,
}: {
  xero: IntegrationDto | undefined;
  /** False when Xero isn't set up on this server: shown as "coming soon". */
  available: boolean;
  busy: string | null;
  setBusy: (v: string | null) => void;
}) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const active = xero?.status === "active";
  const accounts = useQuery({
    queryKey: ["xero-accounts"],
    queryFn: xeroAccounts,
    enabled: active,
    staleTime: 5 * 60_000,
  });
  const [writeback, setWriteback] = useState(false);
  const [accountId, setAccountId] = useState("");
  useEffect(() => {
    setWriteback(Boolean(xero?.writebackEnabled));
    setAccountId(xero?.paymentAccountId ?? "");
  }, [xero?.writebackEnabled, xero?.paymentAccountId]);
  const dirty =
    writeback !== Boolean(xero?.writebackEnabled) ||
    accountId !== (xero?.paymentAccountId ?? "");

  async function run(key: string, fn: () => Promise<void>) {
    setBusy(key);
    try {
      await fn();
    } catch (err) {
      showToast((err as Error).message, "error");
    } finally {
      setBusy(null);
    }
  }

  const connect = () =>
    run("xero", async () => {
      window.location.assign((await xeroConnect()).url);
    });
  const sync = () =>
    run("xero-sync", async () => {
      const r = await xeroSync();
      showToast(
        `Synced ${r.synced} invoice${r.synced === 1 ? "" : "s"}${r.mock ? " (demo data)" : ""}`,
        "success",
      );
      await queryClient.invalidateQueries();
    });
  const disconnect = () =>
    run("xero-off", async () => {
      await xeroDisconnect();
      showToast("Xero disconnected", "success");
      await queryClient.invalidateQueries({ queryKey: ["integrations"] });
    });
  const save = () =>
    run("xero-save", async () => {
      const account = accounts.data?.accounts.find((a) => a.id === accountId);
      await xeroSettings({
        writebackEnabled: writeback,
        paymentAccountId: accountId || null,
        paymentAccountName: account?.name ?? null,
      });
      showToast(
        writeback
          ? "Payments will be recorded in Xero"
          : "Payment write-back turned off",
        "success",
      );
      await queryClient.invalidateQueries({ queryKey: ["integrations"] });
    });

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 font-medium">
            Xero
            {xero && xero.status !== "disconnected" && (
              <Badge tone={active ? "paid" : "failed"}>
                {xero.status === "error" ? "reconnect needed" : xero.status}
              </Badge>
            )}
            {!available && (!xero || xero.status === "disconnected") && <Badge tone="delivered">coming soon</Badge>}
          </div>
          <p className="mt-1 text-sm text-muted">
            {active
              ? `${xero?.organisation ? `${xero.organisation} · ` : ""}Syncs every 15 minutes${xero?.lastSyncAt ? ` · last sync ${timeAgo(xero.lastSyncAt)}` : ""}.`
              : !available
                ? "Xero is coming soon. Until then, export open invoices from Xero and use CSV import."
                : "Pull sales invoices, contacts and payments from Xero automatically."}
          </p>
          {xero?.status === "error" && xero.lastError && (
            <p className="mt-1 text-xs text-danger">{xero.lastError}</p>
          )}
        </div>
        <div className="flex gap-2">
          {active && (
            <>
              <Button
                variant="secondary"
                onClick={sync}
                disabled={busy !== null}
              >
                {busy === "xero-sync" ? "Syncing…" : "Sync now"}
              </Button>
              <Button
                variant="secondary"
                onClick={disconnect}
                disabled={busy !== null}
              >
                Disconnect
              </Button>
            </>
          )}
          {!active && (available || (xero && xero.status !== "disconnected")) && (
            <Button onClick={connect} disabled={busy !== null}>
              {busy === "xero"
                ? "Redirecting…"
                : xero && xero.status !== "disconnected"
                  ? "Reconnect"
                  : "Connect Xero"}
            </Button>
          )}
        </div>
      </div>
      {active && (
        <div className="mt-4 border-t border-line pt-4">
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              className="mt-0.5"
              checked={writeback}
              onChange={(e) => setWriteback(e.target.checked)}
            />
            <span>
              <span className="font-medium text-ink">
                Record payments in Xero
              </span>
              <span className="block text-xs text-muted">
                When a customer pays through an AutoCollect pay link, the
                payment is added to the Xero invoice so your books match.
              </span>
            </span>
          </label>
          {writeback && (
            <div className="mt-3 max-w-sm">
              <label
                className="text-xs font-medium text-muted"
                htmlFor="xero-account"
              >
                Bank account to record payments in
              </label>
              <select
                id="xero-account"
                className="mt-1 h-9 w-full rounded-lg border border-line bg-surface px-3 text-sm text-ink"
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                disabled={accounts.isLoading}
              >
                <option value="">
                  {accounts.isLoading
                    ? "Loading accounts…"
                    : "Choose an account"}
                </option>
                {accounts.data?.accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                    {a.code ? ` (${a.code})` : ""}
                    {a.currency ? ` · ${a.currency}` : ""}
                  </option>
                ))}
              </select>
            </div>
          )}
          {dirty && (
            <Button
              className="mt-3"
              onClick={save}
              disabled={busy !== null || (writeback && !accountId)}
            >
              {busy === "xero-save" ? "Saving…" : "Save"}
            </Button>
          )}
        </div>
      )}
    </Card>
  );
}
