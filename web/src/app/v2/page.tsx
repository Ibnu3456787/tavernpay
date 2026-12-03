"use client";

import Link from "next/link";
import {
  EXPLORER_TX_URL,
  GNOWEB_URL,
  GNOWEB_V2_URL,
  REALM_V2_PATH,
} from "@/lib/config";
import { formatGnot, shortAddr } from "@/lib/format";
import { useNow, useV2Showcase } from "@/lib/useTavern";
import {
  CopyButton,
  ErrorBox,
  LoadingList,
  SourceBanner,
  StatCard,
} from "@/components/ui";

const EVIDENCE_TXS = [
  {
    label: "Deploy TavernPay v2",
    hash: "A3X0IybhAuivAP6RpiL/vt1wCUhUH9We49YjnUItXP4=",
    height: "1548321",
    note: "gpao auto-enabled; GetStats answered with fresh zero state",
  },
  {
    label: "Create invoice #1",
    hash: "KI+DiWzX5tOtCkL6KmxNR2ty3NSvqh4/EzLn76OY4sA=",
    height: "1548342",
    note: "1,000,003 ugnot; judge + appeal judge fixed at creation",
  },
  {
    label: "Pay into escrow",
    hash: "s9y2cEPRPZvsFXlCosTrfBoUSdDgyKuyNpZn5ozFsvY=",
    height: "1548343",
    note: "escrowTotal 0 → 1,000,003 ugnot",
  },
  {
    label: "Open dispute",
    hash: "rOQiY4EICXTlaxbHFs0cyb1OEmM4JY6gYyd71XzWNVQ=",
    height: "1548344",
    note: "partial delivery: 70 percent accepted",
  },
  {
    label: "Judge rules 7000 / 3000",
    hash: "lmtYMcFvr43+hUK83z2T0esI6YYk9+8Jm4tRJXBJrwE=",
    height: "1548345",
    note: "100,000 ugnot judge bond locked; AppealUntil 1796300125",
  },
  {
    label: "ExecuteRuling 70/30 — settled",
    hash: "qJH4QBmbZggfuwY575QqnA6VCVvwBObUKxGXO4V0uHM=",
    height: "1595744",
    note: "buyer 693,002 · seller 297,001 · judge fee 10,000 (bond+fee 110,000); escrow → 0; status settled",
  },
];

function formatWib(unixSec: number): string {
  if (!unixSec) return "—";
  return (
    new Date(unixSec * 1000).toLocaleString("en-GB", {
      timeZone: "Asia/Jakarta",
      weekday: "short",
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }) + " WIB"
  );
}

function splitMath(amountUgnot: string, buyerBps: number, sellerBps: number) {
  const amount = BigInt(amountUgnot || "0");
  const fee = amount / 100n;
  const net = amount - fee;
  const buyer = (net * BigInt(buyerBps)) / 10000n;
  const seller = net - buyer;
  return { amount, fee, net, buyer, seller, sellerBps };
}

