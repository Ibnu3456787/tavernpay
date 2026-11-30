# ARCHITECTURE — TavernPay realm

**Status: submitted to Onyx testnet, parked awaiting pkg-approver enablement (inert policy) — NOT live.** Everything below describes the realm as designed and as proven locally (`gno test` 16/16, `gnodev` 19/19 flows — see `realm/LOCAL-VERIFY.md`). No live testnet flow has run yet; live numbers will land in [`ONCHAIN-EVIDENCE.md`](ONCHAIN-EVIDENCE.md) once the realm is enabled. Do not quote any flow here as testnet-proven.

- Realm path: `gno.land/r/g12anqc5cfe65ekt6mxne4fae27j6g9j89at7kzd/tavernpay`
- Spec (single source of truth): [`DESIGN-tavernpay.md`](DESIGN-tavernpay.md)
- Code: `realm/tavernpay.gno` (22,863 B) + `realm/render.gno` (5,167 B) · tests: `realm/tavernpay_test.gno` (37,615 B)
- Denom: `ugnot` (1 GNOT = 1,000,000 ugnot) · Chain: Onyx testnet (`onyx-1`)
- Deploy height **1523944**, tx `yWWl0f8nOzt62REJV4pa1PnOmP1jMP84EE96rJ/KYF8=` — see [`../DEPLOY.md`](../DEPLOY.md)

## 1. The three money pools

One realm address holds all funds, but the realm tracks three separate pools in storage (`escrowTotal`, `allowanceTotal`, `bondTotal` as `int64` counters). The pools never mix: a payment moves money *between* pools (allowance → escrow) or *out* of exactly one pool (escrow → payee, bond → judge, allowance → owner). This separation is what makes the solvency invariant checkable in one line.

| Pool | What it holds | Enters via | Leaves via |
|---|---|---|---|
| **Escrow** (`escrowTotal`) | Invoice amounts locked between payment and settlement | `Pay`, `PayAsAgent` | `ConfirmDelivery`, `ClaimRelease`, `ExecuteRuling` (release), `Appeal`, `ResolveExpiredDispute`, `ExecuteRuling` (refund) |
| **Allowance** (`allowanceTotal`) | Owner-funded agent pools (unspent) | `FundAgent` | `PayAsAgent` (→ escrow), `WithdrawAgent` (→ owner) |
| **Bond** (`bondTotal`) | Judge bonds locked at ruling time | `RuleDispute` | `ExecuteRuling` (→ judge + fee), `Appeal` (slashed, split payer/payee) |

State lives in three `avl.Tree`s (`gno.land/p/nt/avl/v0`): `invoices` (keyed by zero-padded id), `agents` (keyed by address string), `receipts` (keyed by id). Values are stored as `*Struct` pointers; mutating a retrieved pointer persists (atomicswap precedent). Counters `nextInvoiceID` / `nextReceiptID` start at 1 (0 means "none").

## 2. Invoice / escrow state machine

```
Created --Pay / PayAsAgent--> Paid --ConfirmDelivery / ClaimRelease--> Released
   |                              |  (ClaimRelease only after ReleaseAfter)
   +--CancelInvoice--> Cancelled  |
                                  +--OpenDispute--> Disputed --RuleDispute--> Disputed+ruled
                                                       |                          |
                                                       | (judge silent 7d)      +--Appeal (48h)--> Refunded
                                                       +--ResolveExpiredDispute--> Refunded
                                                                                 +--ExecuteRuling (after 48h)--> Released | Refunded
```

### 2.1 Create → Pay

`CreateInvoice(amount, memo, judge, expiryHours) int64` — caller becomes `Creator` (payee). No funds, no EOA guard (a calling realm may create an invoice payable to itself). Guards: amount positive · memo ≤ 280 chars · judge required · judge ≠ creator · expiry 1–720 h. Sets `Status="created"`, `ExpiresAt = now + expiryHours·3600`. Returns the id.

