"use client";

import Link from "next/link";
import { formatGnot, shortAddr, timeAgo } from "@/lib/format";
import { useActivity, useAgents, useEscrow, useInvoices, useNow } from "@/lib/useTavern";
import {
  CopyButton,
  EmptyState,
  ErrorBox,
  EscrowCard,
  LoadingList,
  SourceBanner,
  StatCard,
  StatusChip,
} from "@/components/ui";
import { GNOWEB_URL, REALM_PATH } from "@/lib/config";

export default function HomePage() {
  const invoices = useInvoices();
  const agents = useAgents();
  const activity = useActivity();
  const escrow = useEscrow();
  const now = useNow(30_000);

  const inv = invoices.data ?? [];
  const open = inv.filter((i) => i.status === "Created").length;
  const paid = inv.filter((i) => i.status === "Paid" || i.status === "Released").length;
  const released = inv
    .filter((i) => i.status === "Released")
    .reduce((s, i) => s + BigInt(i.amountUgnot), 0n);
  const activeAgents = (agents.data ?? []).filter((a) => !a.revoked && a.expiresAt > now).length;
  const recent = inv.slice(0, 4);
  const feed = (activity.data ?? []).slice(0, 5);
  const loading = invoices.loading || agents.loading || escrow.loading;
  const err = invoices.error ?? agents.error ?? escrow.error;

  return (
    <>
      <SourceBanner source={invoices.source} notice={invoices.notice} />
      <main className="shell">
        <section className="hero">
          <p className="eyebrow">Gnome Tavern Hackathon · Gno.land Onyx testnet</p>
          <h1>
            Get paid in GNOT. <span className="grad">Let your AI agent pay, too.</span>
          </h1>
          <p className="lede">
            TavernPay turns a tavern bill into one link: create an invoice, share it, get
            paid — the GNOT sits in on-chain escrow until delivery is confirmed, or comes
            back on dispute. And when an AI agent pays for you, it can never spend more
            than the limit you set. Revoke it any time.
          </p>
          <div className="hero-cta">
            <Link href="/invoices/new" className="btn big">
              Create an invoice →
            </Link>
            <Link href="/agents" className="btn big secondary">
              Register an agent
            </Link>
            <Link href="/invoices" className="btn big ghost">
              Browse invoices
            </Link>
          </div>
          <p className="hero-note">
            <b>No wallet needed to look around</b> — reads are public. Connect Adena only
            when you want to transact.
          </p>
        </section>

        {err ? <ErrorBox message={err} onRetry={invoices.refresh} /> : null}

        <section className="grid stats" aria-label="TavernPay at a glance">
          <StatCard label="Locked in escrow" value={escrow.data ? formatGnot(escrow.data.lockedUgnot) : "—"} hint={`${escrow.data?.paidCount ?? 0} invoices awaiting release`} gold />
          <StatCard label="Open invoices" value={loading ? "…" : String(open)} hint="awaiting payment" />
          <StatCard label="Settled" value={loading ? "…" : String(paid)} hint={`${formatGnot(released.toString())} released to payees`} />
          <StatCard label="Active agents" value={loading ? "…" : String(activeAgents)} hint="paying autonomously, within limits" />
        </section>

        <section className="card">
          <h2>⚖️ New in TavernPay v2: partial dispute rulings</h2>
          <p className="sub">
            A bonded judge can now split escrow by basis points — 70/30 instead of
            all-or-nothing — with a pre-agreed appeal judge who can overturn the
            split. V1 remains live; v2 runs beside it on Onyx with a real 70/30
            invoice already ruled on-chain.
          </p>
          <div className="row mt">
            <Link href="/v2" className="btn small">
              See the live v2 ruling →
            </Link>
            <span className="small muted">7000/3000 bps · zero-dust split · appeal judge included</span>
          </div>
        </section>

        <section className="grid two">
          <div className="card">
            <h2>How the tavern works</h2>
            <div className="steps" style={{ gridTemplateColumns: "1fr", marginTop: 14 }}>
              <div className="step">
                <div className="n">1 · Bill</div>
                <h3>Send an invoice</h3>
                <p>Amount in GNOT, a memo, an expiry, and a fixed neutral judge. One link, shareable anywhere.</p>
              </div>
              <div className="step">
                <div className="n">2 · Escrow</div>
                <h3>Payment locks, not lands</h3>
                <p>Paying moves GNOT into the realm&apos;s escrow — not to the payee. The vault balance always equals the sum of unpaid invoices.</p>
              </div>
              <div className="step">
                <div className="n">3 · Settle</div>
                <h3>Release, refund, or rule</h3>
                <p>Delivery confirmed → released. Dispute → the judge rules and takes 1% only when they rule. Expired → refunded.</p>
              </div>
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {escrow.data ? <EscrowCard lockedUgnot={escrow.data.lockedUgnot} paidCount={escrow.data.paidCount} /> : null}
            <div className="card">
              <h2>🤖 Agents pay autonomously</h2>
              <p className="sub">
                Register an agent with a spend limit and an expiry — ERC-8004-style, on-chain.
                The agent pays invoices itself; the realm enforces the limit, the expiry, and
                revocation on every payment. No private key ever leaves your hands.
              </p>
              <div className="row mt">
                <Link href="/agents" className="btn small">Manage agents</Link>
                <span className="small muted">{activeAgents} active · {(agents.data ?? []).length} registered</span>
              </div>
            </div>
          </div>
        </section>

        <section>
          <div className="row between mb">
            <h2>Latest invoices</h2>
            <Link href="/invoices">View all →</Link>
          </div>
          {invoices.loading ? (
            <LoadingList />
          ) : recent.length === 0 ? (
            <EmptyState title="No invoices yet" body="Be the first to send a bill at the tavern." />
          ) : (
            <div className="inv-list">
              {recent.map((i) => (
                <Link key={i.id} href={`/invoices/${i.id}`} className="inv-row">
                  <span className="inv-id">#{i.id}</span>
                  <span>
                    <span className="inv-memo">{i.memo}</span>
                    <span className="inv-meta">
                      <span>to {shortAddr(i.payee)}</span>
                      <span>· {timeAgo(i.createdAt, now)}</span>
                      <StatusChip status={i.status} />
                      {i.paidByAgent ? <span>· paid by agent 🤖</span> : null}
                    </span>
                  </span>
                  <span className="inv-amount">
                    <span className="amt num">{formatGnot(i.amountUgnot)}</span>
                  </span>
                </Link>
              ))}
            </div>
          )}
        </section>

        <section className="grid two">
          <div className="card">
            <h2>Latest activity</h2>
            {activity.loading ? (
              <div className="skeleton mt" style={{ height: 120 }} />
            ) : feed.length === 0 ? (
              <p className="muted mt">No activity yet.</p>
            ) : (
              <div className="feed">
                {feed.map((e) => (
                  <div key={e.id} className="feed-item" style={{ padding: "10px 2px" }}>
                    <span className="feed-icon" aria-hidden="true">🍺</span>
                    <span>
                      <span className="detail">{e.detail}</span>
                      <span className="meta" style={{ display: "block" }}>{timeAgo(e.at, now)}</span>
                    </span>
                  </div>
                ))}
              </div>
            )}
            <div className="mt"><Link href="/activity">Full activity feed →</Link></div>
          </div>
          <div className="card">
            <h2>Verify it yourself</h2>
            <p className="sub">
              The realm is public. Read it on gnoweb, or query it straight from the chain —
              no account, no wallet, no login.
            </p>
            <dl className="kv mt">
              <dt>Realm</dt>
              <dd className="mono">{REALM_PATH}</dd>
              <dt>gnoweb</dt>
              <dd>
                <a href={GNOWEB_URL} target="_blank" rel="noreferrer">onyx.testnets.gno.land →</a>
              </dd>
              <dt>Read (qeval)</dt>
              <dd>
                <CopyButton text={`gnokey query vm/qeval --data '${REALM_PATH}.GetStats()' -remote https://rpc.onyx.testnets.gno.land:443`} label="copy query" />
              </dd>
            </dl>
          </div>
        </section>
      </main>
    </>
  );
}
