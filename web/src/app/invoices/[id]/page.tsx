"use client";

import Link from "next/link";
import { use, useState } from "react";
import { judgeBondFor, tavernWrites } from "@/lib/adena";
import { cliCommands } from "@/lib/demo-cli";
import { formatDateTime, formatGnot, shortAddr } from "@/lib/format";
import { useInvoice, useNow } from "@/lib/useTavern";
import { useWallet } from "@/components/Wallet";
import { useToast } from "@/components/Toast";
import {
  CopyButton,
  Countdown,
  EmptyState,
  ErrorBox,
  LoadingList,
  SourceBanner,
  StatusChip,
} from "@/components/ui";

export default function InvoiceDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const numId = Number(id);
  const { data: inv, source, notice, loading, error, refresh } = useInvoice(numId);
  const { state: wallet } = useWallet();
  const toast = useToast();
  const now = useNow(1000);
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [disputeReason, setDisputeReason] = useState("");
  const [showDispute, setShowDispute] = useState(false);

  const connected = wallet.status === "connected";
  const myAddr = connected ? wallet.address : null;
  const isPayee = myAddr !== null && inv?.payee === myAddr;
  const isPayer = myAddr !== null && inv?.payer === myAddr;
  const isJudge = myAddr !== null && inv?.judge === myAddr;

  async function run(label: string, fn: () => Promise<{ ok: boolean; hash?: string; error?: string }>) {
    if (!connected) {
      setActionError("Connect Adena (Onyx testnet) first — writes need your signature.");
      return;
    }
    setBusy(label);
    setActionError(null);
    const res = await fn();
    setBusy(null);
    if (res.ok) {
      toast(`${label} submitted${res.hash ? ` — tx ${res.hash.slice(0, 12)}…` : ""}. Refreshing…`, "good");
      setTimeout(refresh, 4000);
    } else {
      setActionError(res.error ?? "The transaction failed.");
    }
  }

  return (
    <>
      <SourceBanner source={source} notice={notice} />
      <main className="shell">
        {loading ? (
          <LoadingList rows={3} />
        ) : error ? (
          <ErrorBox message={error} onRetry={refresh} />
        ) : !inv ? (
          <EmptyState title={`Invoice #${id} not found`} body="It may not exist yet, or the realm has no record of it." />
        ) : (
          <>
            <div className="row between">
              <div>
                <p className="eyebrow">Invoice #{inv.id}</p>
                <h1 style={{ fontSize: 32 }}>{inv.memo}</h1>
                <p className="muted mt">
                  Created {formatDateTime(inv.createdAt)} · <StatusChip status={inv.status} />{" "}
                  {inv.status === "Created" ? <Countdown expiresAt={inv.expiresAt} /> : null}
                </p>
              </div>
              <p style={{ fontFamily: "var(--font-display)", fontSize: 36, fontWeight: 700, color: "var(--gold-bright)" }}>
                {formatGnot(inv.amountUgnot)}
              </p>
            </div>

            <div className="grid two">
              <div className="card">
                <h2>Details</h2>
                <dl className="kv mt">
                  <dt>Payee</dt>
                  <dd><CopyButton text={inv.payee} label={shortAddr(inv.payee)} /></dd>
                  <dt>Payer</dt>
                  <dd>{inv.payer ? <CopyButton text={inv.payer} label={shortAddr(inv.payer)} /> : "— not paid yet"}</dd>
                  <dt>Judge</dt>
                  <dd><CopyButton text={inv.judge} label={shortAddr(inv.judge)} /></dd>
                  <dt>Expires</dt>
                  <dd>{inv.expiresAt === 0 ? "No expiry" : formatDateTime(inv.expiresAt)}</dd>
                  <dt>Paid at</dt>
                  <dd>{inv.paidAt ? formatDateTime(inv.paidAt) : "—"}</dd>
                  <dt>Released at</dt>
                  <dd>{inv.releasedAt ? formatDateTime(inv.releasedAt) : "—"}</dd>
                  <dt>Paid by agent</dt>
                  <dd>{inv.paidByAgent ? (<><span className="mono">{shortAddr(inv.paidByAgent)}</span> 🤖</>) : "—"}</dd>
                  <dt>Last tx</dt>
                  <dd>{inv.txHash ? <span className="mono">{shortAddr(inv.txHash, 10, 8)}</span> : "—"}</dd>
                </dl>
                <div className="row mt">
                  <Link href={`/receipts/${inv.id}`} className="btn small secondary">View receipt →</Link>
                  <button type="button" className="btn small ghost" onClick={() => { navigator.clipboard?.writeText(`${window.location.origin}/invoices/${inv.id}`).catch(() => undefined); toast("Payment link copied.", "good"); }}>
                    Copy payment link
                  </button>
                </div>
              </div>

              <div className="card">
                <h2>What happens next</h2>
                {inv.status === "Created" ? (
                  <>
                    <p className="sub">This invoice is open. Paying locks the exact amount in escrow — the payee receives nothing until delivery is confirmed.</p>
                    <div className="row mt">
                      <button
                        type="button"
                        className="btn"
                        disabled={busy !== null}
                        onClick={() => run("Pay", () => tavernWrites.payInvoice(inv.id, inv.amountUgnot))}
                      >
                        {busy === "Pay" ? (<><span className="spinner" /> Waiting for Adena…</>) : `Pay ${formatGnot(inv.amountUgnot)}`}
                      </button>
                      <button
                        type="button"
                        className="btn secondary"
                        disabled={busy !== null}
                        onClick={() => run("Pay as agent", () => tavernWrites.payInvoiceAsAgent(inv.id))}
                      >
                        Pay as my agent
                      </button>
                    </div>
                    {isPayee ? (
                      <button type="button" className="btn ghost small mt" disabled={busy !== null} onClick={() => run("Cancel", () => tavernWrites.cancelInvoice(inv.id))}>
                        Cancel this invoice
                      </button>
                    ) : null}
                    <p className="small muted mt">
                      {connected
                        ? "Paying sends the exact invoice amount + gas from your Adena wallet."
                        : "Connect Adena to pay. No wallet? Use the gnokey command below."}
                    </p>
                  </>
                ) : inv.status === "Paid" ? (
                  <>
                    <p className="sub">Paid — {formatGnot(inv.amountUgnot)} is locked in escrow. Release it once delivery is confirmed, or open a dispute.</p>
                    <div className="row mt">
                      <button type="button" className="btn" disabled={busy !== null} onClick={() => run("Confirm delivery", () => tavernWrites.confirmDelivery(inv.id))}>
                        {busy === "Confirm delivery" ? (<><span className="spinner" /> Waiting…</>) : "Confirm delivery — release"}
                      </button>
                      <button type="button" className="btn danger" disabled={busy !== null} onClick={() => setShowDispute((s) => !s)}>
                        Open dispute
                      </button>
                    </div>
                    {isJudge ? <p className="small muted mt">You are the judge on this invoice.</p> : null}
                    {isPayee ? <p className="small muted mt">You are the payee — only the payer can confirm delivery. If they never do, you can claim the release after the 7-day timeout (gnokey ClaimRelease).</p> : null}
                    {isPayer ? <p className="small muted mt">You paid this invoice — release only after you received what was ordered.</p> : null}
                    {showDispute ? (
                      <div className="mt" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                        <input className="input" placeholder="Reason for the dispute…" value={disputeReason} onChange={(e) => setDisputeReason(e.target.value)} />
                        <button type="button" className="btn danger" disabled={busy !== null || disputeReason.trim() === ""} onClick={() => run("Dispute", () => tavernWrites.disputeInvoice(inv.id, disputeReason.trim()))}>
                          Submit dispute
                        </button>
                      </div>
                    ) : null}
                  </>
                ) : inv.status === "Disputed" ? (
                  <>
                    <p className="sub">Under dispute — judge {shortAddr(inv.judge)} rules release or refund, and earns 1% only when they rule.</p>
                    {isJudge ? (
                      <div className="row mt">
                        <button type="button" className="btn" disabled={busy !== null} onClick={() => run("Rule: release", () => tavernWrites.resolveDispute(inv.id, true, judgeBondFor(inv.amountUgnot)))}>
                          Rule: release to payee
                        </button>
                        <button type="button" className="btn danger" disabled={busy !== null} onClick={() => run("Rule: refund", () => tavernWrites.resolveDispute(inv.id, false, judgeBondFor(inv.amountUgnot)))}>
                          Rule: refund payer
                        </button>
                      </div>
                    ) : (
                      <p className="small muted mt">Waiting on the judge. Only the judge&apos;s address can resolve this dispute.</p>
                    )}
                  </>
                ) : inv.status === "Released" ? (
                  <p className="sub">✅ Settled — escrow released to the payee{inv.releasedAt ? ` on ${formatDateTime(inv.releasedAt)}` : ""}. Money in == money out.</p>
                ) : inv.status === "Refunded" ? (
                  <p className="sub">↩️ Settled — escrow refunded to the payer in full. Money in == money out.</p>
                ) : inv.status === "Expired" ? (
                  <p className="sub">⌛ This invoice expired unpaid. Nothing was ever locked, nothing is owed.</p>
                ) : (
                  <p className="sub">🚫 Cancelled by the creator before payment. Nothing was ever locked.</p>
                )}
                {actionError ? <div className="callout bad mt">{actionError}</div> : null}
                {!connected && (inv.status === "Created" || inv.status === "Paid" || inv.status === "Disputed") ? (
                  <div className="callout mt">
                    <strong>No Adena?</strong> Every action above has a terminal equivalent — see
                    the command below, or connect Adena to click instead of type.
                  </div>
                ) : null}
              </div>
            </div>

            <div className="card">
              <h3>Terminal path (gnokey)</h3>
              <p className="sub">Same calls the buttons make, for the demo video and for judges without Adena:</p>
              <div className="cli-box mt">
                {inv.status === "Created"
                  ? cliCommands.payInvoice(inv.id, inv.amountUgnot)
                  : inv.status === "Paid"
                    ? `${cliCommands.confirmDelivery(inv.id)}\n${cliCommands.disputeInvoice(inv.id, "reason…")}`
                    : inv.status === "Disputed"
                      ? cliCommands.resolveDispute(inv.id, true, judgeBondFor(inv.amountUgnot))
                      : `# invoice #${inv.id} is ${inv.status} — no further action`}
              </div>
            </div>
          </>
        )}
      </main>
    </>
  );
}
