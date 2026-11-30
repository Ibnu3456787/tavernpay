# DESIGN — TavernPay realm (Gnome Tavern Hackathon)

- **Realm path (locked):** `gno.land/r/g12anqc5cfe65ekt6mxne4fae27j6g9j89at7kzd/tavernpay`
- **Package name:** `tavernpay` · **Denom:** `ugnot` (1 GNOT = 1,000,000 ugnot)
- **Deployer:** `alice` (`g12anqc5cfe65ekt6mxne4fae27j6g9j89at7kzd`)
- **Port of:** Aevum Pay invoice + agent-registry design (`~/workspace/qday-aevum/DESIGN.md`
  §3.1) — Solidity → Gno. Only the language changes; the escrow/dispute layer is new
  (Aevum Pay had no escrow — payment went straight to the merchant).
- **Status:** spec — implemented in `../realm/tavernpay.gno` / `../realm/render.gno`,
  tests in `../realm/tavernpay_test.gno`. The frontend agent reads this file as the contract.
- **Location note:** this doc lives in `tavernpay/docs/`, NOT in `tavernpay/realm/` —
  the gno toolchain rejects this filename inside a package dir
  (`invalid mempackage: invalid file name "DESIGN-tavernpay.md"` breaks
  `gno test` and `gno lint` — verified: even an empty file with this name
  fails, while all-caps `LOCAL-VERIFY.md` passes). Single source of truth is
  this file.

## 0. Verified stdlib facts (checked against `gno-src` v1.8.0 — do NOT re-guess)

| Assumed API | Reality in source | Consequence |
|---|---|---|
| `std.GetOrigSend` | **Does not exist.** Payment envelope is `chain/runtime/unsafe.OriginSend() chain.Coins` (`gnovm/stdlibs/chain/runtime/unsafe/unsafe.gno`). | Verify sends with `unsafe.OriginSend().AmountOf("ugnot")`. |
| Caller guard for paid calls | `cur.Previous().IsUserCall()` — **not** `IsUser()` (`docs/resources/effective-gno.md`, `gno-src/AGENTS.md`). `IsUser()` also accepts `maketx run` ephemeral realms, which can pre-consume the envelope (TOCTOU/phishing). `IsUserCall()` is true only when the caller's pkgPath is empty, i.e. a direct EOA `maketx call` — verified in `frame.gno:105-107`. | Every function that reads `OriginSend` requires `cur.Previous().IsUserCall()` first. Pattern copied from `examples/gno.land/r/demo/defi/atomicswap` + `disperse`. `runtime.AssertOriginCall()` deliberately NOT used: it passes in minimal probes but panics (`invalid non-origin call`) inside this realm's own `gno test` suite — including a test run in isolation — because its verdict depends on test-runner frame internals (`Frames[0].LastPackage`, call-boundary count). The `IsUserCall` check already excludes every non-EOA caller, and the realm has no exported function aliases (the other case `AssertOriginCall` protects). |
| Moving realm-held coins | `banker.NewBanker(banker.BankerTypeRealmSend, cur)` + `SendCoins(realmAddr, to, coins)`; read with `banker.NewReadonlyBanker().GetCoin(addr, "ugnot")` — **never** `GetCoins` on a caller-supplied address (AGENTS.md: cost set by third party). | All payouts go through one helper `sendFromRealm(cur, to, amount)`. |
| Clock: height or time? | **Time.** `time.Now()` is block time and is the established deadline primitive: atomicswap HTLC uses `time.Now().Add(7*24*time.Hour)` + `time.Time` timelocks. `chain/runtime.ChainHeight()` exists but a height→seconds mapping is chain-specific and fragile. | **All deadlines are Unix seconds (`int64`) from `time.Now().Unix()`.** |
| Storage | `gno.land/p/nt/avl/v0` `avl.Tree`: `Set(string, any)`, `Get(string) any`, `Size()`, `ReverseIterateByOffset(...)`. Values stored as `*Struct` pointers; mutating a retrieved pointer persists (atomicswap `Swap` precedent). | Invoices/agents/receipts live in three `avl.Tree`s, keyed by string id / address string. |
| Tests | `testing.SetRealm(testing.NewUserRealm(addr))` sets the caller; `testing.SetOriginSend(coins)` sets the envelope; `testing.IssueCoins(pkgAddr, coins)` funds the realm balance in tests (envelope alone does NOT credit the test balance); `testing.SetContext` with a moved `Time` time-travels; `testutils.TestAddress("name")` gives deterministic addresses; `uassert.AbortsWithMessage(t, cur, msg, func)` asserts panics. Test clock is fixed at `2009-02-13T23:31:30Z`. | Tests follow the atomicswap test file verbatim in structure. |
| Render safety | `Render(path)` input is attacker-controlled; user strings must go through `gno.land/p/nt/markdown/sanitize/v0`.InlineText. Never pass a path segment to `GetCoin`. | Memo / name / reason are sanitized in `Render()`. |

