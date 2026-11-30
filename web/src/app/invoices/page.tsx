"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { formatGnot, shortAddr, timeAgo } from "@/lib/format";
import { useInvoices, useNow } from "@/lib/useTavern";
import type { InvoiceStatus } from "@/lib/types";
import {
  Countdown,
  EmptyState,
  ErrorBox,
  LoadingList,
  SourceBanner,
  StatusChip,
} from "@/components/ui";

const FILTERS: ("All" | InvoiceStatus)[] = [
  "All",
  "Created",
  "Paid",
  "Released",
  "Refunded",
  "Disputed",
  "Expired",
  "Cancelled",
];

export default function InvoicesPage() {
  const { data, source, notice, loading, error, refresh } = useInvoices();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("All");
  const now = useNow(30_000);

  const filtered = useMemo(() => {
    const list = data ?? [];
    const q = query.trim().toLowerCase();
    return list
      .filter((i) => (filter === "All" ? true : i.status === filter))
      .filter((i) =>
        q === ""
          ? true
          : i.memo.toLowerCase().includes(q) ||
            i.payee.toLowerCase().includes(q) ||
            (i.payer ?? "").toLowerCase().includes(q) ||
            `#${i.id}` === q ||
            String(i.id) === q,
      )
      .sort((a, b) => b.id - a.id);
  }, [data, query, filter]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { All: (data ?? []).length };
    for (const i of data ?? []) c[i.status] = (c[i.status] ?? 0) + 1;
    return c;
  }, [data]);

  return (
    <>
      <SourceBanner source={source} notice={notice} />
      <main className="shell">
        <div className="row between">
          <div>
            <p className="eyebrow">The bar tab, on-chain</p>
            <h1 style={{ fontSize: 34 }}>Invoices</h1>
            <p className="muted mt" style={{ maxWidth: 560 }}>
              Every bill at the tavern. Pay one and the GNOT locks in escrow until delivery
              — the payee only gets it on release.
            </p>
          </div>
          <Link href="/invoices/new" className="btn">
            + New invoice
          </Link>
        </div>

        <div className="toolbar">
          <input
            type="search"
            className="input"
            placeholder="Search memo, address, or #id…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search invoices"
          />
        </div>
        <div className="chip-row" role="group" aria-label="Filter by status">
          {FILTERS.map((f) => (
            <button
              key={f}
              type="button"
              className="chip"
              aria-pressed={filter === f}
              onClick={() => setFilter(f)}
            >
              {f} ({counts[f] ?? 0})
            </button>
          ))}
        </div>

        {error ? <ErrorBox message={error} onRetry={refresh} /> : null}
        {loading ? (
          <LoadingList rows={4} />
        ) : filtered.length === 0 ? (
          <EmptyState
            title="No invoices match"
            body={query || filter !== "All" ? "Try a different search or status filter." : "No invoices yet — create the first one."}
          />
        ) : (
          <div className="inv-list">
            {filtered.map((i) => (
              <Link key={i.id} href={`/invoices/${i.id}`} className="inv-row">
                <span className="inv-id">#{i.id}</span>
                <span>
                  <span className="inv-memo">{i.memo}</span>
                  <span className="inv-meta">
                    <span>to {shortAddr(i.payee)}</span>
                    {i.payer ? <span>· paid by {shortAddr(i.payer)}</span> : null}
                    <span>· {timeAgo(i.createdAt, now)}</span>
                    <StatusChip status={i.status} />
                    {i.paidByAgent ? <span>· 🤖 agent</span> : null}
                  </span>
                  {i.status === "Created" ? <Countdown expiresAt={i.expiresAt} /> : null}
                </span>
                <span className="inv-amount">
                  <span className="amt num">{formatGnot(i.amountUgnot)}</span>
                  <span className="count" style={{ display: "block" }}>
                    <Link href={`/receipts/${i.id}`} onClick={(e) => e.stopPropagation()} className="small">
                      Receipt →
                    </Link>
                  </span>
                </span>
              </Link>
            ))}
          </div>
        )}
      </main>
    </>
  );
}
