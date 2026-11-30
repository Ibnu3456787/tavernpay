"use client";

import { useMemo, useState } from "react";
import { tavernWrites } from "@/lib/adena";
import { cliCommands } from "@/lib/demo-cli";
import { formatGnot, parseGnotToUgnot, shortAddr, timeAgo } from "@/lib/format";
import { useActivity, useAgents, useNow } from "@/lib/useTavern";
import { useWallet } from "@/components/Wallet";
import { useToast } from "@/components/Toast";
import {
  CopyButton,
  EmptyState,
  ErrorBox,
  LoadingList,
  SourceBanner,
} from "@/components/ui";

function agentState(a: { expiresAt: number; revoked: boolean; spentUgnot: string; spendLimitUgnot: string }, now: number) {
  if (a.revoked) return { label: "Revoked", cls: "Cancelled" as const };
  if (a.expiresAt !== 0 && a.expiresAt <= now) return { label: "Expired", cls: "Expired" as const };
  if (BigInt(a.spentUgnot) >= BigInt(a.spendLimitUgnot)) return { label: "Limit reached", cls: "Disputed" as const };
  return { label: "Active", cls: "Released" as const };
}

export default function AgentsPage() {
  const { data, source, notice, loading, error, refresh } = useAgents();
  const activity = useActivity();
  const { state: wallet } = useWallet();
  const toast = useToast();
  const now = useNow(30_000);

  const [addr, setAddr] = useState("");
  const [name, setName] = useState("");
  const [limit, setLimit] = useState("");
  const [expiryDays, setExpiryDays] = useState(30);
  const [busy, setBusy] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const connected = wallet.status === "connected";
  const addrOk = /^g1[0-9a-z]{38}$/.test(addr.trim());
  const limitUgnot = parseGnotToUgnot(limit);
  const valid = addrOk && name.trim().length > 0 && limitUgnot !== null && BigInt(limitUgnot) > 0n;
  const cli = valid
    ? cliCommands.registerAgent(addr.trim(), name.trim(), limitUgnot as string, expiryDays * 24)
    : null;

  async function register(e: React.FormEvent) {
    e.preventDefault();
    if (!valid) return;
    if (!connected) {
      setFormError("Connect Adena (Onyx testnet) to register this agent on-chain.");
      return;
    }
    setBusy("register");
    setFormError(null);
    const res = await tavernWrites.registerAgent(addr.trim(), name.trim(), limitUgnot as string, expiryDays * 24);
    setBusy(null);
    if (res.ok) {
      toast(`Agent ${name.trim()} registered — limit ${formatGnot(limitUgnot as string)}.`, "good");
      setAddr(""); setName(""); setLimit("");
      setTimeout(refresh, 4000);
    } else {
      setFormError(res.error ?? "Registration failed.");
    }
  }

  async function revoke(agentAddr: string, agentName: string) {
    if (!connected) {
      toast("Connect Adena first.", "bad");
      return;
    }
    setBusy(`revoke:${agentAddr}`);
    const res = await tavernWrites.revokeAgent(agentAddr);
    setBusy(null);
    if (res.ok) {
      toast(`Agent ${agentName} revoked — it can no longer pay.`, "good");
      setTimeout(refresh, 4000);
    } else {
      toast(res.error ?? "Revoke failed.", "bad");
    }
  }

  const historyByAgent = useMemo(() => {
    const map = new Map<string, typeof activity.data>();
    for (const e of activity.data ?? []) {
      if (!e.agentAddress) continue;
      const list = map.get(e.agentAddress) ?? [];
      list.push(e);
      map.set(e.agentAddress, list);
    }
    return map;
  }, [activity.data]);

  return (
    <>
      <SourceBanner source={source} notice={notice} />
      <main className="shell">
        <p className="eyebrow">ERC-8004-style · on-chain registry</p>
        <h1 style={{ fontSize: 34 }}>AI agents</h1>
        <p className="muted mt" style={{ maxWidth: 640 }}>
          Give an agent its own key with a hard spend limit and an expiry. The realm
          enforces both on every payment — the agent can never overspend, and you can
          revoke it in one click. Your funds stay yours.
        </p>

        <div className="grid two">
          <form onSubmit={register} className="card">
            <h2>Register an agent</h2>
            <div style={{ display: "flex", flexDirection: "column", gap: 14, marginTop: 12 }}>
              <div className="field">
                <label htmlFor="agent-addr">Agent address (g1…)</label>
                <input id="agent-addr" className="input mono" placeholder="g1…" value={addr} onChange={(e) => setAddr(e.target.value)} autoComplete="off" spellCheck={false} />
                <span className="hint">The agent&apos;s own address — never your main wallet. {addr && !addrOk ? <span style={{ color: "var(--bad)" }}>Not a valid g1… address.</span> : null}</span>
              </div>
              <div className="field">
                <label htmlFor="agent-name">Agent name</label>
                <input id="agent-name" className="input" placeholder="e.g. Pip" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
              </div>
              <div className="field">
                <label htmlFor="agent-limit">Spend limit (GNOT)</label>
                <input id="agent-limit" className="input" inputMode="decimal" placeholder="e.g. 20" value={limit} onChange={(e) => setLimit(e.target.value)} />
                <span className="hint">{limitUgnot ? `= ${limitUgnot} ugnot total, enforced on-chain.` : "Total the agent may ever spend, across all invoices."}</span>
              </div>
              <div className="field">
                <label htmlFor="agent-expiry">Expires after</label>
                <select id="agent-expiry" className="input" value={expiryDays} onChange={(e) => setExpiryDays(Number(e.target.value))}>
                  <option value={7}>7 days</option>
                  <option value={30}>30 days</option>
                  <option value={90}>90 days</option>
                </select>
              </div>
              {formError ? <div className="callout bad">{formError}</div> : null}
              <button type="submit" className="btn big btn-block" disabled={!valid || busy !== null}>
                {busy === "register" ? (<><span className="spinner" /> Waiting for Adena…</>) : connected ? "Register agent on-chain" : "Connect Adena to register"}
              </button>
              {cli ? (
                <div>
                  <p className="small muted">Or via terminal:</p>
                  <div className="cli-box mt">{cli}</div>
                </div>
              ) : null}
            </div>
          </form>

          <div className="card">
            <h2>How agent payments work</h2>
            <div className="steps" style={{ gridTemplateColumns: "1fr", marginTop: 12 }}>
              <div className="step">
                <div className="n">1 · Key</div>
                <h3>The agent holds its own key</h3>
                <p>Not yours. It can only call <span className="mono">PayAsAgent</span> — it cannot move funds anywhere else.</p>
              </div>
              <div className="step">
                <div className="n">2 · Limit</div>
                <h3>Every payment checks the limit</h3>
                <p>Spent + amount must stay under the limit, or the realm rejects the payment. No exceptions, no overrides.</p>
              </div>
              <div className="step">
                <div className="n">3 · Revoke</div>
                <h3>One click ends it</h3>
                <p>Revoke takes effect immediately for all future payments. Past payments stay on-chain as receipts.</p>
              </div>
            </div>
          </div>
        </div>

        <h2 className="mt">Registered agents</h2>
        {error ? <ErrorBox message={error} onRetry={refresh} /> : null}
        {loading ? (
          <LoadingList rows={3} />
        ) : (data ?? []).length === 0 ? (
          <EmptyState title="No agents registered yet" body="Register the first one above — give it a small limit and watch it pay." />
        ) : (
          <div className="grid two">
            {(data ?? []).map((a) => {
              const st = agentState(a, now);
              const usedPct = Number((BigInt(a.spentUgnot) * 100n) / BigInt(a.spendLimitUgnot));
              const history = historyByAgent.get(a.address) ?? [];
              const isOwner = connected && wallet.address === a.owner;
              return (
                <div key={a.address} className="card">
                  <div className="agent-head">
                    <span className="avatar" aria-hidden="true">🤖</span>
                    <div style={{ flex: 1 }}>
                      <div className="row between">
                        <h3>{a.name}</h3>
                        <span className={`status ${st.cls}`}>{st.label}</span>
                      </div>
                      <p className="small muted"><CopyButton text={a.address} label={shortAddr(a.address, 10, 8)} /></p>
                      <p className="small muted">Owner {shortAddr(a.owner)} · registered {timeAgo(a.registeredAt, now)}</p>
                    </div>
                  </div>
                  <div className="mt">
                    <div className="row between small">
                      <span>Spent <strong className="num">{formatGnot(a.spentUgnot)}</strong></span>
                      <span>of <strong className="num">{formatGnot(a.spendLimitUgnot)}</strong> ({usedPct}%)</span>
                    </div>
                    <div className="limit-bar"><span className={usedPct >= 100 ? "full" : ""} style={{ width: `${Math.min(100, usedPct)}%` }} /></div>
                    <p className="small muted mt">
                      {a.expiresAt === 0
                        ? "Never expires"
                        : a.expiresAt > now
                          ? `Expires in ${Math.max(0, Math.floor((a.expiresAt - now) / 86400))}d`
                          : `Expired ${timeAgo(a.expiresAt, now)}`}
                    </p>
                  </div>
                  {history.length > 0 ? (
                    <div className="mt">
                      <h3 className="small" style={{ color: "var(--text-muted)" }}>Per-agent history</h3>
                      {history.slice(0, 4).map((e) => (
                        <p key={e.id} className="small" style={{ marginTop: 6 }}>
                          · {e.detail} <span className="muted">({timeAgo(e.at, now)})</span>
                        </p>
                      ))}
                    </div>
                  ) : (
                    <p className="small muted mt">No payments yet.</p>
                  )}
                  {!a.revoked && isOwner ? (
                    <button
                      type="button"
                      className="btn danger small mt"
                      disabled={busy !== null}
                      onClick={() => revoke(a.address, a.name)}
                    >
                      {busy === `revoke:${a.address}` ? (<><span className="spinner" /> Revoking…</>) : "Revoke agent"}
                    </button>
                  ) : null}
                  {!isOwner && !a.revoked ? (
                    <p className="small muted mt">Only the owner ({shortAddr(a.owner)}) can revoke this agent.</p>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </main>
    </>
  );
}
