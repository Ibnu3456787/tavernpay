# TavernPay

**Get paid in GNOT — humans send invoices, AI agents pay them autonomously, escrow releases on delivery or refunds on dispute.**

TavernPay is a Gno.land realm + Next.js dashboard for the **Gnome Tavern Hackathon** (DoraHacks, Gno.land — deadline 18 Dec 2026 08:00 WIB), built by **ModtDoctor Team**. It is a port of our QDay Aevum Pay invoice + agent-registry design (Solidity → Gno), with one thing Aevum Pay did not have: **on-chain escrow with a bonded judge**.

## Live demo

🌐 **https://tavernpay-ten.vercel.app** — public Next.js dashboard, reads the live Onyx realms (no wallet needed to browse). V1 realm: `gno.land/r/g12anqc5cfe65ekt6mxne4fae27j6g9j89at7kzd/tavernpay` (live since 30 Nov 2026, height 1524336). **V2 partial rulings:** https://tavernpay-ten.vercel.app/v2 — realm `gno.land/r/g12anqc5cfe65ekt6mxne4fae27j6g9j89at7kzd/tavernpay2` (live since 1 Dec 2026, height 1548321). Demo video: https://raw.githubusercontent.com/Ibnu3456787/tavernpay/main/demo/tavernpay-demo.mp4