## 1. Types (all fields exported — `qeval_json` serializes them as-is)

```go
type Invoice struct {
    ID          int64
    Creator     address // payee; set at creation
    Payer       address // "" until paid
    Agent       address // "" if paid by a human
    Amount      int64   // ugnot, exact amount required at Pay
    Memo        string
    Judge       address // fixed at creation, never changeable
    Status      string  // created|paid|disputed|released|refunded|cancelled
    Ruling      string  // ""|release|refund (set by RuleDispute)
    Reason      string  // dispute reason, "" if none
    CreatedAt   int64   // unix
    ExpiresAt   int64   // unix; Pay rejected at/after this
    PaidAt      int64   // unix, 0 if unpaid
    ReleaseAfter int64  // unix = PaidAt + ReleaseTimeout, 0 if unpaid
    DisputedAt  int64   // unix, 0 if never disputed
    RuledAt     int64   // unix, 0 if never ruled
    AppealUntil int64   // unix, 0 if never ruled
    JudgeBond   int64   // ugnot locked by judge, 0 if none
}

type Agent struct {
    Agent      address // the agent's own signing address
    Owner      address // who registered + funded it
    Name       string
    SpendLimit int64 // hard cap on lifetime spend (ugnot)
    Funded     int64 // currently funded pool = funded-in minus withdrawn (NOT lifetime)
    Spent      int64 // lifetime spent via PayAsAgent
    Expiry     int64 // unix; agent cannot pay at/after this
    Revoked    bool
    CreatedAt  int64 // unix
}

type Receipt struct {
    ID        int64
    InvoiceID int64
    Payer     address // owner if agent-paid, else the human payer
    Agent     address // "" if human-paid
    Amount    int64
    PaidAt    int64 // unix
}

type Stats struct {
    InvoiceCount   int64
    PaidCount      int64 // currently Paid (escrowed)
    DisputedCount  int64
    ReleasedCount  int64
    RefundedCount  int64
    CancelledCount int64
    EscrowTotal    int64 // ugnot locked in Paid+Disputed invoices
    AllowanceTotal int64 // ugnot in agent pools (sum Funded-Spent)
    BondTotal      int64 // ugnot in locked judge bonds
    RealmBalance   int64 // actual ugnot balance of the realm address
    AgentCount     int64
    ReceiptCount   int64
}
```

State vars: `invoices, agents, receipts avl.Tree`; `nextInvoiceID, nextReceiptID int64`
(start at 1; 0 means "none"); `escrowTotal, allowanceTotal, bondTotal int64`.

## 2. Constants

