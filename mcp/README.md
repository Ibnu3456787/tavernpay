# tavernpay-mcp — TavernPay v2 as MCP tools

An [MCP](https://modelcontextprotocol.io) server that exposes the TavernPay
v2 realm — invoice + agent escrow with basis-point partial dispute rulings
on Gno — as tools any MCP client (Claude Code, Cursor, custom agents) can
call. An agent can register itself under an owner, draw on a funded
allowance, pay invoices into escrow, confirm delivery, dispute, and read
the realm's solvency directly from chain state. No bespoke chain code in
the agent.

- Realm: `gno.land/r/g12anqc5cfe65ekt6mxne4fae27j6g9j89at7kzd/tavernpay2`
  (Gno Onyx testnet, chain `onyx-1`)
- Live demo + docs: https://tavernpay-ten.vercel.app/mcp
- On-chain evidence: [`../docs/EVIDENCE-MCP.md`](../docs/EVIDENCE-MCP.md)

## Tools

Reads (no key needed — decoded live from `vm/qeval_json`):

| Tool | What it returns |
|---|---|
| `tavernpay_stats` | Invoice counts by status + escrow/allowance/bond pools |
| `tavernpay_solvency` | Invariant check: balance == escrow + allowances + bonds |
| `tavernpay_get_invoice` / `tavernpay_list_invoices` | Invoice state incl. ruling bps + settlement |
| `tavernpay_get_agent` / `tavernpay_list_agents` | Agent registry + allowance state |
| `tavernpay_list_receipts` | Payment receipts (on-chain proof of payment) |
| `tavernpay_split_preview` | Exact ruling math: 1% fee, floored buyer share, zero dust |
| `tavernpay_key_address` | Resolve a configured gnokey key name to its address |

Writes (sign with a gnokey key; every write is simulated before broadcast):

| Tool | Realm call |
|---|---|
| `tavernpay_create_invoice` | `CreateInvoice` (judge + appeal judge fixed at creation) |
| `tavernpay_pay_invoice` | `Pay` (exact amount into escrow) |
| `tavernpay_pay_as_agent` | `PayAsAgent` (from funded allowance) |
| `tavernpay_confirm_delivery` | `ConfirmDelivery` (full release, no fee) |
| `tavernpay_cancel_invoice` | `CancelInvoice` |
| `tavernpay_open_dispute` | `OpenDispute` |
| `tavernpay_rule_dispute` | `RuleDispute(buyerBps, sellerBps)` + judge bond |
| `tavernpay_appeal` / `tavernpay_rule_appeal` | Bonded appeal review |
| `tavernpay_execute_ruling` | `ExecuteRuling` (refuses before the window closes) |
| `tavernpay_register_agent` / `tavernpay_fund_agent` | Agent registry + allowance |
| `tavernpay_withdraw_agent` / `tavernpay_revoke_agent` | Allowance management |

## Safety rails (fail closed)

- **Simulate before broadcast.** Every write runs `gnokey maketx call
  -simulate only` first; a failed simulation broadcasts nothing.
- **Key allowlist.** Only gnokey key names in `TAVERNPAY_KEYS` may sign.
  No allowlist configured → all writes refused.
- **Amount cap.** Attached coins are capped by `TAVERNPAY_MAX_UGNOT`
  (default 5,000,000 ugnot = 5 GNOT).
- **Testnet pinned.** Chain id defaults to `onyx-1`; keys and password
  come from the environment (`TAVERNPAY_KEY_PASSWORD`, stdin only, never
  logged or returned).
- **Verify after write.** Write tools re-read the invoice/agent/stats
  from chain and return the verified state, not just the tx hash.

## Install

```sh
cd tavernpay/mcp
npm install
```

Claude Code / Cursor (`mcpServers` config):

```json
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
```

Requires `gnokey` on PATH (or set `TAVERNPAY_GNOKEY`) for writes; reads
work without it. Optional env: `TAVERNPAY_RPC`, `TAVERNPAY_REALM`,
`TAVERNPAY_CHAINID`, `TAVERNPAY_GAS_FEE`, `TAVERNPAY_GAS_WANTED`,
`TAVERNPAY_MAX_UGNOT`.

## Runnable examples (live Onyx testnet)

```sh
# Reads + split preview only, broadcasts nothing:
TAVERNPAY_KEY_PASSWORD=… node example/agent-job.mjs --dry-run

# Full paid-job cycle: register agent -> fund allowance -> invoice ->
# agent pays from allowance -> delivery confirmed -> escrow released.
TAVERNPAY_KEY_PASSWORD=… node example/agent-job.mjs

# Dispute cycle: invoice -> pay -> dispute -> judge rules 60/40 bps.
TAVERNPAY_KEY_PASSWORD=… node example/dispute-job.mjs
```

Both examples drive the server over stdio exactly as an MCP client would.
The runs recorded in `docs/EVIDENCE-MCP.md` were executed this way on
7 Dec 2026: invoice #2 released 1,500,000 ugnot to the creator through
agent escrow, and invoice #3 carries a live 6000/4000 ruling (settlement
594,001 / 396,002 / 10,000 ugnot) executing after its appeal window.

## How it works

- **Reads** POST `abci_query` `vm/qeval_json` to the Onyx RPC and decode
  the Amino JSON (primitives, structs, slices, `RefValue` → `qobject_json`)
  with the same approach as the TavernPay web frontend.
- **Writes** shell out to `gnokey maketx call` with `-simulate only`
  (dry run) followed by `-simulate test` broadcast, retrying transient
  egress stalls. Keys never leave the gnokey keybase.
- **Split preview** mirrors the realm's `splitSettlement` exactly: fee =
  amount/100, buyer share floored from the net, remainder to the seller,
  so buyer + seller + fee == amount with zero dust.

MIT licensed. Testnet software — the realm semantics (bonded judges,
48h appeal windows, 7-day ruling backstop, solvency invariant) are
documented in [`../docs/DESIGN-tavernpay.md`](../docs/DESIGN-tavernpay.md).