`Pay(id)` — the human path. Requires the EOA-only guard (§5) and an **exact** send envelope: `unsafe.OriginSend().AmountOf("ugnot")` must equal `Amount` — over- and under-payment both panic (`wrong amount: sent X, expected Y`); overpayment is *not* kept as a tip. Guards: invoice exists · status `created` · not expired (`now >= ExpiresAt` rejects) · payer ≠ creator · payer ≠ judge (a judge must never rule on their own payment). Effects: `Payer=caller`, `PaidAt=now`, `ReleaseAfter=now+7d`, `Status="paid"`, `escrowTotal += Amount`, appends a `Receipt` (`Agent=""`).

### 2.2 Release paths (no judge involved, no fee)

- `ConfirmDelivery(id)` — payer confirms → full `Amount` to the payee, `escrowTotal -= Amount`, `Status="released"`. Only the payer, only while `paid`.
- `ClaimRelease(id)` — payee claims after the timeout with no dispute. Only the payee, only while `paid`, only when `now >= ReleaseAfter` (PaidAt + 7 days). Same payout as `ConfirmDelivery`.
- `CancelInvoice(id)` — creator cancels before payment. Only the creator, only while `created`. No funds move. `Status="cancelled"`.

### 2.3 Dispute paths

`OpenDispute(id, reason)` — caller must be `Payer` or `Creator`, only while `paid`, reason ≤ 280 chars. `Status="disputed"`, `DisputedAt=now`. Release/refund are now blocked until the dispute resolves.

`RuleDispute(id, release bool)` — judge rules **and locks the bond**. Caller must be the fixed `Judge` (set at creation, never changeable), EOA-only guard, and the send envelope must equal the bond exactly: `bondFor(Amount) = max(Amount/10, 100_000 ugnot)`. Effects: `Ruling="release"|"refund"`, `RuledAt=now`, `AppealUntil=now+48h`, `JudgeBond=bond`, `bondTotal += bond`. **No funds move yet** — the appeal window runs first. Panics on a second ruling (`already ruled`).

`Appeal(id)` — either party rejects the ruling inside the 48 h window. Effects (money-in == money-out: Amount + Bond in, Amount + Bond out): payer receives `Amount + Bond/2` (integer division, floor); payee receives `Bond - Bond/2` (the remainder — exact even when Bond is odd); **judge receives nothing**. `escrowTotal -= Amount`, `bondTotal -= Bond`, `Status="refunded"`. This is the slash: the judge loses the entire bond.

`ExecuteRuling(id)` — anyone may execute after the appeal window closes (`now >= AppealUntil`; executing earlier panics `appeal window still open`). Fee `fee = Amount/100` (1%, integer division; 0 when Amount < 100). Release ruling: payee gets `Amount-fee`, judge gets `JudgeBond+fee`, `Status="released"`. Refund ruling: payer gets `Amount-fee`, judge gets `JudgeBond+fee`, `Status="refunded"`. Money-in == money-out: Amount + Bond in; (Amount−fee) + (Bond+fee) out.

`ResolveExpiredDispute(id)` — liveness backstop. Either party may call when `Status="disputed"`, no ruling yet, and `now >= DisputedAt + 7d`: payer refunded the full `Amount`, `escrowTotal -= Amount`, `Status="refunded"`. No bond exists yet, no fee. **This is the one addition to the brief's state machine** (the brief had no path out of `Disputed` if the judge never ruled — funds could lock forever). It changes no other transition.

## 3. Agent allowance model

Ported from Aevum Pay's ERC-8004-style registry, adapted to Gno: there is no ERC-20 allowance for native `ugnot`, so the Gno-native equivalent is **the owner sends ugnot into the realm once (`FundAgent`) and the realm itself enforces the cap**. Same guarantees (spend limit, expiry, instant revoke, on-chain receipts), no deposit/escrow confusion — agent money is a pre-funded allowance pool, escrow money is invoice money, tracked separately.