| Name | Value | Why |
|---|---|---|
| `Denom` | `"ugnot"` | native gas/fee denom |
| `ReleaseTimeout` | 7 days | payee auto-claim window after payment; payer must dispute inside it |
| `AppealWindow` | 48 hours | after a ruling, either party may appeal |
| `DisputeRuleTimeout` | 7 days | judge must rule within 7d of dispute, else either party may force a full refund (liveness — see §5 deviation note) |
| `MinJudgeBond` | 100,000 ugnot (0.1 GNOT) | bond floor — see §4 |
| `JudgeFeeDivisor` | 100 (fee = amount/100, i.e. 1%) | judge paid only when a ruling executes unappealed |
| `MaxMemoLen` / `MaxReasonLen` | 280 chars | same as a post; keeps state small |
| `MaxNameLen` | 64 chars | agent name |
| `MaxInvoiceExpiryHours` | 720 (30 days) | invoice must be payable within a month |
| `MaxAgentExpiryHours` | 8760 (1 year) | agent registration horizon |

## 3. Public functions (all state-changing ones are crossing: first param `cur realm`)

Errors are panics with the message shown (Gno convention; `gno test` asserts them
with `uassert.AbortsWithMessage`).

### 3.1 Invoices + escrow

**`CreateInvoice(cur realm, amount int64, memo string, judge address, expiryHours int64) int64`**
- Caller (`cur.Previous().Address()`) becomes `Creator` = payee. No funds, no
  `IsUserCall` requirement (a calling realm may create an invoice payable to itself).
- Panics: `amount must be positive` · `memo too long` · `judge address required` ·
  `judge cannot be the creator` · `expiryHours out of range (1..720)`.
- Sets `Status="created"`, `ExpiresAt = now + expiryHours*3600`. Returns the new id.

**`Pay(cur realm, id int64)`**
- Requires `cur.Previous().IsUserCall()` only. (`runtime.AssertOriginCall()` is
  deliberately NOT called — see §0: it panics inside the realm's own
  `gno test` suite because its verdict depends on test-runner frame internals;
  `IsUserCall()` already excludes every non-EOA caller, and the realm has no
  exported function aliases.)
- Verifies the send envelope: `unsafe.OriginSend().AmountOf("ugnot")` must equal
  `Amount` exactly — panics `wrong amount: sent X, invoice Y` (over/underpayment both
  rejected; overpayment is NOT kept as a tip). The envelope is credited to the realm
  by the chain, so the funds are now escrowed.
- Panics: `invoice not found` · `invoice not payable` (status != created) ·
  `invoice expired` (now >= ExpiresAt) · `payer cannot be the creator` ·
  `payer cannot be the judge` (a judge must never rule on their own payment).
- Effects: `Payer=caller`, `PaidAt=now`, `ReleaseAfter=now+ReleaseTimeout`,
  `Status="paid"`, `escrowTotal += Amount`. Appends a `Receipt` (Agent="").

**`PayAsAgent(cur realm, id int64)`**
- Caller must be a registered agent address: look up `agents[caller]`.
- Requires `cur.Previous().IsUserCall()` (only the agent EOA itself can spend its
  allowance — a middle realm cannot spend it for them) and `unsafe.OriginSend()`
  is empty — panics `agent payment takes no new funds` (any attached send would sit
  unaccounted and break the §6 invariant).
- Panics: `agent not registered` · `agent revoked` · `agent expired` ·
  `spend limit exceeded` (Spent+Amount > SpendLimit) · `insufficient allowance`
  (Amount > Funded-Spent) · same invoice checks as `Pay` (not found / not payable /
  expired / owner cannot be creator / owner cannot be judge).
- Effects: `Payer=agent.Owner`, `Agent=caller`, `PaidAt/ReleaseAfter` as in `Pay`,
  `Status="paid"`, `agent.Spent += Amount`, `escrowTotal += Amount`,
  `allowanceTotal -= Amount` (funds move allowance pool → escrow pool; no coins leave
  the realm). Appends a `Receipt` with `Agent=caller`.

**`ConfirmDelivery(cur realm, id int64)`** — payer confirms delivery → immediate release.
- Panics: `invoice not found` · `invoice not paid` (status != paid) ·
  `only the payer can confirm delivery`.