> **Status — read this first:** the v1 realm is **✅ LIVE on the Onyx testnet since 30 Nov 2026 ~19:45 WIB**. The first submission (height 1523944, 3.5M ugnot deposit ceiling) parked under Onyx's `"inert"` policy because the storage deposit (~4.82M ugnot) exceeded the declared ceiling — gpao had already PASSED it, but the enable failed on the deposit. Re-submitted with the default 100,000,000 ugnot ceiling (tx `vxSg/DX70KWzCJ+Ax/aIgr5mOnfQek0RuEDmA+JrAu0=`, height **1524336**); gpao auto-enabled it within ~2 min. `qpkgmeta_json` status `live`, `GetStats()` answers, gnoweb serves the realm. Live flows ran on-chain 30 Nov ~19:41–19:47 WIB and the 1-hour expiry rejections 20:48 WIB — every tx hash in [`docs/ONCHAIN-EVIDENCE.md`](docs/ONCHAIN-EVIDENCE.md) §A–B.12, copied from terminal output, never invented. The public dashboard runs with `TAVERNPAY_REALM_DEPLOYED=1` and reads the chain.
>
> **V2 update (3 Dec 2026):** TavernPay v2 is **✅ LIVE beside v1** at `gno.land/r/g12anqc5cfe65ekt6mxne4fae27j6g9j89at7kzd/tavernpay2` (deploy tx `A3X0IybhAuivAP6RpiL/vt1wCUhUH9We49YjnUItXP4=`, height **1548321**). It adds basis-point partial dispute rulings plus a pre-agreed appeal judge, with **26/26** `gno test` passing. A real 70/30 E2E invoice (invoice #1, 1,000,003 ugnot) was ruled on-chain and **executed Thu 3 Dec 2026** after the appeal window (execute tx `qJH4QBmbZggfuwY575QqnA6VCVvwBObUKxGXO4V0uHM=`, height **1595744**): buyer **693,002**, seller **297,001**, judge fee **10,000** (judge received bond+fee 110,000), status `settled`, escrow/bond pools back to zero. V1 and its 2/7 Dec follow-ups are untouched. Full v2 proof: [`docs/EVIDENCE-V2.md`](docs/EVIDENCE-V2.md).

## What it does

- **Invoices:** anyone creates an invoice (amount in ugnot, memo, fixed judge, expiry up to 30 days). Payment locks funds in **escrow in the realm** — never straight to the payee.
- **Escrow state machine:** `Created → Paid (escrowed) → Released | Refunded | Disputed`. Release by the payer confirming delivery, or by the payee claiming after a 7-day no-dispute timeout. Cancel before payment refunds nothing because nothing was ever locked.
- **AI agent payments (ERC-8004-style):** an owner registers an agent address with a **spend limit + expiry**, pre-funds an allowance pool in the realm, and the agent pays invoices autonomously from that pool — never more than its limit, never after expiry, revocable instantly by the owner, with an on-chain receipt per payment.
- **Bonded-judge disputes:** either party disputes within the release window. The fixed judge rules *and stakes a bond* (`max(amount/10, 0.1 GNOT)`). In v1, a timely appeal slashes the judge's whole bond between payer and payee and refunds the payer. In v2, the judge rules a basis-point split and a pre-agreed appeal judge can uphold or overturn it; an overturn slashes the first judge's bond 50/50 to the parties. If nobody appeals, the ruling executes and the ruling judge gets their bond back plus a 1% fee. If the judge never rules within 7 days, either party can force a full refund. This is the deliberate fix for our toughest rival's weakness: **Tavern Wagers' judges can collude at zero cost** (its 10% bond only makes lying expensive for *players*). Here the judge stakes the bond, so a wrong ruling costs the judge real money.
- **Invariants, tested:** realm balance == escrow + allowance + bond at all times; money-in == money-out on every settlement path; spend limits never exceeded; expired/revoked agents cannot pay; expired invoices cannot be paid; wrong-amount and double payments rejected.

## V2 — partial dispute rulings

V2 closes the one dispute gap v1 had against partial-ruling escrow designs: a judge no longer has to choose only release or refund. `RuleDispute(id, buyerBps, sellerBps)` records a complete split of the **net settlement** after the preserved 1% judge fee. Buyer share is floored and every remainder ugnot goes to the seller, so `buyer + seller + fee == amount` exactly — no dust can strand in escrow. The endpoints are still v1: `10000/0` refunds, `0/10000` releases, and any other complete split settles as `settled`.

| Area | V1 | V2 |
|---|---|---|
| Ruling | `release` or `refund` | any bps split summing to 10000 |
| Split math | winner gets `amount - fee` | fee first; buyer floored; seller receives remainder |
| Appeal | instant slash + full payer refund | pre-agreed appeal judge reviews; slash only if overturned |
| Appeal judge bond | none | same `max(amount/10, 0.1 GNOT)` bond to rule the appeal |
| Silence | judge silent 7d → full refund | same, plus appeal-judge silence lapses to first ruling |
| Terminal status | released / refunded | released / refunded / **settled** |
| Solvency | balance == escrow + allowances + bonds | identical invariant, asserted after partial settlement |

Live v2 proof: invoice #1 for **1,000,003 ugnot** was created, paid, disputed, and ruled **7000/3000** on Onyx (rule tx `lmtYMcFvr43+hUK83z2T0esI6YYk9+8Jm4tRJXBJrwE=`, height 1548345), then **executed and settled Thu 3 Dec 2026** (execute tx `qJH4QBmbZggfuwY575QqnA6VCVvwBObUKxGXO4V0uHM=`, height 1595744): buyer **693,002**, seller **297,001**, judge fee **10,000**, judge bond + fee **110,000**; final `EscrowTotal=0`, `BondTotal=0`, `SettledCount=1`, realm balance 0. An early `ExecuteRuling` had correctly reverted with `appeal window still open` before the window closed. See [`docs/EVIDENCE-V2.md`](docs/EVIDENCE-V2.md) and the live page at https://tavernpay-ten.vercel.app/v2.

## MCP server — agents hire, pay, and dispute via tools

**Update (7 Dec 2026):** TavernPay v2 is exposed as an [MCP](https://modelcontextprotocol.io) server — [`mcp/`](mcp/README.md) ships 23 tools (stats, solvency check, invoices, agents, receipts, exact bps split preview; create/pay/pay-as-agent/confirm/dispute/rule/appeal/execute; agent registry + allowances) that any MCP client (Claude Code, Cursor, custom agents) can call. Every write is simulated before broadcast, only allowlisted gnokey keys may sign, amounts are capped, and each tool re-reads chain state to return the verified result. Proven live on Onyx through the server itself: invoice #2 released **1,500,000 ugnot** to the creator through agent escrow (tx `D1J6q2FusAsXCWW+xIFWoLjCGu/2+AU+MKX4IiqcwFg=`, height 1678200), and invoice #3 carries a **6000/4000** ruling (tx `GGTE1xu01oj0ZTwXDIAzbfP1N2jIQnsnbwnnh0B1rXo=`, height 1678213; settlement 594,001 / 396,002 / fee 10,000 ugnot, zero dust, executing after the appeal window). Docs + runnable examples: https://tavernpay-ten.vercel.app/mcp · Full proof: [`docs/EVIDENCE-MCP.md`](docs/EVIDENCE-MCP.md).

## How it beats Tavern Wagers

| Criterion (weight) | TavernPay | Tavern Wagers |
|---|---|---|
| Technical 40% | Two mechanisms (escrow + agent payments) plus v2 partial rulings, 26/26 v2 `gno test` + 19/19 local live flows, invariants asserted | Deep escrow, 0 live bets, no public repo, no video |
| User appeal 20% | Invoices — a story everyone understands; polished dashboard, read-only without a wallet | Betting among friends; gnoweb markdown |
| Creativity 20% | AI agents paying invoices autonomously, on-chain, with revocable limits — new on Gno | Tavern theme fits, mechanism is betting |
| Docs/demo 20% | Public MIT repo, architecture + evidence docs, filmed multi-wallet demo (122s, real testnet flows on camera — [video](https://raw.githubusercontent.com/Ibnu3456787/tavernpay/main/demo/tavernpay-demo.mp4)), shot per [`demo/DEMO-SCRIPT.md`](demo/DEMO-SCRIPT.md) | No video, no repo, submission "(pending)" |

Full competitor research: [`../COMPETITORS.md`](../COMPETITORS.md). Full realm spec: [`docs/DESIGN-tavernpay.md`](docs/DESIGN-tavernpay.md). Mechanism deep-dive: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## Architecture

```mermaid
flowchart TB
    subgraph Humans
        Payee["Payee — creates invoice"]
        Payer["Payer — pays / confirms / disputes"]
        Judge["Judge — rules, stakes bond"]
        Owner["Agent owner — registers / funds / revokes"]
    end
    subgraph Realm["TavernPay realm (Gno, Onyx testnet)"]
        Inv["Invoices<br/>avl.Tree"]
        Ag["Agents<br/>avl.Tree"]
        Rec["Receipts<br/>avl.Tree"]
        Pools["escrowTotal<br/>allowanceTotal<br/>bondTotal"]
    end
    subgraph Web["Next.js dashboard (web/)"]
        UI["Pages: invoices, agents,<br/>receipts, activity"]
        Reads["Reads: vm/qeval_json<br/>(no wallet needed)"]
        Writes["Writes: Adena MsgCall<br/>(+ gnokey CLI shown)"]
    end
    Payee -->|CreateInvoice| Inv
    Payer -->|Pay (exact ugnot)| Pools
    Owner -->|RegisterAgent / FundAgent| Ag
    Ag -->|PayAsAgent (no new funds)| Pools
    Judge -->|RuleDispute + bond| Pools
    Pools -->|release / refund / slash| Payer
    Pools -->|release / fee| Payee
    UI --> Reads --> Realm
    UI --> Writes --> Realm
```

Three money pools live in one realm address, tracked separately and reconciled by the solvency invariant (`RealmBalance == escrowTotal + allowanceTotal + bondTotal`):

- **Escrow** — invoice amounts locked between `Pay`/`PayAsAgent` and release/refund.
- **Allowance** — owner-funded agent pools; `PayAsAgent` moves money allowance → escrow, never out of the realm.
- **Bond** — judge bonds locked at ruling time, returned with fee or slashed on appeal.

Key numbers (from [`docs/DESIGN-tavernpay.md`](docs/DESIGN-tavernpay.md) §2): release timeout 7 days · appeal window 48 h · judge-silence timeout 7 days · min judge bond 0.1 GNOT · judge fee 1% · bond = max(amount/10, 0.1 GNOT). V2 adds: ruling split denominator 10,000 bps · appeal-review window 48 h · post-appeal execution window 48 h.

## On-chain status (honest)

| Item | Value |
|---|---|
| Network | Onyx testnet (`onyx-1`), RPC `https://rpc.onyx.testnets.gno.land:443` |
| Realm path | `gno.land/r/g12anqc5cfe65ekt6mxne4fae27j6g9j89at7kzd/tavernpay` |
| Deploy tx | `yWWl0f8nOzt62REJV4pa1PnOmP1jMP84EE96rJ/KYF8=` (hex `c965a5d1ff273b3b7ad91109578a5ad4f9ce98fd6330ff38104f7aac9fca605f`) — first submission, parked (deposit ceiling too low) |
| Deploy gas used | 38,346,702 · fee 200,000 ugnot · max-deposit ceiling 3,500,000 ugnot (expected deposit ≈ 2,803,000 ugnot at enable time) |
| **Live submission tx** | `vxSg/DX70KWzCJ+Ax/aIgr5mOnfQek0RuEDmA+JrAu0=` (re-submit with default 100,000,000 ugnot ceiling; actual deposit charged ≈ 4,819,200 ugnot) |
| **Live submission height** | **1524336** (30 Nov 2026 ~19:45 WIB) — gpao auto-enabled within ~2 min |
| **Status** | **✅ LIVE** — `qpkgmeta_json` status `live`, `GetStats()` answers, gnoweb serves the realm |
| View | https://onyx.testnets.gno.land/r/g12anqc5cfe65ekt6mxne4fae27j6g9j89at7kzd/tavernpay |

Live state (after all flows + the 30 Nov 20:48 expiry checks, [`docs/ONCHAIN-EVIDENCE.md`](docs/ONCHAIN-EVIDENCE.md) §B.11–B.12): `GetStats()` → InvoiceCount **15** / Paid **1** (#10) / Disputed **3** / Released **4** (#1, #3, #6, #15) / Refunded **1** (#2) / Cancelled **1** (#4) / EscrowTotal **4,000,000** / AllowanceTotal **1,000,000** / BondTotal **200,000** / RealmBalance **5,200,000** — solvency ✅ (4,000,000 + 1,000,000 + 200,000 = 5,200,000). Time-locked follow-ups remain: `ExecuteRuling` #9/#14 (2 Dec), `ClaimRelease` #10 / `ResolveExpiredDispute` #11 (7 Dec) — see [`demo/FOLLOWUPS.md`](demo/FOLLOWUPS.md).

Local proof: v1 `gno test` **16/16 pass** and local `gnodev` loop **19/19 flows pass** ([`realm/LOCAL-VERIFY.md`](realm/LOCAL-VERIFY.md)); v2 `gno fmt` clean · `gno lint` clean · `gno test` **26/26 pass**, including odd-amount split math, appeal overturn/uphold/silence, tiny-amount zero-share settlement, and solvency with other pools present. Live testnet flows **have run** — v1 evidence is in [`docs/ONCHAIN-EVIDENCE.md`](docs/ONCHAIN-EVIDENCE.md) §B and v2 evidence is in [`docs/EVIDENCE-V2.md`](docs/EVIDENCE-V2.md).

## Repo layout

```
tavernpay/
├── README.md                 # this file
├── DEPLOY.md                 # deploy record — realm LIVE since 30 Nov, parked-episode history + enablement research (superseded)
├── STATUS.md                 # build timeline
├── REPO-CHECKLIST.md         # pre-push checklist
├── LICENSE                   # MIT — ModtDoctor Team
├── realm/                    # v1 tavernpay.gno + render.gno + tavernpay_test.gno
│   └── LOCAL-VERIFY.md       # 19/19 local live-flow proof
├── deploy/                   # v1 production files ONLY (no tests). Copy-only;
│   │                         # never edit here, keep in sync with realm/.
│   └── README.md
├── realm-v2/                 # v2 tavernpay2.gno + render.gno + tavernpay2_test.gno
├── deploy-v2/                # v2 production files ONLY (no tests). Copy-only;
│   │                         # never edit here, keep in sync with realm-v2/.
│   └── README.md
├── mcp/                      # MCP server (23 tools) + runnable examples — see mcp/README.md
├── docs/
│   ├── DESIGN-tavernpay.md   # v1 realm spec (single source of truth for v1)
│   ├── ARCHITECTURE.md       # mechanism deep-dive + invariants + security
│   ├── ONCHAIN-EVIDENCE.md   # v1 deploy proof + live-flow tables
│   └── EVIDENCE-V2.md        # v2 deploy + 70/30 E2E proof + executed settlement
├── demo/
│   └── DEMO-SCRIPT.md        # multi-wallet demo shoot plan (ready to film on enablement)
└── web/                      # Next.js 16 dashboard (Adena + qeval_json reads)
    ├── README.md
    └── CONTRACT.md           # realm ↔ frontend contract (DRAFT — see note below)
```

## Run it locally

### Realm (no testnet needed)

```sh
# needs Go + the gno toolchain (gno, gnokey, gnodev) on PATH
export PATH="$HOME/go/bin:$HOME/.local/go/bin:$PATH"
cd tavernpay/realm
gno fmt ./...        # v1 clean
gno lint ./...       # v1 clean
gno test ./...       # v1 16/16 pass

cd ../realm-v2
gno fmt ./...        # v2 clean
gno lint ./...       # v2 clean
gno test ./...       # v2 26/26 pass
```

Local live loop (all 19 flows, real `gnokey` txs against a local chain) — see [`realm/LOCAL-VERIFY.md`](realm/LOCAL-VERIFY.md) for the exact commands:

```sh
gnodev .             # in realm/ — local node + gnoweb on http://127.0.0.1:8888
# then gnokey maketx call ... -chainid dev -remote http://localhost:26657 <key>
```

> Gas warning, measured locally: realm calls use **4.3M–9.1M gas** (`PayAsAgent` highest). Use `-gas-wanted 10000000`. The first `CreateInvoice` at 2M gas-wanted failed out-of-gas (used 4,917,331). The frontend's `GAS_WANTED = 2,000,000` default is therefore **too low for live calls** — see the note in `REPO-CHECKLIST.md`.

### Frontend

```sh
cd tavernpay/web
npm install
npm run typecheck    # tsc --noEmit — clean
npm run build        # next build — green
npm run dev          # http://localhost:3000
```

The realm is live, and the public demo runs with `TAVERNPAY_REALM_DEPLOYED=1` so the same pages read the chain — no code change. Without that flag, every API route serves the mock layer (`src/lib/mock.ts`) and the UI shows a "Demo data" banner (useful for local development without testnet access). Reads go through server-side `vm/qeval_json` (the browser never touches the RPC); writes go through the Adena extension. **Adena writes are implemented but not yet tested against a live extension** — the demo-video path is `gnokey` CLI until Adena is proven live.

> **Known mismatches — FIXED 30 Nov 2026 ~19:xx WIB (frontend + docs fix pass):**
> 1. `web/CONTRACT.md` was a pre-design DRAFT and `web/src/lib/gno.ts` called its names. Reconciled: CONTRACT.md is now FINAL (real API), `gno.ts` calls `GetStats` / `ListInvoices(limit)` / `ListReceipts(limit)` / `GetInvoice(id)` / `GetAgent(addr)` with Amino decoding via vendored `@gnojs/amino`, `adena.ts` + `demo-cli.ts` use `ConfirmDelivery` / `OpenDispute` / `RuleDispute` (with the judge bond) / `CancelInvoice`, and `CreateInvoice` takes `(amount, memo, judge, expiryHours)` with no payee arg. Verified: `tsc --noEmit` clean, prod build green.
> 2. `docs/DESIGN-tavernpay.md` §3 listed `runtime.AssertOriginCall()` for `Pay`/`RuleDispute`; the realm code deliberately does **not** use it (see `realm/tavernpay.gno` lines ~227–240: it panics inside the realm's own test suite). The doc now matches the code — `IsUserCall()` is the guard.

## Demo video

🎥 **Done — 122.15s, 1280×720, 2.4 MB** ([watch](https://raw.githubusercontent.com/Ibnu3456787/tavernpay/main/demo/tavernpay-demo.mp4), also at [`demo/tavernpay-demo.mp4`](demo/tavernpay-demo.mp4)). Scenes 1–6, English TTS narration, real testnet flows on camera — including a fresh invoice #15 executed live (create `dPMna7Ba…`, pay `vbuD9kta…`, confirm `MYyxPoNB…`, heights 1524679–1524683 → released). Shot per [`demo/DEMO-SCRIPT.md`](demo/DEMO-SCRIPT.md) (multi-wallet: human pay → agent pay → dispute → appeal/slash → ruling → refund/cancel/revoke, exact `gnokey` command per step, narration lines, shot list). A v2 cut with the time-locked follow-up scenes (expiry rejections §B.12, `ExecuteRuling` 2 Dec, `ClaimRelease`/`ResolveExpiredDispute` 7 Dec) is scheduled for 8 Dec — see [`demo/FOLLOWUPS.md`](demo/FOLLOWUPS.md) §5.

## DoraHacks

Build page: **https://dorahacks.io/build/52721** (submitted 30 Nov 2026, Under Review). Hackathon: Gnome Tavern Hackathon, DoraHacks — submit deadline **18 Dec 2026 08:00 WIB**.

## Testnet only — no real money

Everything here runs on the Onyx testnet with faucet GNOT. No real funds, no mainnet deployment, no token sale. Demo keys are throwaway testnet keys; never reuse them anywhere real.

## Credits

- Port of the QDay Aevum Pay invoice + agent-registry design (Solidity → Gno); Aevum Pay had no escrow — the escrow/dispute layer is new here. See [`~/workspace/qday-aevum/aevum-pay/`](https://github.com/Ibnu3456787) (separate repo).
- Gno patterns (EOA-only guard, realm banker, AVL storage, atomicswap test structure) follow `gno-src` v1.8.0 examples and docs.
- Tavern Wagers (the rival this entry is built to beat) for the 10% bond / 1% judge-fee numbers — adopted, then fixed by moving the bond onto the judge.

## License

MIT — ModtDoctor Team. See [LICENSE](LICENSE).