| Function | Who | Guards (all panic on violation) | Effect |
|---|---|---|---|
| `RegisterAgent(agent, name, spendLimit, expiryHours)` | anyone (becomes `Owner`) | agent required · agent ≠ owner · name 1–64 chars · limit positive · expiry 1–8760 h · not already registered · revoked record must have zero unspent funds first (`withdraw remaining funds first`) | Fresh record: `Funded=0, Spent=0, Revoked=false` |
| `FundAgent(agent, amount)` | owner only, EOA-only | agent exists · not revoked · not expired · amount positive · envelope == amount exactly · `Funded+amount <= SpendLimit` (allowance is credited **up to** the spend limit, never beyond) | `Funded += amount`, `allowanceTotal += amount` |
| `PayAsAgent(id)` | the registered agent EOA itself | EOA-only · **envelope must be empty** (`agent payment takes no new funds` — attached coins would sit unaccounted and break the invariant) · not revoked · not expired · same invoice checks as `Pay`, but against `agent.Owner` (owner ≠ creator/judge) · `Spent+Amount <= SpendLimit` · `Amount <= Funded-Spent` | `Payer=agent.Owner`, `Agent=caller`, `Spent += Amount`, `allowanceTotal -= Amount`, `escrowTotal += Amount`, receipt with `Agent=caller`. No coins leave the realm. |
| `WithdrawAgent(agent, amount)` | owner only | agent exists · amount positive · `amount <= Funded-Spent` | `Funded -= amount`, `allowanceTotal -= amount`, coins sent to owner |
| `RevokeAgent(agent)` | owner only | agent exists · not already revoked | `Revoked=true`. **Funded balance stays withdrawable** — revocation never traps the owner's money. |

A re-registration after a clean revoke (zero balance) starts fresh (`Spent=0`, `Funded=0`). An agent can never spend on an invoice whose creator or judge is its owner — the owner cannot pay themselves through their own agent, and cannot judge their own payment.

## 4. Bonded-judge dispute — the edge vs Tavern Wagers

Tavern Wagers (the toughest rival — see `../COMPETITORS.md`): stake + 10% honesty bond locked upfront, neutral-judge voting, 1% judge fee. Its weak spot, admitted in its own realm: **judges can collude** — the bond only makes lying expensive for *players*, never for judges. The judge's vote costs them nothing.

TavernPay moves the bond onto the judge:

| Invoice | Bond `max(amount/10, 0.1 GNOT)` | Fee (1%) | Judge's upside / downside |
|---|---|---|---|
| 0.05 GNOT (50,000) | 0.1 GNOT (floor binds) | 0.0005 GNOT | Bond is 2× the invoice — judging dust invoices is uneconomic, which is the point: the floor prices out spam disputes |
| 1 GNOT | 0.1 GNOT | 0.01 GNOT | One honest ruling repays 10% of the stake |
| 10 GNOT | 1 GNOT | 0.1 GNOT | A wrong ruling that gets appealed costs 1 GNOT |
| 100 GNOT | 10 GNOT | 1 GNOT | Exposure always proportional to the dispute |

Why 10%: it matches Tavern Wagers' player honesty bond (familiar to judges) while moving it onto the party whose misbehaviour the rival leaves free. Why the 0.1 GNOT floor: without it a 0.001 GNOT invoice would need a 0.0001 GNOT bond — cheaper than the gas to appeal, so the bond would deter nobody.

**Honest caveat (documented trade-off, v1 scope):** an appeal is free to file, so a spiteful loser can appeal a *correct* ruling and still slash the judge. The bond deters judge misbehaviour, not appellant spite. A follow-up (appeal bond, forfeited if the ruling stands) is future work, not v1 scope.

The judge is also paid **only when a ruling executes unappealed** — a judge who never rules earns nothing and (via `ResolveExpiredDispute`) the payer is still refunded. There is no path where the judge profits from silence or from a ruling both parties reject.

## 5. Security notes

