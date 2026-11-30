"use client";

import { useMemo, useState } from "react";
import { formatGnot, shortAddr, timeAgo } from "@/lib/format";
import { useActivity, useEscrow, useNow } from "@/lib/useTavern";
import { EmptyState, ErrorBox, EscrowCard, LoadingList, SourceBanner } from "@/components/ui";
import type { ActivityKind } from "@/lib/types";

const KIND_ICON: Record<ActivityKind, string> = {
  InvoiceCreated: "📜",
  Paid: "💰",
  AgentPaid: "🤖",
  Released: "✅",
  Refunded: "↩️",
  Disputed: "⚖️",
  DisputeResolved: "⚖️",
  AgentRegistered: "🤖",
  AgentRevoked: "🚫",
  Cancelled: "🚫",
  Expired: "⌛",
};

const FILTERS: ("All" | ActivityKind)[] = [
  "All",
  "InvoiceCreated",
  "Paid",
  "AgentPaid",
  "Released",
  "Refunded",
  "Disputed",
  "AgentRegistered",
  "AgentRevoked",
];

export default function ActivityPage() {
  const { data, source, notice, loading, error, refresh } = useActivity();
  const escrow = useEscrow();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("All");
  const now = useNow(30_000);

  const filtered = useMemo(() => {
    const list = (data ?? []).slice().sort((a, b) => b.at - a.at);
    return filter === "All" ? list : list.filter((e) => e.kind === filter);
  }, [data, filter]);

  return (
    <>
      <SourceBanner source={source} notice={notice} />
      <main className="shell">
        <p className="eyebrow">Every move, on-chain</p>
        <h1 style={{ fontSize: 34 }}>Activity</h1>
        <p className="muted mt" style={{ maxWidth: 600 }}>
          Invoices created, payments locked, escrow released, disputes ruled, agents
          registered and revoked — the tavern&apos;s public ledger.
        </p>

        <div className="grid two mt">
          <div>
            {error ? <ErrorBox message={error} onRetry={refresh} /> : null}
            <div className="chip-row mb" role="group" aria-label="Filter activity">
              {FILTERS.map((f) => (
                <button key={f} type="button" className="chip" aria-pressed={filter === f} onClick={() => setFilter(f)}>
                  {f}
                </button>
              ))}
            </div>
            {loading ? (
              <LoadingList rows={5} />
            ) : filtered.length === 0 ? (
              <EmptyState title="No activity here yet" body="Try a different filter, or check back after the next payment." />
            ) : (
              <div className="feed card">
                {filtered.map((e) => (
                  <div key={e.id} className="feed-item">
                    <span className="feed-icon" aria-hidden="true">{KIND_ICON[e.kind]}</span>
                    <span>
                      <span className="detail">{e.detail}</span>
                      <span className="meta" style={{ display: "block" }}>
                        {e.invoiceId ? <>invoice #{e.invoiceId} · </> : null}
                        by {shortAddr(e.actor)}
                        {e.amountUgnot ? <> · {formatGnot(e.amountUgnot)}</> : null}
                        {e.txHash ? <> · <span className="mono">{shortAddr(e.txHash, 8, 6)}</span></> : null}
                      </span>
                    </span>
                    <span className="when small muted" style={{ whiteSpace: "nowrap" }}>{timeAgo(e.at, now)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div>
            {escrow.data ? (
              <EscrowCard lockedUgnot={escrow.data.lockedUgnot} paidCount={escrow.data.paidCount} />
            ) : null}
            <div className="card mt">
              <h2>Settled so far</h2>
              <dl className="kv mt">
                <dt>Released to payees</dt>
                <dd className="num">{escrow.data ? formatGnot(escrow.data.releasedTotalUgnot) : "—"}</dd>
                <dt>Refunded to payers</dt>
                <dd className="num">{escrow.data ? formatGnot(escrow.data.refundedTotalUgnot) : "—"}</dd>
                <dt>Currently locked</dt>
                <dd className="num">{escrow.data ? formatGnot(escrow.data.lockedUgnot) : "—"}</dd>
              </dl>
              <p className="small muted mt">
                Invariant, checked on every settlement: money in == money out. The vault
                never holds more — or less — than the sum of unpaid invoices.
              </p>
            </div>
          </div>
        </div>
      </main>
    </>
  );
}