- Effects: `sendFromRealm(payee, Amount)` (full amount, NO fee — no judge involved),
  `escrowTotal -= Amount`, `Status="released"`.

**`ClaimRelease(cur realm, id int64)`** — payee claims after timeout with no dispute.
- Panics: `invoice not found` · `invoice not paid` · `only the payee can claim release` ·
  `release timeout not reached`.
- Effects: same payout as `ConfirmDelivery`, `Status="released"`.

**`CancelInvoice(cur realm, id int64)`** — creator cancels before payment.
- Panics: `invoice not found` · `only the creator can cancel` ·
  `only an unpaid invoice can be cancelled`. No funds move. `Status="cancelled"`.

### 3.2 Dispute + bonded judge (the edge vs Tavern Wagers)

Tavern Wagers' judges can collude at zero cost (their 10% bond only makes lying
expensive for *players*). Here the **judge** stakes the bond, so a wrong ruling the
parties reject costs the judge real money.

**`OpenDispute(cur realm, id int64, reason string)`**
- Caller must be `Payer` or `Creator`. Panics: `invoice not found` ·
  `invoice not paid` · `only a party to the invoice can dispute` · `reason too long`.
- Effects: `Status="disputed"`, `DisputedAt=now`, `Reason=reason`. (Release/refund are
  now blocked until the dispute resolves.)

**`RuleDispute(cur realm, id int64, release bool)`** — judge rules AND locks the bond.
- Requires `cur.Previous().IsUserCall()` only; caller must
  be `Judge`. (`runtime.AssertOriginCall()` is deliberately NOT called — same
  reason as `Pay`, see §0.) Bond: `bondFor(Amount)` = `max(Amount/10, MinJudgeBond)`, verified
  against the envelope: `unsafe.OriginSend().AmountOf("ugnot")` must equal the bond
  exactly — panics `wrong bond: sent X, required Y`.
- Panics: `invoice not found` · `invoice not disputed` · `only the judge can rule` ·
  `already ruled`.
- Effects: `Ruling="release"|"refund"`, `RuledAt=now`, `AppealUntil=now+AppealWindow`,
  `JudgeBond=bond`, `bondTotal += bond`. Funds do NOT move yet (appeal window runs).

**`Appeal(cur realm, id int64)`** — either party rejects the ruling inside the window.
- Panics: `invoice not found` · `invoice not disputed` · `no ruling to appeal` ·
  `appeal window closed` · `only a party to the invoice can appeal`.
- Effects (money-in == money-out: Amount + Bond in; Amount + Bond out):
  payer receives `Amount + Bond/2` (integer division, floor); payee receives
  `Bond - Bond/2` (the remainder — exact even when Bond is odd); judge receives
  nothing. `escrowTotal -= Amount`, `bondTotal -= Bond`, `Status="refunded"`.

**`ExecuteRuling(cur realm, id int64)`** — anyone may execute after the appeal window.
- Panics: `invoice not found` · `invoice not disputed` · `no ruling to execute` ·
  `appeal window still open`.
- Fee `fee = Amount/100` (1%, integer division; 0 when Amount < 100).
- If `Ruling="release"`: payee receives `Amount-fee`, judge receives `JudgeBond+fee`,
  `Status="released"`. If `"refund"`: payer receives `Amount-fee`, judge receives
  `JudgeBond+fee`, `Status="refunded"`. `escrowTotal -= Amount`, `bondTotal -= JudgeBond`.
- Money-in == money-out: Amount + Bond in; (Amount-fee) + (Bond+fee) out.

**`ResolveExpiredDispute(cur realm, id int64)`** — liveness backstop (see §5).
- Either party may call when `Status="disputed"`, no ruling, and
  `now >= DisputedAt + DisputeRuleTimeout`: payer refunded the full `Amount`,
  `escrowTotal -= Amount`, `Status="refunded"`. No bond exists yet, no fee.

### 3.3 Agent registry (ERC-8004-style, Aevum pattern ported to Gno)

