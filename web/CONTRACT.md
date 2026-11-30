# TavernPay — realm ↔ frontend contract (FINAL)

**Status:** FINAL — reconciled 30 Nov 2026 ~19:xx WIB with the landed realm
(`realm/tavernpay.gno`, authoritative) and `docs/DESIGN-tavernpay.md` §1–§3.
`src/lib/gno.ts` + `src/lib/adena.ts` + `src/lib/demo-cli.ts` + `src/lib/types.ts`
were all updated together to this contract; the four must always agree.
(The pre-design DRAFT of this file is superseded — the realm kept none of its
proposed names.)

## Realm

- Path: `gno.land/r/g12anqc5cfe65ekt6mxne4fae27j6g9j89at7kzd/tavernpay`
- Chain: Onyx testnet (`onyx-1`), RPC `https://rpc.onyx.testnets.gno.land:443`
- Currency: ugnot (1 GNOT = 1,000,000 ugnot). Amounts cross the wire as
  **decimal strings** (u64-safe in JSON).

## Wire format (Amino JSON)

Reads go through `vm/qeval_json` (server-side only). The response is
`result.response.ResponseBase.Data` = base64(EvalJSONResult JSON); `results[0]`
is an AminoTypedValue. **Struct fields arrive positionally, in declaration
order (DESIGN §1) — no field names on the wire.** int64 fields are base64
little-endian N-fields and decode to decimal strings. Stored structs arrive
as RefValue (ObjectID) and are resolved with `vm/qobject_json`. Decoding is
done by `src/lib/gno.ts` (`aminoPlain`, using vendored `@gnojs/amino`
`decodeN`); see DESIGN §3.4.

The JSON shapes below are the **frontend types after mapping** in `gno.ts`,
not the wire shapes. Two fields are always `null` live: `releasedAt` and
`txHash` — the realm does not store a release timestamp or a tx hash.
`status: "Expired"` is derived in the mapper (realm status stays `"created"`
past expiry; the realm has no expired status).

## Read functions (called via `vm/qeval_json`, server-side only)

| Function | Returns (mapped) | Notes |
|---|---|---|
| `GetStats()` | dashboard snapshot | 12 int64 fields (DESIGN §1); `EscrowTotal` is the locked-in-escrow figure |
| `ListInvoices(limit)` | `Invoice[]` | limit clamped 1..100, default 20; **newest first** |
| `GetInvoice(id)` | `Invoice \| null` | panics (→ null) when the id does not exist; RefValue → resolved via `qobject_json`. A live missing id returns `{source: "live", data: null}` (detail + receipt pages show "not found") — mock is used only when the chain itself is unreachable, proven by a `GetStats()` liveness probe in `getInvoice()` |
| `ListAgents(limit)` | `Agent[]` | newest first |
| `ListReceipts(limit)` | `ActivityEvent[]` | newest first; **payments only** — the realm keeps no event log, so there is no `ListActivity()` and no InvoiceCreated / Disputed / Released / Cancelled events live (the mock feed is richer) |
| `GetAgent(addr)` | `Agent \| null` | panics (→ null) when unregistered; RefValue → resolved via `qobject_json` |
| `GetEscrowBalance()` | `int64` (ugnot, decimal string) | the realm's **whole** ugnot balance (escrow + agent allowances + judge bonds) — a header convenience, NOT the escrow-only total. The frontend does **not** use it for `EscrowSummary`; see below |

### Invoice (frontend type, after mapping)

```json
{
  "id": 7,
  "payee": "g1…",
  "payer": "g1… | null",
  "amountUgnot": "8500000",
  "memo": "Barrel of ember ale — Winterfest order, 2 kegs",
  "status": "Created | Paid | Released | Refunded | Disputed | Expired | Cancelled",
  "createdAt": 1796000000,
  "expiresAt": 1796100000,
  "judge": "g1…",
  "paidAt": null,
  "releasedAt": null,
  "txHash": null,
  "paidByAgent": "g1… | null"
}
```

Times are **unix seconds**. `expiresAt: 0` = no expiry (never set by the realm —
`CreateInvoice` requires expiryHours 1..720).

### Agent (frontend type, after mapping)

```json
{
  "address": "g1…",
  "name": "Pip",
  "owner": "g1…",
  "spendLimitUgnot": "20000000",
  "spentUgnot": "1200000",
  "expiresAt": 1798000000,
  "revoked": false,
  "registeredAt": 1795500000
}
```

(`Funded` — the agent's current allowance pool — exists on-chain but is not
shown by the UI; the mapper drops it.)

### ActivityEvent (frontend type, after mapping — payments only live)

```json
{
  "id": 12,
  "kind": "Paid | AgentPaid",
  "invoiceId": 7,
  "agentAddress": "g1… | null",
  "actor": "g1…",
  "amountUgnot": "8500000",
  "at": 1796000000,
  "txHash": null,
  "detail": "g1payer… paid invoice #7 — 8.5 GNOT locked in escrow"
}
```

### EscrowSummary (computed, not a single realm call)

