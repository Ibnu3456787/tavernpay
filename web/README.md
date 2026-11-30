# TavernPay — web frontend

**Gnome Tavern Hackathon entry (Gno.land, Onyx testnet) · by ModtDoctor Team.**
Deadline submit: 18 Dec 2026 08:00 WIB.

> **Get paid in GNOT — humans send invoices, AI agents pay them autonomously.**
> Payment locks in on-chain escrow until delivery is confirmed, or refunds on
> dispute. Agents pay within a revocable spend limit, enforced by the realm.

## What this is

Next.js 16 (App Router) dashboard for the TavernPay realm
`gno.land/r/g12anqc5cfe65ekt6mxne4fae27j6g9j89at7kzd/tavernpay`:

| Page | What it does |
|---|---|
| `/` | Hero + live stats (escrow locked, open/settled invoices, active agents), how-it-works, latest invoices & activity, verify-it-yourself panel |
| `/invoices` | List with search + status filter + live expiry countdowns |
| `/invoices/new` | Create invoice (payee, amount, memo, expiry, judge) |
| `/invoices/[id]` | Pay view: pay / pay-as-agent / release / refund / dispute / judge ruling, plus the `gnokey` equivalent of every action |
| `/agents` | Register agent (address, name, spend limit, expiry), limit bars, revoke, per-agent history |
| `/receipts/[id]` | Shareable, printable receipt |
| `/activity` | Full activity feed + escrow vault card (locked / released / refunded) |

**Read-only without a wallet.** Reads go through Next.js API routes
(`src/app/api/*`) that call the Onyx RPC `abci_query` path `vm/qeval_json`
server-side — the browser never touches the RPC, so CORS can never block a
judge. Writes go through the **Adena** browser extension
(`@adena-wallet/sdk` 0.1.3, verified against its published types).

## Current status — demo data

The realm is **not deployed on Onyx yet** (faucet funds pending — see
`../STATUS.md`). Until it is, every API route serves the **mock layer**
(`src/lib/mock.ts`) — realistic invoices, agents and activity shaped exactly
like the planned `qeval_json` responses — and the UI shows a "Demo data"
banner saying so. Flip `TAVERNPAY_REALM_DEPLOYED=1` once the realm is live and
the same pages read the chain, no code change.

The Adena write path is implemented and typechecks, but has **not** been
tested against a live extension in this VM (no desktop browser here). First
live test: a machine with Adena installed, on Onyx, against the deployed
realm. Every write button also shows its exact `gnokey` CLI equivalent, which
is the demo-video path until Adena is proven live.

## Run it

```sh
cd ~/workspace/gnome-tavern/tavernpay/web
npm install
npm run typecheck   # tsc --noEmit
npm run build       # next build
npm run dev         # http://localhost:3000
```

Node 24, npm (no pnpm). No secrets, keys or API keys anywhere in this app —
the only "credentials" are the user's own Adena wallet, connected in their
browser. Testnet only.

## Design

Premium tavern theme — warm wood/gold/parchment, serif display type, gold
accents. Responsive desktop + mobile, loading states on every on-chain
action, friendly errors, toasts, copy buttons. Zero third-party requests at
runtime (no external fonts, images or analytics).

## Files that matter

- `src/lib/config.ts` — chain, realm path, gas defaults (single source of truth)
- `src/lib/types.ts` + `CONTRACT.md` — the realm ↔ frontend data contract (DRAFT — reconcile with `../realm/DESIGN-tavernpay.md` when it lands)
- `src/lib/mock.ts` — mock data layer (same shapes as the planned qeval responses)
- `src/lib/gno.ts` — server-side `vm/qeval_json` reads + mock fallback
- `src/lib/adena.ts` — Adena writes (`MsgCall` via the SDK)
- `src/lib/demo-cli.ts` — `gnokey` equivalents of every write
- `src/app/api/*` — read API routes (invoices, agents, activity, escrow, status)

## Demo / video path (until Adena is proven live)

```sh
# pay invoice #6 (2.5 GNOT) — see the UI for the exact command per action
gnokey maketx call -pkgpath "gno.land/r/g12anqc5cfe65ekt6mxne4fae27j6g9j89at7kzd/tavernpay" \
  -func "Pay" -send "2500000ugnot" -args "6" \
  -gas-fee 5000ugnot -gas-wanted 2000000 \
  -chainid onyx-1 -remote https://rpc.onyx.testnets.gno.land:443 alice
```