Aevum Pay used ERC-20 `approve` + `transferFrom(owner, merchant, amount)` with the
contract as spender — the allowance lived in the token contract. Gno has no ERC-20
allowance for native `ugnot`, so the Gno-native equivalent is: **the owner sends
ugnot into the realm once (`FundAgent`) and the realm itself enforces the cap.**
Same guarantees (spend limit, expiry, instant revoke, on-chain receipts), no
deposit/escrow confusion: agent money is a pre-funded allowance pool, escrow money
is invoice money — tracked separately in `allowanceTotal` vs `escrowTotal`.

**`RegisterAgent(cur realm, agent address, name string, spendLimit int64, expiryHours int64)`**
- Caller becomes `Owner`. Panics: `agent address required` · `agent cannot be the owner` ·
  `name required` / `name too long` · `spend limit must be positive` ·
  `expiryHours out of range (1..8760)` · `agent already registered` (an active record
  exists for this address) · `withdraw remaining funds first` (a revoked record with
  unspent funds exists — re-registering must not orphan or merge balances).
- A re-registration after a clean revoke (zero balance) starts fresh: `Spent=0`,
  `Funded=0`, `Revoked=false`.

**`FundAgent(cur realm, agent address, amount int64)`**
- Requires `cur.Previous().IsUserCall()`; caller must be the agent's `Owner`.
  Envelope check: `unsafe.OriginSend().AmountOf("ugnot")` must equal `amount`
  exactly — panics `wrong amount: sent X, expected Y`.
- Panics: `agent not found` · `only the owner can fund` · `agent revoked` ·
  `agent expired` · `amount must be positive` · `funding exceeds spend limit`
  (`Funded+amount > SpendLimit` — the allowance is credited **up to** the spend
  limit, never beyond).
- Effects: `Funded += amount`, `allowanceTotal += amount`.

**`WithdrawAgent(cur realm, agent address, amount int64)`** — owner takes back unspent funds.
- Caller must be `Owner`. Panics: `agent not found` · `only the owner can withdraw` ·
  `amount must be positive` · `insufficient unspent funds` (amount > Funded-Spent).
- Effects: `Funded -= amount`, `allowanceTotal -= amount`,
  `sendFromRealm(owner, amount)`.

