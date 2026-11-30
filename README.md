# TavernPay

**Get paid in GNOT — humans send invoices, AI agents pay them autonomously, escrow releases on delivery or refunds on dispute.**

TavernPay is a Gno.land realm + Next.js dashboard for the **Gnome Tavern Hackathon** (DoraHacks, Gno.land — deadline 18 Dec 2026 08:00 WIB), built by **ModtDoctor Team**. It is a port of our QDay Aevum Pay invoice + agent-registry design (Solidity → Gno), with one thing Aevum Pay did not have: **on-chain escrow with a bonded judge**.

> **Status — read this first:** the realm is **submitted to the Onyx testnet, parked awaiting pkg-approver enablement (inert policy)**. It is **NOT live yet**. The deploy transaction succeeded (see below), but Onyx runs the `"inert"` code-submission policy: an `addpkg` transaction only *stores* the package — it becomes callable only after a chain pkg-approver sends `MsgEnablePackage`. Until that happens, `qrender`/`qeval` return "package not found", gnoweb 404s, and no live flow can run. **Nothing in this repo claims otherwise.** The frontend currently serves demo data for exactly this reason (flip `TAVERNPAY_REALM_DEPLOYED=1` once the realm is enabled). See [DEPLOY.md](DEPLOY.md) §3–4 for the full proof and the enablement request.

## What it does

- **Invoices:** anyone creates an invoice (amount in ugnot, memo, fixed judge, expiry up to 30 days). Payment locks funds in **escrow in the realm** — never straight to the payee.
- **Escrow state machine:** `Created → Paid (escrowed) → Released | Refunded | Disputed`. Release by the payer confirming delivery, or by the payee claiming after a 7-day no-dispute timeout. Cancel before payment refunds nothing because nothing was ever locked.
- **AI agent payments (ERC-8004-style):** an owner registers an agent address with a **spend limit + expiry**, pre-funds an allowance pool in the realm, and the agent pays invoices autonomously from that pool — never more than its limit, never after expiry, revocable instantly by the owner, with an on-chain receipt per payment.
- **Bonded-judge disputes:** either party disputes within the release window. The fixed judge rules *and stakes a bond* (`max(amount/10, 0.1 GNOT)`). If either party appeals within 48 h, the judge's whole bond is slashed and split between payer and payee — the judge gets nothing. If nobody appeals, the ruling executes and the judge gets their bond back plus a 1% fee. If the judge never rules within 7 days, either party can force a full refund. This is the deliberate fix for our toughest rival's weakness: **Tavern Wagers' judges can collude at zero cost** (its 10% bond only makes lying expensive for *players*). Here the judge stakes the bond, so a wrong ruling costs the judge real money.
- **Invariants, tested:** realm balance == escrow + allowance + bond at all times; money-in == money-out on every settlement path; spend limits never exceeded; expired/revoked agents cannot pay; expired invoices cannot be paid; wrong-amount and double payments rejected.

## How it beats Tavern Wagers

| Criterion (weight) | TavernPay | Tavern Wagers |
|---|---|---|
| Technical 40% | Two mechanisms (escrow + agent payments), 16/16 `gno test` + 19/19 local live flows, invariants asserted | Deep escrow, 0 live bets, no public repo, no video |
| User appeal 20% | Invoices — a story everyone understands; polished dashboard, read-only without a wallet | Betting among friends; gnoweb markdown |
| Creativity 20% | AI agents paying invoices autonomously, on-chain, with revocable limits — new on Gno | Tavern theme fits, mechanism is betting |
| Docs/demo 20% | Public MIT repo, architecture + evidence docs, filmed multi-wallet demo (planned in [`demo/DEMO-SCRIPT.md`](demo/DEMO-SCRIPT.md)) | No video, no repo, submission "(pending)" |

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

Key numbers (from [`docs/DESIGN-tavernpay.md`](docs/DESIGN-tavernpay.md) §2): release timeout 7 days · appeal window 48 h · judge-silence timeout 7 days · min judge bond 0.1 GNOT · judge fee 1% · bond = max(amount/10, 0.1 GNOT).

## On-chain status (honest)

| Item | Value |
|---|---|
| Network | Onyx testnet (`onyx-1`), RPC `https://rpc.onyx.testnets.gno.land:443` |
| Realm path | `gno.land/r/g12anqc5cfe65ekt6mxne4fae27j6g9j89at7kzd/tavernpay` |
| Deploy tx | `yWWl0f8nOzt62REJV4pa1PnOmP1jMP84EE96rJ/KYF8=` (hex `c965a5d1ff273b3b7ad91109578a5ad4f9ce98fd6330ff38104f7aac9fca605f`) |
| Deploy height | **1523944** (30 Nov 2026) |
| Deploy gas used | 38,346,702 · fee 200,000 ugnot · max-deposit ceiling 3,500,000 ugnot (expected deposit ≈ 2,803,000 ugnot at enable time) |
| **Status** | **Submitted to Onyx testnet, parked awaiting pkg-approver enablement (inert policy)** — `qrender`/`qeval` return "package not found", gnoweb 404s, no storage deposit charged yet |
| Enablement | Only a `Params.PkgApprovers` address can enable it (`MsgEnablePackage`, height 1523944). Request channel: most likely Gno.land Discord `#gnome-tavern-hackathon`. Do **not** re-submit `addpkg` — it would only re-park. |
| View (once enabled) | https://onyx.testnets.gno.land/r/g12anqc5cfe65ekt6mxne4fae27j6g9j89at7kzd/tavernpay |