- **EOA-only guard.** Every function that reads the send envelope (`Pay`, `PayAsAgent`, `FundAgent`, `RuleDispute`) requires `cur.Previous().IsUserCall()` first — true only when the caller's pkgPath is empty, i.e. a direct EOA `maketx call`. This excludes realms and `maketx run` ephemeral realms, which could pre-consume the envelope (TOCTOU/phishing). Pattern copied from `examples/gno.land/r/demo/defi/atomicswap` + `disperse`.
  - *Doc/code note (resolved 30 Nov 2026):* `DESIGN-tavernpay.md` §3 used to list `runtime.AssertOriginCall()` for `Pay`/`RuleDispute`. The realm code deliberately does **not** call it: it passes in minimal probes but panics (`invalid non-origin call`) inside the realm's own `gno test` suite — including a test run in isolation — because its verdict depends on test-runner frame internals. The `IsUserCall` check already excludes every non-EOA caller, and the realm has no exported function aliases (the other case `AssertOriginCall` protects). §3 now matches the code — `IsUserCall()` is the guard.
- **Exact-amount pays.** `Pay`/`FundAgent`/`RuleDispute` all verify the envelope equals the required amount exactly. Overpayment is rejected, never kept.
- **No owner backdoor.** There is no admin/owner role, no pause, no upgrade function, no way for the deployer (or anyone) to move funds except through the state machine's own transitions. The deployer `alice` has no special powers after deployment — and under the inert policy only the original submitter may even *replace* the parked bytes, which is a submission rule, not a funds rule.
- **No reentrancy surface.** All payouts go through one helper, `sendFromRealm(cur, to, amount)` (`banker.NewBanker(banker.BankerTypeRealmSend, cur)` + `SendCoins`), and every state transition updates the counters *before* coins move (checks-effects-interactions in Gno form). Gno realms have no cross-realm reentrancy in the EVM sense, but the ordering is kept anyway.
- **Render safety.** `Render(path)` input is attacker-controlled; memo / name / reason go through `sanitize.InlineText`. Never pass a path segment to `GetCoin`.
- **Direct `MsgSend` caveat.** A direct bank transfer to the realm address bypasses every realm function and would add unaccounted funds (the solvency invariant would then fail). This is inherent to Gno realms, same for Tavern Wagers; tests never do it and production flows never need it. Only realm-mediated flows are counted.
- **Read-only getters are non-crossing** (`GetInvoice`, `GetAgent`, `GetReceipt`, `ListInvoices`, `ListAgents`, `ListReceipts`, `GetStats`, `GetEscrowBalance`) — callable via `vm/qeval_json` with no wallet. **Frontend warning:** `qeval_json` returns Amino JSON, not plain JSON — structs arrive as `{"T": …, "V": {"Fields": […]}}` with int64s as base64 little-endian. The frontend decodes with the vendored `@gnojs/amino` primitives (`decodeN` for the base64 little-endian N-fields); the library's own `decodeTypedValue` → StateNode path drops address values, so `src/lib/gno.ts` walks the raw TypedValue positionally (DESIGN §1 field order) and reads addresses directly — verified against live `gnodev` captures (DESIGN §3.4).

## 6. Invariants — and how tests assert them

Asserted in `gno test` (16/16 pass) after (nearly) every state-changing step; see `realm/tavernpay_test.gno` header for the delta-based assertion pattern (the test clock is fixed at `2009-02-13T23:31:30Z`; `testing.SetContext` with a moved `Time` time-travels for the timeout tests).

| # | Invariant | How it is asserted |
|---|---|---|
| 1 | **Solvency:** realm `ugnot` balance == `escrowTotal + allowanceTotal + bondTotal` at all times | After (nearly) every step, per-test delta check of the three totals against the realm balance (via `testing.IssueCoins` + readonly banker). Proven live locally too: `RealmBalance 1,100,000 = 1,000,000 + 0 + 100,000` |
| 2 | **Money-in == money-out** on every settlement path | Release, refund, ruling execution, appeal slash, agent withdraw — each tested by asserting the three totals *and* the two parties' balances before/after (incl. the odd-bond appeal split: payer `Amount + Bond/2`, payee `Bond − Bond/2`) |
| 3 | **Spend limits never exceeded** | `Spent <= SpendLimit` and `Spent <= Funded` after every agent payment; over-limit and over-allowance payments panic (`spend limit exceeded`, `insufficient allowance`) |
| 4 | **Expired / revoked agents cannot pay** | Time-travel past agent expiry → `agent expired`; revoke → `agent revoked` |
| 5 | **Expired invoices cannot be paid; double-pay rejected; wrong amount rejected** | Time-travel past `ExpiresAt` → `invoice expired`; second `Pay` → `invoice not payable`; wrong `-send` → `wrong amount: sent X, expected Y` (both directions) |

