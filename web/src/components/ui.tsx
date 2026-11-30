// Shared UI bits: status chips, copy buttons, countdowns, banners, skeletons.

"use client";

import { useEffect, useState } from "react";
import { countdownLabel, formatGnot, shortAddr } from "@/lib/format";
import type { InvoiceStatus } from "@/lib/types";

export function StatusChip({ status }: { status: InvoiceStatus }) {
  return <span className={`status ${status}`}>{status}</span>;
}

export function CopyButton({ text, label }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard unavailable (non-secure context) — user can select manually.
    }
  }
  return (
    <button type="button" className={`copy-btn${copied ? " copied" : ""}`} onClick={copy} title={text}>
      {copied ? "✓ Copied" : `⧉ ${label ?? shortAddr(text)}`}
    </button>
  );
}

export function Countdown({ expiresAt }: { expiresAt: number }) {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const t = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000);
    return () => clearInterval(t);
  }, []);
  const c = countdownLabel(expiresAt, now);
  const cls = c.expired ? "countdown done" : c.urgent ? "countdown urgent" : "countdown";
  return <span className={cls}>⏳ {c.label}</span>;
}

export function SourceBanner({ source, notice }: { source: "live" | "mock" | null; notice: string | null }) {
  if (source === "live") {
    return (
      <div className="banner live">
        <div className="shell">
          <span>
            <strong>● Live on Onyx testnet</strong> — every number below is read from the
            TavernPay realm on-chain.
          </span>
        </div>
      </div>
    );
  }
  if (source === "mock") {
    return (
      <div className="banner">
        <div className="shell">
          <span>
            <strong>Demo data.</strong> {notice ?? "The realm is not deployed yet — showing realistic placeholders that flip to live data automatically once it deploys."}
          </span>
        </div>
      </div>
    );
  }
  return null;
}

export function StatCard({ label, value, hint, gold }: { label: string; value: string; hint: string; gold?: boolean }) {
  return (
    <div className="stat">
      <div className="label">{label}</div>
      <div className={`value num${gold ? " gold" : ""}`}>{value}</div>
      <div className="hint">{hint}</div>
    </div>
  );
}

export function EscrowCard({ lockedUgnot, paidCount }: { lockedUgnot: string; paidCount: number }) {
  return (
    <div className="card">
      <h2>🍯 Escrow vault</h2>
      <p className="sub">Funds paid on invoices sit here — never with the payee — until delivery is confirmed or a dispute is resolved.</p>
      <p className="mt" style={{ fontFamily: "var(--font-display)", fontSize: 34, fontWeight: 700, color: "var(--gold-bright)" }}>
        {formatGnot(lockedUgnot)}
      </p>
      <p className="small muted">
        locked across {paidCount} paid invoice{paidCount === 1 ? "" : "s"} · invariant: vault balance == sum of unpaid invoices
      </p>
    </div>
  );
}

export function LoadingList({ rows = 3 }: { rows?: number }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="skeleton" style={{ height: 84 }} />
      ))}
    </div>
  );
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="callout bad">
      <strong>Something went wrong.</strong> {message}{" "}
      {onRetry ? (
        <button type="button" className="btn small secondary" onClick={onRetry}>
          Retry
        </button>
      ) : null}
    </div>
  );
}

export function EmptyState({ title, body }: { title: string; body: string }) {
  return (
    <div className="card center" style={{ padding: 36 }}>
      <h3>{title}</h3>
      <p className="muted mt">{body}</p>
    </div>
  );
}