```json
{
  "lockedUgnot": "3700000",
  "paidCount": 2,
  "releasedTotalUgnot": "4000000",
  "refundedTotalUgnot": "1500000"
}
```

- `lockedUgnot` = `GetStats().EscrowTotal`
- `paidCount` = `GetStats().PaidCount`
- `releasedTotalUgnot` / `refundedTotalUgnot` = sums of invoice amounts with
  status Released / Refunded over `ListInvoices(100)` (exact while the realm
  holds ≤ 100 invoices; the list call caps at 100).

## Write functions (Adena `MsgCall` / gnokey, args are strings)

| Function | Args | Send | Who may call |
|---|---|---|---|
| `CreateInvoice` | amountUgnot, memo, judge, expiryHours | — | anyone; **the caller becomes the payee (Creator)** — there is no payee arg. expiryHours 1..720; judge required, ≠ creator |
| `Pay` | id | `<amount>ugnot` | anyone; amount must equal the invoice amount exactly; only while Created and unexpired |
| `PayAsAgent` | id | — (must be empty) | **only the registered agent address**; pays from the pre-funded allowance (FundAgent), never from the owner's wallet; spend limit / expiry / revocation enforced |
| `ConfirmDelivery` | id | — | **only the payer**, only while Paid; releases escrow to the payee in full, no fee |
| `ClaimRelease` | id | — | **only the payee (Creator)**, only while Paid and after the 7-day release timeout |
| `CancelInvoice` | id | — | only the creator, only while Created |
| `OpenDispute` | id, reason | — | either party (payer or payee), only while Paid |
| `RuleDispute` | id, release(bool) | **`<bond>ugnot` — exact, required** | only the judge, only while Disputed and unruled. Bond = `max(amount/10, 100_000)` ugnot (see `judgeBondFor` in `src/lib/adena.ts`) |
| `Appeal` | id | — | either party, inside the 48h appeal window; slashes the judge bond 50/50 to payer + payee and refunds the invoice in full |
| `ExecuteRuling` | id | — | anyone, after the 48h appeal window; settles per the ruling — judge earns **1% of the amount** (deducted from the amount) on execution |
| `ResolveExpiredDispute` | id | — | anyone, when a dispute sat unruled for 7 days; full refund to the payer |
| `RegisterAgent` | addr, name, limitUgnot, expiryHours | — | owner registers; expiryHours 1..8760 |
| `FundAgent` | addr, amountUgnot | `<amount>ugnot` | only the owner |
| `WithdrawAgent` | addr, amountUgnot | — | only the owner; unspent allowance only |
| `RevokeAgent` | addr | — | owner only, immediate |

`ClaimRelease`, `Appeal`, `ExecuteRuling`, `ResolveExpiredDispute`,
`FundAgent`, `WithdrawAgent` exist in the realm but have **no Adena UI yet**
(gnokey-only for now; the demo video uses gnokey for them).

Gas: all writes use `GAS_WANTED = 10_000_000` (measured locally: realm calls
use 4.3M–9.1M gas; 2M failed out-of-gas). See `src/lib/config.ts`.

## Frontend wiring

- `src/lib/gno.ts` — `qevalTyped()` / `aminoPlain()` + one reader per function
  above, with mappers to the frontend types. If `TAVERNPAY_REALM_DEPLOYED=1`
  is unset or any live call fails, readers fall back to `src/lib/mock.ts`
  and the UI shows a "Demo data" banner. **Exception:** `getInvoice()` on a
  missing id returns live `null`, never mock — a missing id is a legitimate
  live answer (the realm panics), not an RPC failure; `getInvoice()` proves
  the chain is up with a `GetStats()` probe first and only falls back to
  mock when the chain itself is unreachable.
- `src/lib/adena.ts` — Adena writes via `@adena-wallet/sdk` 0.1.3
  (`TransactionBuilder` + `makeMsgCallMessage` + `broadcastTransaction`
  COMMIT). Verified against the published SDK types; never tested against a
  live extension in this VM (no desktop browser) — first live test is on a
  machine with Adena installed.
- `src/lib/demo-cli.ts` — the `gnokey maketx call` equivalent of every wired
  write, shown in the UI and used in the demo video. Every command was run
  verbatim against the local gnodev realm (see `realm/LOCAL-VERIFY.md`).

## Resolved questions (were open in the DRAFT)

1. Function names: the realm uses the DESIGN §3 names, not the DRAFT proposal.
   `ListActivity`, `EscrowBalance()`, `Release`, `Refund`, `Dispute`,
   `ResolveDispute`, `Cancel` do not exist.
2. `EscrowBalance()` exists as `GetEscrowBalance()` but returns the realm's
   whole balance, so the summary is computed from `GetStats()` +
   `ListInvoices(100)` instead.
3. `PayAsAgent` funding model: the agent pays from its pre-funded allowance
   (`FundAgent` by the owner); the call itself attaches no coins and the realm
   never pulls from the owner's wallet.
4. Judge fee (1%): deducted from the escrowed amount and paid to the judge on
   `ExecuteRuling` (after the 48h appeal window), not on `RuleDispute`.
   `RuleDispute` instead locks the judge's bond (`max(amount/10, 100_000)`).
