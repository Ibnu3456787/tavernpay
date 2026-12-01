# TavernPay v2 — partial-ruling evidence

Status: **v2 realm live on Onyx testnet; 70/30 E2E ruled on-chain; execution
time-locked until Thu 3 Dec 2026 19:15:25 WIB and scheduled.**

TavernPay v2 adds basis-point partial dispute rulings beside the untouched v1
realm. The v1 time-locked follow-ups (`ExecuteRuling` #9/#14 on 2 Dec and
`ClaimRelease` #10 / `ResolveExpiredDispute` #11 on 7 Dec) remain owned by
their existing crons and were not touched by this upgrade.

## Realm

| Item | Value |
|---|---|
| Network | Onyx testnet (`onyx-1`), RPC `https://rpc.onyx.testnets.gno.land:443` |
| V2 realm | `gno.land/r/g12anqc5cfe65ekt6mxne4fae27j6g9j89at7kzd/tavernpay2` |
| V1 realm (unchanged) | `gno.land/r/g12anqc5cfe65ekt6mxne4fae27j6g9j89at7kzd/tavernpay` |
| Deploy tx | `A3X0IybhAuivAP6RpiL/vt1wCUhUH9We49YjnUItXP4=` |
| Deploy height | 1548321 |
| Deploy gas used | 49,567,711 |
| Deployer balance | 71,710,800 → 65,968,100 ugnot (200,000 gas fee + 5,542,700 storage deposit) |
| Enablement | gpao auto-enabled; `GetStats()` answered with fresh zero state and gnoweb rendered “TavernPay v2” |
| View | https://onyx.testnets.gno.land/r/g12anqc5cfe65ekt6mxne4fae27j6g9j89at7kzd/tavernpay2 |

Raw deploy log: [`../demo/v2-deploy-log-2026-12-01.txt`](../demo/v2-deploy-log-2026-12-01.txt).

## Ruling semantics

- `RuleDispute(id, buyerBps, sellerBps)` records a complete basis-point split.
  Each value must be in `0..10000`, and the pair must sum to exactly `10000`.
  Invalid pairs are rejected, never normalized.
- The preserved v1 judge fee is taken first: `fee = amount / 100`.
- The net settlement `amount - fee` is split by bps. Buyer share is floored;
  every remainder ugnot goes to the seller. Therefore
  `buyer + seller + fee == amount` exactly, with zero dust left in escrow.
- `10000/0` settles as `refunded`; `0/10000` settles as `released`; every
  other complete split settles as `settled`.
- Every invoice names a neutral appeal judge at creation. A timely appeal
  opens a 48h appeal-review window. The appeal judge locks the same-formula
  bond to rule. An overturn slashes the first judge’s bond 50/50 to payer and
  payee at execution; an uphold returns the first bond and pays the fee to the
  appeal judge. Appeal-judge silence lapses back to the first ruling.

Local proof before deployment:

```text
gno fmt -w ./...   clean
gno lint ./...     clean
gno test -v ./...  26/26 PASS
```

The suite covers split math on odd and huge amounts, invalid bps rejection,
70/30 end-to-end settlement, all-or-nothing endpoints, appeal overturn with
odd-bond slash, appeal uphold, appeal-judge silence, appeal guards/deadlines,
tiny-amount zero-share settlement, solvency with other escrow/allowance pools
present, and Render output for partial rulings.

## Live E2E setup — invoice #1, 70/30

Actors (throwaway Onyx testnet keys):

| Role | Address |
|---|---|
| Creator / seller | `g1lnhazg96mhycyd4lpz5zkdts72w7xn87km2cre` |
| Payer / buyer | `g1u3dgeuss9fya478q9mp9p7le8zgs4za394gtmw` |
| Judge | `g1tcp9t3d5gcpa9tmy0qkfxtkdcme7l5nh9gj64w` |
| Appeal judge | `g1tzkpjgeahmw6atwr9lafutn3gcmp49e7jgaz6d` |

Invoice amount: **1,000,003 ugnot** (odd on purpose, so the remainder rule is
visible). Judge bond: **100,000 ugnot**. Judge fee at execution: **10,000
ugnot**. Net settlement: **990,003 ugnot**. Expected split: buyer **693,002**,
seller **297,001** (remainder to seller), fee **10,000**; sum **1,000,003**.

| Step | Tx hash | Height | Verified state |
|---|---|---:|---|
| Create invoice #1 | `KI+DiWzX5tOtCkL6KmxNR2ty3NSvqh4/EzLn76OY4sA=` | 1548342 | returned id `1`; creator/judge/appeal judge fixed |
| Pay | `s9y2cEPRPZvsFXlCosTrfBoUSdDgyKuyNpZn5ozFsvY=` | 1548343 | status `paid`; escrow +1,000,003 |
| OpenDispute | `rOQiY4EICXTlaxbHFs0cyb1OEmM4JY6gYyd71XzWNVQ=` | 1548344 | status `disputed`; reason stored |
| RuleDispute 7000/3000 | `lmtYMcFvr43+hUK83z2T0esI6YYk9+8Jm4tRJXBJrwE=` | 1548345 | ruling `split`; buyer 7000 bps; seller 3000 bps; bond 100,000; `RuledAt=1796127325`; `AppealUntil=1796300125` |
| Early ExecuteRuling | *no tx — rejected at deliver* | 0 | `appeal window still open`; invoice stayed disputed |

`GetStats()` after setup:

```text
InvoiceCount 1 · Paid 0 · Disputed 1 · Released 0 · Refunded 0 · Settled 0
Cancelled 0 · EscrowTotal 1,000,003 · AllowanceTotal 0 · BondTotal 100,000
RealmBalance 1,100,003 · AgentCount 0 · ReceiptCount 1
```

Solvency: `1,100,003 == 1,000,003 + 0 + 100,000` ✅.

Balances after setup (ugnot):

| Account | Before E2E | After setup | Why |
|---|---:|---:|---|
| Creator / seller | 2,420,000 | 2,064,100 | create tx cost 355,900 |
| Payer / buyer | 1,699,700 | 448,697 | paid 1,000,003 + pay/dispute tx costs 251,000 |
| Judge | 1,660,200 | 1,546,800 | bond 100,000 + rule tx cost 13,400 |
| Appeal judge | 1,312,000 | 1,312,000 | named at creation; no appeal filed |

Raw E2E log: [`../demo/v2-e2e-log-2026-12-01.txt`](../demo/v2-e2e-log-2026-12-01.txt).

## Execution follow-up

Earliest execution: **Thu 3 Dec 2026 19:15:25 WIB** (`AppealUntil=1796300125`).
A run-once follow-up is scheduled for **Thu 3 Dec 2026 19:20 WIB** to execute
and verify the split. Expected gross movements at execution, before the
executor’s own tx cost:

| Account | Expected gross movement | Expected balance before executor gas |
|---|---:|---:|
| Payer / buyer | +693,002 | 1,141,699 |
| Creator / seller | +297,001 | 2,361,101 |
| Judge | +110,000 (bond 100,000 + fee 10,000) | 1,656,800 |
| Realm | −1,100,003 | 0 |

Expected final state: invoice #1 `settled`; `SettledBuyer=693002`;
`SettledSeller=297001`; `SettledJudgeFee=10000`; `EscrowTotal=0`;
`BondTotal=0`; `SettledCount=1`; realm balance `0`.

The follow-up must append the execution tx hash, height, final `GetInvoice(1)`
and `GetStats()` outputs, and final balances here before the DoraHacks build
page is updated with the executed-split claim.