**`RevokeAgent(cur realm, agent address)`** — owner revokes instantly.
- Panics: `agent not found` · `only the owner can revoke` · `agent already revoked`.
- Effects: `Revoked=true`. (Funded balance stays withdrawable via `WithdrawAgent`;
  revocation never traps the owner's money.)

### 3.4 Read-only getters (non-crossing — callable via `vm/qeval_json`, no wallet)

- `GetInvoice(id int64) Invoice` — panics `invoice not found`. Returns a value copy.
- `GetAgent(agent address) Agent` — panics `agent not found`.
- `GetReceipt(id int64) Receipt` — panics `receipt not found`.
- `ListInvoices(limit int) []Invoice` — latest-first (highest id first), at most
  `limit` (clamped 1..100, default 20 when limit <= 0).
- `ListAgents(limit int) []Agent` — same clamping; order is tree order (address key).
- `ListReceipts(limit int) []Receipt` — latest-first.
- `GetStats() Stats` — counts + the three totals + live `RealmBalance` via a
  readonly banker (`GetCoin(realmAddr, "ugnot")`).
- `GetEscrowBalance() int64` — `RealmBalance` convenience for the frontend header.

`qeval_json` shapes — CORRECTED 30 Nov ~19:30 WIB from live `gnodev` evidence
(`LOCAL-VERIFY.md`): `vm/qeval_json` does **NOT** return plain JSON. It returns
**Amino JSON**: structs arrive as `{"T": {"@type": "/gno.StructValue"}, "V":
{"Fields": [...]}}` with each int64 as base64 little-endian (`"CAAAAAAAAAA="`
= 8, `"QEIPAAAAAAA="` = 1,000,000), zero int64 fields present but without an
`"N"` value, addresses as `g1…` strings, and a stored struct (e.g.
`GetInvoice`) as a `RefValue` with an `ObjectID` that must be resolved
(`vm/qobject_json` / the decoder). **The frontend MUST decode with
`@gnojs/amino`** (STACK.md §7) — do not parse the wire shape by hand. The
shapes below are the LOGICAL shapes after decoding (field order = struct
field order):

```
GetInvoice(1)  -> {"ID":1,"Creator":"g1…","Payer":"g1…","Agent":"","Amount":1000000,
                   "Memo":"…","Judge":"g1…","Status":"paid","Ruling":"","Reason":"",
                   "CreatedAt":1796040572,"ExpiresAt":1796126972,"PaidAt":1796040600,
                   "ReleaseAfter":1796645400,"DisputedAt":0,"RuledAt":0,"AppealUntil":0,
                   "JudgeBond":0}
GetStats()     -> {"InvoiceCount":8,"PaidCount":0,"DisputedCount":1,"ReleasedCount":2,
                   "RefundedCount":1,"CancelledCount":1,"EscrowTotal":1000000,
                   "AllowanceTotal":0,"BondTotal":100000,"RealmBalance":1100000,
                   "AgentCount":1,"ReceiptCount":4}   // ^ live values from local verify
ListInvoices(20) -> [{"ID":8,…},{"ID":7,…},…]   (latest first)
```

Verified live: `GetStats()` via `qeval_json` decoded to exactly the values
above (InvoiceCount 8, EscrowTotal 1,000,000, BondTotal 100,000,
RealmBalance 1,100,000 = escrow + allowance + bond — the solvency invariant,
live). `vm/qeval` (text form) returns the struct in readable
`(struct{(1 int64),("g1…" .uverse.address),…} pkg.Invoice)` form and is the
quick check; `qeval_json` + `@gnojs/amino` is the frontend path.

## 4. Judge-bond numbers — are they sensible? (yes, with one honest caveat)

`bondFor(amount) = max(amount/10, 100_000 ugnot)`; judge fee on an executed ruling =
1% of the invoice amount.

| Invoice | Bond (10%) | Fee (1%) | Judge's upside/downside |
|---|---|---|---|
| 0.05 GNOT (50,000) | 0.1 GNOT (floor binds) | 0.0005 GNOT | Bond is 2× the invoice — judging dust invoices is uneconomic, which is the point: the floor prices out spam disputes, not real ones. |
| 1 GNOT | 0.1 GNOT | 0.01 GNOT | Fee is 10% of the bond — one honest ruling repays 10% of the stake. |
| 10 GNOT | 1 GNOT | 0.1 GNOT | Bond is real money; a judge who rules wrongly and gets appealed loses 1 GNOT. |
| 100 GNOT | 10 GNOT | 1 GNOT | Scales linearly; the judge's exposure is always proportional to the dispute. |

Why 10%: it matches Tavern Wagers' player honesty bond (familiar to judges) while
moving the bond onto the judge — the party whose misbehaviour the rival leaves
free. Why a 0.1 GNOT floor: without it a 0.001 GNOT invoice would need a 0.0001
GNOT bond — cheaper than the gas to appeal, so the bond would deter nobody.
**Honest caveat:** an appeal is free to file, so a spiteful loser can appeal a
*correct* ruling and still slash the judge. The bond deters judge misbehaviour,
not appellant spite. That is the documented trade-off of this simple rule; a
follow-up (appeal bond, forfeited if the ruling stands) is future work, not v1
scope — the task locks the simple rule and v1 implements it exactly.

## 5. State machine (locked)

```
Created --Pay/PayAsAgent--> Paid --ConfirmDelivery / ClaimRelease--> Released
   |                           |  (ClaimRelease only after ReleaseAfter)
   +--CancelInvoice--> Cancelled
                               |
                               +--OpenDispute--> Disputed --RuleDispute--> Disputed+ruled
                                                    |                         |
                                                    | (judge silent 7d)     +--Appeal (48h)--> Refunded
                                                    +--ResolveExpiredDispute--> Refunded
                                                                              +--ExecuteRuling (after 48h)--> Released | Refunded
```

**Deviation / addition vs the brief, justified:** the brief's machine had no path out
of `Disputed` if the judge never rules. `ResolveExpiredDispute` (7-day judge
silence → full refund to payer) is added so funds can never lock forever. It
changes no other transition and is the only addition. Everything else is exactly
as specified.

## 6. Invariants (asserted in `gno test` after every state-changing step)

1. **Solvency:** realm `ugnot` balance == `escrowTotal + allowanceTotal + bondTotal`
   at all times. (Caveat: this holds for all realm-mediated flows. A direct bank
   `MsgSend` to the realm address bypasses every realm function and would add
   unaccounted funds — inherent to Gno realms, same for Tavern Wagers; tests never
   do it and production flows never need it.)
2. **Money-in == money-out on every settlement path:** release, refund, ruling
   execution, appeal slash, agent withdraw — each tested by asserting the three
   totals and the two parties' balances before/after.
3. **Spend limits never exceeded:** `Spent <= SpendLimit` and `Spent <= Funded`
   after every agent payment; over-limit / over-allowance payments panic.
4. **Expired agents cannot pay; revoked agents cannot pay.**
5. **Expired invoices cannot be paid; double-pay rejected; wrong amount rejected**
   (both under- and over-payment).

## 7. Render() plan (`render.gno`)

- `""` (home): `# 🍺 TavernPay` + one-line pitch + `GetStats()` table (invoices by
  status, escrow / allowance / bond totals, live realm balance) + latest 10 invoices
  (id, creator→payer, amount in GNOT, status, expiry) + agent count.
- `"invoice/<id>"`: full invoice detail (all fields, human-readable GNOT amounts,
  countdown text derived from stored Unix times).
- `"agents"`: agent list (name, owner, limit/spent/funded, expiry, revoked).
- `"receipts"`: latest 10 receipts.
- Unknown path → `404` short text. All user strings (memo, name, reason) through
  `sanitize.InlineText`. Amounts formatted as `X.XXXXXX GNOT` (ugnot/1e6).

## 8. Pure package? — NO (decision, with reasons)

No `p/…/tavernpay` package in v1. The shared-types argument is real (TabTally got
judge credit for it), but: (a) the types are realm-specific — they embed realm
behaviour (escrow pools, judge bonds), not reusable primitives; (b) a package costs
a second `addpkg`, a second deploy to keep in sync, and an import the realm must
resolve at deploy time — real schedule risk against a 18 Dec deadline with a
still-unfunded deployer; (c) our edge over Tavern Wagers is the second mechanism
(agent payments) + the bonded judge, not a library. If time remains after the
frontend + video, a thin types package can be split out without changing the realm
API. The realm is fully self-contained either way.

## 9. Deploy (for the parent — DO NOT run until alice is funded)

Exact command (see `LOCAL-VERIFY.md` for the local proof run first):

```sh
export PATH="$HOME/go/bin:$HOME/.local/go/bin:$PATH"
printf 'devpass123\n' | ./gnokey-retry.sh maketx addpkg \
  -pkgpath "gno.land/r/g12anqc5cfe65ekt6mxne4fae27j6g9j89at7kzd/tavernpay" \
  -pkgdir ~/workspace/gnome-tavern/tavernpay/realm \
  -gas-fee 5000ugnot -gas-wanted 5000000 \
  -chainid onyx-1 -remote https://rpc.onyx.testnets.gno.land:443 \
  -insecure-password-stdin alice
```

Gas/deposit estimate is measured from the built files and recorded in
`LOCAL-VERIFY.md` before any testnet attempt. `gnokey-retry.sh` retries on
`context deadline exceeded` (RPC-UNBLOCK.md).
