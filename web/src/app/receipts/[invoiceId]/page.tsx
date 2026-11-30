"use client";

import Link from "next/link";
import { use } from "react";
import { formatDateTime, formatGnot, shortAddr } from "@/lib/format";
import { useInvoice } from "@/lib/useTavern";
import { CopyButton, EmptyState, ErrorBox, LoadingList, SourceBanner, StatusChip } from "@/components/ui";
import { EXPLORER_TX_URL, GNOWEB_URL } from "@/lib/config";

export default function ReceiptPage({ params }: { params: Promise<{ invoiceId: string }> }) {
  const { invoiceId } = use(params);
  const numId = Number(invoiceId);
  const { data: inv, source, notice, loading, error, refresh } = useInvoice(numId);

  return (
    <>
      <SourceBanner source={source} notice={notice} />
      <main className="shell">
        {loading ? (
          <LoadingList rows={2} />
        ) : error ? (
          <ErrorBox message={error} onRetry={refresh} />
        ) : !inv ? (
          <EmptyState title={`Receipt for #${invoiceId} not found`} body="No invoice with this id exists yet." />
        ) : (
          <>
            <div className="row between no-print">
              <Link href={`/invoices/${inv.id}`}>← Back to invoice #{inv.id}</Link>
              <button type="button" className="btn small" onClick={() => window.print()}>
                🖨 Print / save as PDF
              </button>
            </div>
            <article className="receipt mt">
              <div className="r-head">
                <div style={{ fontSize: 34 }} aria-hidden="true">🍺</div>
                <h1 style={{ fontSize: 28 }}>TavernPay Receipt</h1>
                <p>Invoice #{inv.id} · {inv.memo}</p>
                <p style={{ marginTop: 8 }}><StatusChip status={inv.status} /></p>
              </div>
              <dl className="r-kv">
                <dt>Amount</dt>
                <dd><strong>{formatGnot(inv.amountUgnot)}</strong></dd>
                <dt>Payee</dt>
                <dd className="mono">{inv.payee}</dd>
                <dt>Payer</dt>
                <dd className="mono">{inv.payer ?? "— not paid yet"}</dd>
                <dt>Paid by agent</dt>
                <dd className="mono">{inv.paidByAgent ?? "—"}</dd>
                <dt>Judge</dt>
                <dd className="mono">{inv.judge}</dd>
                <dt>Created</dt>
                <dd>{formatDateTime(inv.createdAt)}</dd>
                <dt>Paid</dt>
                <dd>{inv.paidAt ? formatDateTime(inv.paidAt) : "—"}</dd>
                <dt>Released</dt>
                <dd>{inv.releasedAt ? formatDateTime(inv.releasedAt) : "—"}</dd>
                <dt>Settlement tx</dt>
                <dd className="mono">{inv.txHash ? shortAddr(inv.txHash, 12, 8) : "—"}</dd>
              </dl>
              <p className="r-total">{formatGnot(inv.amountUgnot)}</p>
              <p className="center" style={{ color: "#7a6435" }}>
                {inv.status === "Released"
                  ? "Settled — escrow released to the payee."
                  : inv.status === "Paid" || inv.status === "Disputed"
                    ? "Paid — funds held in TavernPay escrow until release or refund."
                    : inv.status === "Refunded"
                      ? "Refunded — escrow returned to the payer in full."
                      : "Unpaid — no funds have moved."}
              </p>
              <div className="r-foot">
                <p>TavernPay · Gno.land Onyx testnet · verify on gnoweb: {GNOWEB_URL}</p>
                {inv.txHash ? (
                  <p style={{ marginTop: 6 }}>
                    <a href={EXPLORER_TX_URL(inv.txHash)} target="_blank" rel="noreferrer">
                      View settlement transaction →
                    </a>
                  </p>
                ) : null}
              </div>
            </article>
            <p className="small muted center mt no-print">
              Share this page as the receipt — the link works for anyone, no wallet needed.{" "}
              <CopyButton text={`${typeof window !== "undefined" ? window.location.href : ""}`} label="copy receipt link" />
            </p>
          </>
        )}
      </main>
    </>
  );
}
