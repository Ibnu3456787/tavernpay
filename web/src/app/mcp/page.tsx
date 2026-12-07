import type { Metadata } from "next";
import { EXPLORER_TX_URL, GNOWEB_V2_URL } from "@/lib/config";
import { CopyButton } from "@/components/ui";

export const metadata: Metadata = {
  title: "MCP server",
  description:
    "tavernpay-mcp exposes TavernPay v2 escrow as MCP tools: agents create invoices, pay from funded allowances, dispute, and read solvency — every write simulated before broadcast.",
};

const READ_TOOLS: [string, string][] = [
  ["tavernpay_stats", "Invoice counts by status + escrow / allowance / bond pools"],
  ["tavernpay_solvency", "Invariant check: balance == escrow + allowances + bonds"],
  ["tavernpay_get_invoice · tavernpay_list_invoices", "Invoice state incl. ruling bps + settlement"],
  ["tavernpay_get_agent · tavernpay_list_agents", "Agent registry + allowance state"],
  ["tavernpay_list_receipts", "Payment receipts (on-chain proof of payment)"],
  ["tavernpay_split_preview", "Exact ruling math: 1% fee, floored buyer share, zero dust"],
  ["tavernpay_key_address", "Resolve a configured gnokey key name to its address"],
];

const WRITE_TOOLS: [string, string][] = [
  ["tavernpay_create_invoice", "CreateInvoice — judge + appeal judge fixed at creation"],
  ["tavernpay_pay_invoice", "Pay — exact amount locked in escrow"],
  ["tavernpay_pay_as_agent", "PayAsAgent — paid from a funded allowance"],
  ["tavernpay_confirm_delivery", "ConfirmDelivery — full release, no judge fee"],
  ["tavernpay_cancel_invoice", "CancelInvoice (unpaid, creator only)"],
  ["tavernpay_open_dispute", "OpenDispute — blocks release/refund until resolution"],
  ["tavernpay_rule_dispute", "RuleDispute(buyerBps, sellerBps) + judge bond"],
  ["tavernpay_appeal · tavernpay_rule_appeal", "Bonded appeal review by the pre-agreed judge"],
  ["tavernpay_execute_ruling", "ExecuteRuling — refuses before the window closes"],
  ["tavernpay_register_agent · tavernpay_fund_agent", "Agent registry + allowance funding"],
  ["tavernpay_withdraw_agent · tavernpay_revoke_agent", "Allowance management"],
];

const EVIDENCE_TXS = [
  {
    label: "Cycle A — agent registered (5 GNOT spend limit)",
    hash: "FdoQ1u0kQw287UrL9YqnXqv15irIHVfr2G2kY3kywn4=",
    height: "1678181",
    note: "tavernpay_register_agent · owner registers the ModtDoctor MCP agent",
  },
  {
    label: "Cycle A — allowance funded 2,000,000 ugnot",
    hash: "WEMrzf6aFD6ep3G7d90ZKw4ksaKGLszoRu/H6i48uNY=",
    height: "1678188",
    note: "tavernpay_fund_agent · first attempt failed simulation (insufficient funds) and broadcast nothing",
  },
  {
    label: "Cycle A — invoice #2 created (1,500,000 ugnot)",
    hash: "Apmii0ltrZwqXi+TsiB3CbfBM8a0bTgQkSnlRM87xVY=",
    height: "1678190",
    note: "tavernpay_create_invoice · judge + appeal judge fixed at creation",
  },
  {
    label: "Cycle A — agent pays from allowance",
    hash: "+92s+OvRlZU/gBPPAsj0/2u6i/1FYVtMu99myFAX3lE=",
    height: "1678198",
    note: "tavernpay_pay_as_agent · escrow 0 → 1,500,000 ugnot; receipt minted",
  },
  {
    label: "Cycle A — delivery confirmed, escrow released",
    hash: "D1J6q2FusAsXCWW+xIFWoLjCGu/2+AU+MKX4IiqcwFg=",
    height: "1678200",
    note: "tavernpay_confirm_delivery · invoice #2 released; creator +1,500,000 ugnot; solvency exact",
  },
  {
    label: "Cycle B — invoice #3 created (1,000,003 ugnot)",
    hash: "sIsiUFk7JUISg8DxFlYXn4gsIWre+nW5GLbXa/FBGCk=",
    height: "1678207",
    note: "tavernpay_create_invoice · partial-delivery dispute job",
  },
  {
    label: "Cycle B — payer pays into escrow",
    hash: "daH/umPH+o+iDBKHGmHves3WvyImy8xFUO1CEVa1ykA=",
    height: "1678209",
    note: "tavernpay_pay_invoice · escrow 1,000,003 ugnot",
  },
  {
    label: "Cycle B — dispute opened",
    hash: "Mfc9DEIWnxcxmDGhYUUX6CFYfOYU6RgMQx4wbKXF2ts=",
    height: "1678211",
    note: "tavernpay_open_dispute · ~40% of scope delivered",
  },
  {
    label: "Cycle B — judge rules 6000 / 4000",
    hash: "GGTE1xu01oj0ZTwXDIAzbfP1N2jIQnsnbwnnh0B1rXo=",
    height: "1678213",
    note: "tavernpay_rule_dispute · bond 100,000 locked; settlement 594,001 / 396,002 / fee 10,000 executes 9 Dec 08:06 WIB",
  },
];