Local proof (what *is* verified today): `gno fmt` clean · `gno lint` clean · `gno test` **16/16 pass** · local `gnodev` loop **19/19 flows pass**, including the solvency invariant live (`RealmBalance 1,100,000 = escrow 1,000,000 + allowance 0 + bond 100,000`). Full log: [`realm/LOCAL-VERIFY.md`](realm/LOCAL-VERIFY.md). Live testnet flows are **not yet run** — the evidence tables in [`docs/ONCHAIN-EVIDENCE.md`](docs/ONCHAIN-EVIDENCE.md) are deliberately empty, marked "pending enablement".

## Repo layout

```
tavernpay/
├── README.md                 # this file
├── DEPLOY.md                 # deploy record + parked status + enablement request
├── STATUS.md                 # build timeline
├── REPO-CHECKLIST.md         # pre-push checklist
├── LICENSE                   # MIT — ModtDoctor Team
├── realm/                    # tavernpay.gno + render.gno + tavernpay_test.gno
│   └── LOCAL-VERIFY.md       # 19/19 local live-flow proof
├── deploy/                   # production files ONLY (no tests) — the exact
│   │                         # bytes submitted at height 1523944. Copy-only;
│   │                         # never edit here, keep in sync with realm/.
│   └── README.md
├── docs/
│   ├── DESIGN-tavernpay.md   # full realm spec (single source of truth)
│   ├── ARCHITECTURE.md       # mechanism deep-dive + invariants + security
│   └── ONCHAIN-EVIDENCE.md   # deploy proof + live-flow tables (empty until enabled)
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
gno fmt ./...        # clean
gno lint ./...       # clean
gno test ./...       # 16/16 pass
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

Until the realm is enabled, every API route serves the mock layer (`src/lib/mock.ts`) and the UI shows a "Demo data" banner. Flip `TAVERNPAY_REALM_DEPLOYED=1` once the realm is enabled and the same pages read the chain — no code change. Reads go through server-side `vm/qeval_json` (the browser never touches the RPC); writes go through the Adena extension. **Adena writes are implemented but not yet tested against a live extension** — the demo-video path is `gnokey` CLI until Adena is proven live.

> **Known mismatches — FIXED 30 Nov 2026 ~19:xx WIB (frontend + docs fix pass):**
> 1. `web/CONTRACT.md` was a pre-design DRAFT and `web/src/lib/gno.ts` called its names. Reconciled: CONTRACT.md is now FINAL (real API), `gno.ts` calls `GetStats` / `ListInvoices(limit)` / `ListReceipts(limit)` / `GetInvoice(id)` / `GetAgent(addr)` with Amino decoding via vendored `@gnojs/amino`, `adena.ts` + `demo-cli.ts` use `ConfirmDelivery` / `OpenDispute` / `RuleDispute` (with the judge bond) / `CancelInvoice`, and `CreateInvoice` takes `(amount, memo, judge, expiryHours)` with no payee arg. Verified: `tsc --noEmit` clean, prod build green.
> 2. `docs/DESIGN-tavernpay.md` §3 listed `runtime.AssertOriginCall()` for `Pay`/`RuleDispute`; the realm code deliberately does **not** use it (see `realm/tavernpay.gno` lines ~227–240: it panics inside the realm's own test suite). The doc now matches the code — `IsUserCall()` is the guard.

## Demo video

🎥 **Not yet recorded — pending realm enablement.** The shoot plan is ready to run the hour the realm goes live: [`demo/DEMO-SCRIPT.md`](demo/DEMO-SCRIPT.md) (multi-wallet: human pay → agent pay → dispute → appeal/slash → ruling → refund/cancel/revoke, exact `gnokey` command per step, narration lines, shot list). Placeholder link — replaced on recording: `https://example.com/tavernpay-demo` *(TODO: real video link)*.

## DoraHacks

Build page: *(TODO — add link once submitted on DoraHacks)*. Hackathon: Gnome Tavern Hackathon, DoraHacks — submit deadline **18 Dec 2026 08:00 WIB**.

## Testnet only — no real money

Everything here runs on the Onyx testnet with faucet GNOT. No real funds, no mainnet deployment, no token sale. Demo keys are throwaway testnet keys; never reuse them anywhere real.

## Credits

- Port of the QDay Aevum Pay invoice + agent-registry design (Solidity → Gno); Aevum Pay had no escrow — the escrow/dispute layer is new here. See [`~/workspace/qday-aevum/aevum-pay/`](https://github.com/Ibnu3456787) (separate repo).
- Gno patterns (EOA-only guard, realm banker, AVL storage, atomicswap test structure) follow `gno-src` v1.8.0 examples and docs.
- Tavern Wagers (the rival this entry is built to beat) for the 10% bond / 1% judge-fee numbers — adopted, then fixed by moving the bond onto the judge.

## License

MIT — ModtDoctor Team. See [LICENSE](LICENSE).