Timeout paths that the local chain cannot time-travel through in a live loop (`ClaimRelease` +7d, `ExecuteRuling` +48h, `ResolveExpiredDispute` +7d, expired-invoice pay, expired-agent pay) are asserted in `gno test` via time-travel (`TestClaimRelease`, `TestDisputeReleaseRuling`, `TestDisputeRefundRuling`, `TestExpiredDisputeRefund`, `TestPayRejects`, `TestAgentExpiryWithdrawReregister`). On testnet they become verifiable for real once 48 h / 7 d pass after the dispute/payment — the demo script schedules them as follow-up shoots, not same-day scenes.

## 7. Gas / deposit numbers (measured, real)

| Item | Number | Source |
|---|---|---|
| Deploy tx gas used | **38,346,702** | Onyx, height 1523944 |
| Deploy fee charged | 200,000 ugnot | Onyx, height 1523944 |
| Max-deposit ceiling (declared) | 3,500,000 ugnot | `-max-deposit` in the deploy tx |
| Expected storage deposit at enable time | ≈ 2,803,000 ugnot (28,030 B × 100 ugnot/B) | Measured from `deploy/` bytes |
| Deploy package size | 28,030 B (`tavernpay.gno` 22,863 + `render.gno` 5,167 + `gnomod.toml` 85) | `deploy/` |
| Realm call gas (local `gnodev`) | **4.3M–9.1M** (`PayAsAgent` highest, 9.1M) | `realm/LOCAL-VERIFY.md` |
| Recommended `-gas-wanted` for calls | **10,000,000** (fee 10,000 ugnot locally) | First `CreateInvoice` at 2M failed out-of-gas (used 4,917,331) |
| Failed deploy attempt 1 (sim) | 86,526,938 gas — test file shipped in the tx (`addpkg` reads the pkgdir unfiltered) | `DEPLOY.md` §2 — fixed by prod-only `deploy/` |

> The frontend's `GAS_WANTED = 2,000,000` default (`web/src/lib/config.ts`) is **too low for live realm calls** and must be raised (to 10,000,000) before the live flip — see `REPO-CHECKLIST.md`.

## 8. Render() (`render.gno`)

- `""` (home): `# 🍺 TavernPay` + one-line pitch + `GetStats()` table (invoices by status, escrow / allowance / bond totals, live realm balance) + latest 10 invoices (id, creator→payer, amount in GNOT, status, expiry) + agent count.
- `"invoice/<id>"`: full invoice detail (all fields, human-readable GNOT amounts, countdown text from stored Unix times).
- `"agents"`: agent list (name, owner, limit/spent/funded, expiry, revoked).
- `"receipts"`: latest 10 receipts.
- Unknown path → `404` short text. Amounts formatted as `X.XXXXXX GNOT` (ugnot/1e6).

## 9. What is deliberately NOT in v1

- **No pure package** (`p/…/tavernpay`): the types are realm-specific (they embed escrow/bond behaviour, not reusable primitives); a package costs a second `addpkg` + a second deploy to keep in sync + an import the realm must resolve at deploy time — real schedule risk against an 18 Dec deadline. If time remains after frontend + video, a thin types package can be split out without changing the realm API.
- **No appeal bond** (see §4 caveat) — future work.
- **No oracle / price feed** — the realm never needs the real world; delivery and disputes are party/judge-reported, exactly like Tavern Wagers' admitted oracle limitation. The bonded judge is the mitigation, not an oracle.