const INSTALL_SNIPPET = `cd tavernpay/mcp && npm install

# Claude Code / Cursor (mcpServers config):
{
  "mcpServers": {
    "tavernpay": {
      "command": "node",
      "args": ["/absolute/path/to/tavernpay/mcp/src/index.js"],
      "env": {
        "TAVERNPAY_KEYS": "owner,agent,creator,judge",
        "TAVERNPAY_KEY_PASSWORD": "your-gnokey-password"
      }
    }
  }
}

# Runnable examples (live Onyx testnet):
TAVERNPAY_KEY_PASSWORD=… node example/agent-job.mjs --dry-run
TAVERNPAY_KEY_PASSWORD=… node example/agent-job.mjs
TAVERNPAY_KEY_PASSWORD=… node example/dispute-job.mjs`;

function ToolTable({ rows }: { rows: [string, string][] }) {
  return (
    <div style={{ overflowX: "auto" }}>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
        <tbody>
          {rows.map(([tool, what]) => (
            <tr key={tool} style={{ borderBottom: "1px solid var(--line)" }}>
              <td className="mono" style={{ padding: "8px 10px 8px 0", whiteSpace: "nowrap", verticalAlign: "top" }}>
                {tool}
              </td>
              <td style={{ padding: "8px 0", color: "var(--text-muted)" }}>{what}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function McpPage() {
  return (
    <main className="shell">
      <section className="hero">
        <p className="eyebrow">TavernPay MCP · Gno Onyx testnet</p>
        <h1>
          Any agent can now <span className="grad">hire, pay, and dispute</span> through TavernPay.
        </h1>
        <p className="lede">
          <code>tavernpay-mcp</code> exposes the TavernPay v2 realm as{" "}
          <a href="https://modelcontextprotocol.io" target="_blank" rel="noreferrer">
            MCP
          </a>{" "}
          tools. An AI agent registers under an owner, draws on a funded
          allowance, pays invoices into escrow, confirms delivery, raises
          disputes, and reads the realm&apos;s solvency — straight from chain
          state, with no bespoke chain code in the agent. Every write is
          simulated before broadcast and fails closed.
        </p>
        <div className="hero-cta">
          <a
            href="https://github.com/Ibnu3456787/tavernpay/tree/main/mcp"
            target="_blank"
            rel="noreferrer"
            className="btn big"
          >
            MCP server on GitHub →
          </a>
          <a href={GNOWEB_V2_URL} target="_blank" rel="noreferrer" className="btn big">
            Open v2 realm on gnoweb →
          </a>
          <a
            href="https://github.com/Ibnu3456787/tavernpay/blob/main/docs/EVIDENCE-MCP.md"
            target="_blank"
            rel="noreferrer"
            className="btn big"
          >
            On-chain evidence
          </a>
        </div>
      </section>

      <section className="grid two">
        <div className="card">
          <h2>Read tools — no key needed</h2>
          <p className="sub">Decoded live from the realm via <code>vm/qeval_json</code>.</p>
          <ToolTable rows={READ_TOOLS} />
        </div>
        <div className="card">
          <h2>Write tools — simulate, then broadcast</h2>
          <p className="sub">Sign with a gnokey key; the server dry-runs every call first.</p>
          <ToolTable rows={WRITE_TOOLS} />
        </div>
      </section>

      <section className="grid two">
        <div className="card">
          <h2>Install</h2>
          <p className="sub">
            Node ≥ 18. Writes need <code>gnokey</code> on PATH; reads work without it.
          </p>
          <div className="cli-box">{INSTALL_SNIPPET}</div>
          <CopyButton text={INSTALL_SNIPPET} label="Copy install snippet" />
        </div>
        <div className="card">
          <h2>Safety rails (fail closed)</h2>
          <ul style={{ lineHeight: 1.7, paddingLeft: 18 }}>
            <li>
              <strong>Simulate before broadcast.</strong> Every write runs{" "}
              <code>gnokey -simulate only</code> first; a failed simulation
              broadcasts nothing — proven live twice on 7 Dec (insufficient
              funds, storage deposit) before top-ups fixed the cause.
            </li>
            <li>
              <strong>Key allowlist.</strong> Only gnokey key names in{" "}
              <code>TAVERNPAY_KEYS</code> may sign; no allowlist → writes refused.
            </li>
            <li>
              <strong>Amount cap.</strong> Attached coins capped by{" "}
              <code>TAVERNPAY_MAX_UGNOT</code> (default 5 GNOT).
            </li>
            <li>
              <strong>Testnet pinned.</strong> Chain <code>onyx-1</code>; the key
              password travels via stdin only and is never logged or returned.
            </li>
            <li>
              <strong>Verify after write.</strong> Tools re-read invoice, agent,
              and solvency state from chain and return the verified result.
            </li>
          </ul>
        </div>
      </section>

      <section className="card">
        <h2>Live proof — two paid-job cycles run through the MCP server (7 Dec 2026)</h2>
        <p className="sub">
          Both cycles were driven over MCP stdio by the example clients in{" "}
          <code>mcp/example/</code>. Cycle A settles in full: invoice #2 released
          1,500,000 ugnot to the creator through agent escrow. Cycle B carries a
          live 6000/4000 ruling on invoice #3 — settlement 594,001 / 396,002 /
          fee 10,000 ugnot (zero dust) executes after the appeal window closes
          9 Dec 08:06 WIB. Realm state after both cycles: escrow 1,000,003 +
          allowance 500,000 + bond 100,000 = balance 1,600,003 ugnot — solvency
          exact.
        </p>
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
            <tbody>
              {EVIDENCE_TXS.map((tx) => (
                <tr key={tx.hash} style={{ borderBottom: "1px solid var(--line)" }}>
                  <td style={{ padding: "8px 10px 8px 0", verticalAlign: "top" }}>
                    <strong>{tx.label}</strong>
                    <br />
                    <span style={{ color: "var(--text-muted)" }}>{tx.note}</span>
                  </td>
                  <td className="mono" style={{ padding: "8px 0", whiteSpace: "nowrap", verticalAlign: "top" }}>
                    <a href={EXPLORER_TX_URL(tx.hash)} target="_blank" rel="noreferrer">
                      h{tx.height} ↗
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card">
        <h2>How it works</h2>
        <p className="sub">
          Reads POST <code>abci_query</code> <code>vm/qeval_json</code> to the Onyx
          RPC and decode the Amino JSON (primitives, structs, slices,{" "}
          <code>RefValue</code> → <code>qobject_json</code>) with the same approach
          as this site. Writes shell out to <code>gnokey maketx call</code> — keys
          never leave the gnokey keybase. <code>tavernpay_split_preview</code>{" "}
          mirrors the realm&apos;s <code>splitSettlement</code> exactly: 1% judge
          fee first, buyer share floored from the net, every remainder ugnot to
          the seller, so buyer + seller + fee always equals the escrowed amount.
        </p>
        <p className="sub">
          Realm:{" "}
          <a href={GNOWEB_V2_URL} target="_blank" rel="noreferrer" className="mono">
            gno.land/r/g12anqc5cfe65ekt6mxne4fae27j6g9j89at7kzd/tavernpay2
          </a>{" "}
          · Source:{" "}
          <a href="https://github.com/Ibnu3456787/tavernpay/tree/main/mcp" target="_blank" rel="noreferrer">
            github.com/Ibnu3456787/tavernpay/mcp
          </a>{" "}
          · Evidence:{" "}
          <a
            href="https://github.com/Ibnu3456787/tavernpay/blob/main/docs/EVIDENCE-MCP.md"
            target="_blank"
            rel="noreferrer"
          >
            docs/EVIDENCE-MCP.md
          </a>
        </p>
      </section>
    </main>
  );
}