export default function V2Page() {
  const showcase = useV2Showcase();
  const now = useNow(1000);
  const data = showcase.data;
  const inv = data?.invoice ?? null;
  const stats = data?.stats;
  const finalBuyerBps = inv?.appealRuled ? inv.appealBuyerBps : inv?.buyerBps ?? 7000;
  const finalSellerBps = inv?.appealRuled ? inv.appealSellerBps : inv?.sellerBps ?? 3000;
  const math = splitMath(inv?.amountUgnot ?? "1000003", finalBuyerBps, finalSellerBps);
  const executed = inv?.status === "settled" || inv?.status === "released" || inv?.status === "refunded";
  const executeAt = inv?.appealRuled ? inv.appealExecuteAt : inv?.appealUntil ?? 1796300125;
  const secondsLeft = executeAt - now;

  return (
    <>
      <SourceBanner source={showcase.source} notice={showcase.notice} />
      <main className="shell">
        <section className="hero">
          <p className="eyebrow">TavernPay v2 · Gno Onyx testnet</p>
          <h1>
            Disputes no longer have to be <span className="grad">all or nothing.</span>
          </h1>
          <p className="lede">
            TavernPay v2 adds basis-point partial rulings to the same escrow,
            agent-registry, judge-bond, fee, timeout, and solvency model as v1.
            A bonded judge can now settle a dispute 70/30, 33.33/66.67, or any
            complete split — while 10000/0 and 0/10000 reproduce v1 exactly.
          </p>
          <div className="hero-cta">
            <a href={GNOWEB_V2_URL} target="_blank" rel="noreferrer" className="btn big">
              Open v2 on gnoweb →
            </a>
            <a
              href="https://github.com/Ibnu3456787/tavernpay/blob/main/docs/EVIDENCE-V2.md"
              target="_blank"
              rel="noreferrer"
              className="btn big secondary"
            >
              Read v2 evidence
            </a>
            <Link href="/" className="btn big ghost">
              Back to v1 demo
            </Link>
          </div>
          <p className="hero-note">
            <b>V1 stays live and untouched.</b> V2 is a separate realm at{" "}
            <span className="mono">{REALM_V2_PATH}</span>.
          </p>
        </section>

        {showcase.error ? (
          <ErrorBox message={showcase.error} onRetry={showcase.refresh} />
        ) : null}

        <section className="grid stats" aria-label="TavernPay v2 live state">
          <StatCard
            label="V2 escrow"
            value={stats ? formatGnot(stats.escrowTotalUgnot) : "—"}
            hint={executed ? "split executed; escrow drained" : "invoice #1 locked until execution"}
            gold
          />
          <StatCard
            label="Judge bonds"
            value={stats ? formatGnot(stats.bondTotalUgnot) : "—"}
            hint="first judge bond locked on-chain"
          />
          <StatCard
            label="Ruling"
            value={inv ? `${finalBuyerBps}/${finalSellerBps}` : "7000/3000"}
            hint="buyer bps / seller bps"
          />
          <StatCard
            label="Settled splits"
            value={stats ? String(stats.settledCount) : "—"}
            hint={executed ? "live status is settled" : "flips to 1 after ExecuteRuling"}
          />
        </section>

        <section className="grid two">
          <div className="card">
            <h2>Live 70/30 flow</h2>
            <p className="sub">
              Invoice #1 is a real Onyx testnet flow, read live from the v2 realm.
              The amount is deliberately odd — 1,000,003 ugnot — so the rounding
              rule is visible instead of hidden by round numbers.
            </p>
            {showcase.loading ? (
              <LoadingList rows={2} />
            ) : (
              <dl className="kv mt">
                <dt>Status</dt>
                <dd>
                  <strong>{inv?.status ?? "disputed"}</strong>
                  {inv?.ruling ? ` · ruling ${inv.ruling}` : ""}
                </dd>
                <dt>Invoice</dt>
                <dd>
                  #{inv?.id ?? 1} · {formatGnot(inv?.amountUgnot ?? "1000003")} · {inv?.memo}
                </dd>
                <dt>Buyer / payer</dt>
                <dd className="mono">{inv?.payer ? shortAddr(inv.payer, 10, 6) : "—"}</dd>
                <dt>Seller / payee</dt>
                <dd className="mono">{inv ? shortAddr(inv.creator, 10, 6) : "—"}</dd>
                <dt>Judge</dt>
                <dd className="mono">{inv ? shortAddr(inv.judge, 10, 6) : "—"}</dd>
                <dt>Appeal judge</dt>
                <dd className="mono">{inv ? shortAddr(inv.appealJudge, 10, 6) : "—"}</dd>
                <dt>Execute at</dt>
                <dd>
                  {formatWib(executeAt)}
                  {executed
                    ? " · executed"
                    : secondsLeft > 0
                      ? ` · ${Math.floor(secondsLeft / 3600)}h ${Math.floor((secondsLeft % 3600) / 60)}m left`
                      : " · executable now"}
                </dd>
              </dl>
            )}
            <div className={`callout ${executed ? "good" : "warn"} mt`}>
              {executed ? (
                <>
                  <strong>Executed on-chain.</strong> Buyer received{" "}
                  {formatGnot(inv?.settledBuyerUgnot ?? math.buyer.toString())}; seller
                  received {formatGnot(inv?.settledSellerUgnot ?? math.seller.toString())};
                  judge fee {formatGnot(inv?.settledJudgeFeeUgnot ?? math.fee.toString())}.
                </>
              ) : (
                <>
                  <strong>Execution is time-locked, exactly like v1.</strong> An early
                  ExecuteRuling attempt already reverted with “appeal window still open.”
                  The scheduled execution runs after {formatWib(executeAt)}; this page
                  reads the realm live, so the status and settled amounts flip here
                  when the split lands.
                </>
              )}
            </div>
          </div>

          <div className="card">
            <h2>Split math, zero dust</h2>
            <p className="sub">
              The preserved v1 judge fee is taken first. The net settlement is then
              split by bps: buyer share is floored, and every remainder ugnot goes
              to the seller. Buyer + seller + fee always equals the invoice amount.
            </p>
            <dl className="kv mt">
              <dt>Invoice amount</dt>
              <dd className="num">{math.amount.toString()} ugnot</dd>
              <dt>Judge fee (1%)</dt>
              <dd className="num">−{math.fee.toString()} ugnot</dd>
              <dt>Net settlement</dt>
              <dd className="num">{math.net.toString()} ugnot</dd>
              <dt>Buyer {finalBuyerBps} bps</dt>
              <dd className="num">
                {math.buyer.toString()} ugnot · {formatGnot(math.buyer.toString())}
              </dd>
              <dt>Seller {finalSellerBps} bps</dt>
              <dd className="num">
                {math.seller.toString()} ugnot · {formatGnot(math.seller.toString())}
              </dd>
              <dt>Check</dt>
              <dd className="num">
                {math.buyer.toString()} + {math.seller.toString()} + {math.fee.toString()} ={" "}
                {math.amount.toString()}
              </dd>
            </dl>
            <p className="small muted mt">
              Invalid splits are rejected, never normalized: each bps value must be
              0..10000 and the pair must sum to exactly 10000.
            </p>
          </div>
        </section>

        <section className="grid two">
          <div className="card">
            <h2>Appeal judge, not a rubber stamp</h2>
            <p className="sub">
              Every v2 invoice names a neutral appeal judge at creation. Either party
              can appeal inside the first ruling’s 48h window. The appeal judge then
              has 48h to uphold or overturn the split and must lock the same-formula
              bond to rule.
            </p>
            <div className="steps" style={{ gridTemplateColumns: "1fr", marginTop: 14 }}>
              <div className="step">
                <div className="n">Overturn</div>
                <h3>First bond is slashed</h3>
                <p>
                  If the appeal split differs, execution pays the appeal split and
                  slashes the first judge’s bond 50/50 to payer and payee. The appeal
                  judge receives their bond back plus the 1% fee.
                </p>
              </div>
              <div className="step">
                <div className="n">Uphold</div>
                <h3>First bond returns</h3>
                <p>
                  If the appeal judge confirms the same split, the first judge’s bond
                  returns unslashed and the appeal judge earns the fee for the final
                  ruling.
                </p>
              </div>
              <div className="step">
                <div className="n">Silence</div>
                <h3>Appeal lapses</h3>
                <p>
                  If the appeal judge never rules in the review window, the first
                  ruling becomes executable. Funds can never lock forever.
                </p>
              </div>
            </div>
          </div>

          <div className="card">
            <h2>V1 vs V2</h2>
            <dl className="kv mt">
              <dt>Ruling</dt>
              <dd>v1: release or refund · v2: any bps split, endpoints included</dd>
              <dt>Judge bond</dt>
              <dd>same: max(amount/10, 0.1 GNOT), locked at ruling</dd>
              <dt>Judge fee</dt>
              <dd>same: 1% of invoice amount, taken before the split</dd>
              <dt>Appeal</dt>
              <dd>
                v1: instant slash + full refund · v2: pre-agreed appeal judge reviews;
                slash only on overturn
              </dd>
              <dt>Terminal status</dt>
              <dd>released / refunded at endpoints · settled for partial splits</dd>
              <dt>Solvency</dt>
              <dd>same invariant: realm balance == escrow + allowances + bonds</dd>
              <dt>Tests</dt>
              <dd>26/26 gno tests pass, including odd-amount dust and appeal paths</dd>
            </dl>
            <div className="row mt">
              <a href={GNOWEB_URL} target="_blank" rel="noreferrer" className="btn small secondary">
                V1 realm
              </a>
              <a href={GNOWEB_V2_URL} target="_blank" rel="noreferrer" className="btn small">
                V2 realm
              </a>
            </div>
          </div>
        </section>

        <section className="card">
          <h2>Recorded Onyx evidence</h2>
          <p className="sub">
            Hashes below are copied from the live terminal log, including the
            ExecuteRuling settlement after the appeal window passed. The live realm
            state above remains the source of truth.
          </p>
          <div className="feed mt">
            {EVIDENCE_TXS.map((tx) => (
              <div key={tx.hash} className="feed-item">
                <span className="feed-icon" aria-hidden="true">🧾</span>
                <span>
                  <span className="detail">
                    <strong>{tx.label}</strong> · height {tx.height}
                  </span>
                  <span className="meta" style={{ display: "block" }}>{tx.note}</span>
                  <span className="mono small" style={{ display: "block" }}>
                    <a href={EXPLORER_TX_URL(tx.hash)} target="_blank" rel="noreferrer">
                      {tx.hash}
                    </a>
                  </span>
                </span>
                <CopyButton text={tx.hash} label="copy hash" />
              </div>
            ))}
            <div className="feed-item">
              <span className="feed-icon" aria-hidden="true">⏳</span>
              <span>
                <span className="detail">
                  <strong>ExecuteRuling 70/30</strong> · {executed ? "executed" : "scheduled"}
                </span>
                <span className="meta" style={{ display: "block" }}>
                  {executed
                    ? "Executed 3 Dec 2026, height 1595744 (tx qJH4QBmbZggfuwY575QqnA6VCVvwBObUKxGXO4V0uHM=): buyer 693,002 ugnot, seller 297,001 ugnot, judge bond + fee 110,000 ugnot, escrow → 0, status settled."
                    : `Earliest ${formatWib(executeAt)}. Expected: buyer 693,002 ugnot, seller 297,001 ugnot, judge bond + fee 110,000 ugnot, escrow → 0, status settled.`}
                </span>
              </span>
            </div>
          </div>
          <div className="cli-box mt">
            {`gnokey query vm/qeval --data '${REALM_V2_PATH}.GetInvoice(1)' -remote https://rpc.onyx.testnets.gno.land:443`}
          </div>
        </section>
      </main>
    </>
  );
}
