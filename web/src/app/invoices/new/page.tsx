"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { tavernWrites } from "@/lib/adena";
import { cliCommands } from "@/lib/demo-cli";
import { parseGnotToUgnot } from "@/lib/format";
import { useWallet } from "@/components/Wallet";
import { useToast } from "@/components/Toast";
import { MOCK_ACTORS } from "@/lib/mock";
import { useChainStatus } from "@/lib/useTavern";

const EXPIRY_OPTIONS = [
  { label: "24 hours", hours: 24 },
  { label: "3 days", hours: 72 },
  { label: "7 days", hours: 168 },
  { label: "30 days", hours: 720 },
];

export default function NewInvoicePage() {
  const router = useRouter();
  const toast = useToast();
  const { state: wallet } = useWallet();
  // NOTE: do NOT branch on config.REALM_DEPLOYED here — it reads a
  // non-NEXT_PUBLIC_ env var, which Next inlines as `undefined` in client
  // bundles, so the client would always see "not deployed" while the server
  // sees the real flag → React #418 hydration mismatch (found 30 Nov live
  // verification). The server-side /api/status is the single source of truth;
  // it starts null (no warning on first render, SSR or client) and fills in
  // after mount, so the warning can only appear post-hydration, in mock mode.
  const chainStatus = useChainStatus();
  const [amount, setAmount] = useState("");
  const [memo, setMemo] = useState("");
  const [expiry, setExpiry] = useState(72);
  const [judge, setJudge] = useState<string>(MOCK_ACTORS.sage);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const amountUgnot = parseGnotToUgnot(amount);
  const judgeOk = judge.trim() === "" || /^g1[0-9a-z]{38}$/.test(judge.trim());
  const valid = amountUgnot !== null && BigInt(amountUgnot) > 0n && memo.trim().length > 0 && judgeOk;
  const connected = wallet.status === "connected";
  const myAddress = wallet.status === "connected" ? wallet.address : null;
  const cli = amountUgnot
    ? cliCommands.createInvoice(amountUgnot, memo.trim(), judge.trim() || MOCK_ACTORS.sage, expiry)
    : null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid) return;
    if (!connected) {
      setError("Connect Adena (Onyx testnet) to create this invoice on-chain — or use the gnokey command below.");
      return;
    }
    setBusy(true);
    setError(null);
    const res = await tavernWrites.createInvoice(
      amountUgnot as string,
      memo.trim(),
      judge.trim() || MOCK_ACTORS.sage,
      expiry,
    );
    setBusy(false);
    if (res.ok) {
      toast(`Invoice created on-chain${res.hash ? ` — tx ${res.hash.slice(0, 12)}…` : ""}.`, "good");
      router.push("/invoices");
    } else {
      setError(res.error ?? "The transaction failed.");
    }
  }

  return (
    <main className="shell">
      <p className="eyebrow">One link, one bill</p>
      <h1 style={{ fontSize: 34 }}>Create an invoice</h1>
      <p className="muted mt" style={{ maxWidth: 620 }}>
        Set the amount, say what it&apos;s for, pick an expiry and a neutral judge. Anyone
        with the link can pay it — the GNOT locks in escrow until the payer confirms
        delivery. You are the payee: the invoice is created from your connected wallet.
      </p>

      {chainStatus && !chainStatus.realmDeployed ? (
        <div className="callout warn mt">
          <strong>Realm not deployed yet.</strong> This form is wired to the Adena write
          path, but the realm it calls does not exist on Onyx yet — a submit now would
          fail at the chain. It goes live the moment the realm deploys; the demo video
          will show the real flow.
        </div>
      ) : null}

      <form onSubmit={submit} className="card mt" style={{ maxWidth: 640 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div className="field">
            <label>Payee (who gets paid on release)</label>
            <p className="hint" style={{ marginTop: 4 }}>
              {connected && myAddress ? (
                <>Your connected Adena address — <span className="mono">{myAddress}</span>. The realm records the caller as the payee; there is no separate payee field.</>
              ) : (
                "Your connected Adena address. The realm records the caller as the payee; there is no separate payee field — connect a wallet to create on-chain."
              )}
            </p>
          </div>

          <div className="field">
            <label htmlFor="amount">Amount (GNOT)</label>
            <input
              id="amount"
              className="input"
              inputMode="decimal"
              placeholder="e.g. 2.5"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
            <span className="hint">
              {amountUgnot ? `= ${amountUgnot} ugnot on-chain.` : "Up to 6 decimals. The payer must send exactly this amount."}
              {amount && amountUgnot === null ? <span style={{ color: "var(--bad)" }}> — not a valid amount.</span> : null}
            </span>
          </div>

          <div className="field">
            <label htmlFor="memo">Memo — what is this for?</label>
            <input
              id="memo"
              className="input"
              placeholder="e.g. Barrel of ember ale — Winterfest order"
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              maxLength={140}
            />
            <span className="hint">Shown on the invoice, the receipt, and the activity feed.</span>
          </div>

          <div className="field">
            <label htmlFor="expiry">Expires after</label>
            <select id="expiry" className="input" value={expiry} onChange={(e) => setExpiry(Number(e.target.value))}>
              {EXPIRY_OPTIONS.map((o) => (
                <option key={o.hours} value={o.hours}>{o.label}</option>
              ))}
            </select>
            <span className="hint">Unpaid after expiry, the invoice lapses — nothing is ever locked for an unpaid invoice.</span>
          </div>

          <div className="field">
            <label htmlFor="judge">Neutral judge (g1… address)</label>
            <input
              id="judge"
              className="input mono"
              placeholder="g1…"
              value={judge}
              onChange={(e) => setJudge(e.target.value)}
              autoComplete="off"
              spellCheck={false}
            />
            <span className="hint">
              Fixed at creation — the judge rules on disputes and earns 1% only when they
              rule. Leave the default unless you have agreed a judge with the payer.
              {judge && !judgeOk ? <span style={{ color: "var(--bad)" }}> — not a valid g1… address.</span> : null}
            </span>
          </div>

          {error ? <div className="callout bad">{error}</div> : null}

          <button type="submit" className="btn big btn-block" disabled={!valid || busy}>
            {busy ? (
              <>
                <span className="spinner" /> Waiting for Adena…
              </>
            ) : connected ? (
              "Create invoice on-chain"
            ) : (
              "Connect Adena to create on-chain"
            )}
          </button>
          <p className="small muted center">
            Gas ~5,000 ugnot + storage deposit, paid from your Adena wallet. Nothing is
            charged to create an invoice beyond gas.
          </p>
        </div>
      </form>

      {cli ? (
        <div className="card mt" style={{ maxWidth: 640 }}>
          <h3>Prefer the terminal?</h3>
          <p className="sub">The exact same call via gnokey (demo / video path):</p>
          <div className="cli-box mt">{cli}</div>
        </div>
      ) : null}
    </main>
  );
}
