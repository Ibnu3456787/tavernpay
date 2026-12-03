# TavernPay v2 — partial-ruling evidence

Status: **v2 realm live on Onyx testnet; 70/30 E2E EXECUTED and settled
on-chain Thu 3 Dec 2026 (tx `qJH4QBmbZggfuwY575QqnA6VCVvwBObUKxGXO4V0uHM=`,
height 1595744).**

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
| ExecuteRuling 70/30 | `qJH4QBmbZggfuwY575QqnA6VCVvwBObUKxGXO4V0uHM=` | 1595744 | status `settled`; buyer 693,002; seller 297,001; judge 110,000 (bond+fee); gas used 7,619,689; total tx cost 9,900 ugnot (executor alice) |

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

## Execution — settled 3 Dec 2026

Executed **Thu 3 Dec 2026 19:20 WIB** (appeal window closed 19:15:25 WIB,
`AppealUntil=1796300125`) by executor `alice`
(`g12anqc5cfe65ekt6mxne4fae27j6g9j89at7kzd`), so party balances show pure
gross movements. Tx hash `qJH4QBmbZggfuwY575QqnA6VCVvwBObUKxGXO4V0uHM=`,
height **1595744**, gas used **7,619,689**, total tx cost **9,900 ugnot**
(storage refund 100 ugnot). Events: realm → payer 693,002; realm → creator
297,001; realm → judge 110,000 (bond 100,000 + fee 10,000).

Final `GetInvoice(1)`: status `settled`; ruling `split` 7000/3000;
`SettledBuyer=693002`; `SettledSeller=297001`; `SettledJudgeFee=10000`;
`JudgeBond=0`. Check: 693,002 + 297,001 + 10,000 = 1,000,003 ✅ (zero dust).

Final `GetStats()`:

```text
InvoiceCount 1 · Paid 0 · Disputed 0 · Released 0 · Refunded 0 · Settled 1
Cancelled 0 · EscrowTotal 0 · AllowanceTotal 0 · BondTotal 0
RealmBalance 0 · AgentCount 0 · ReceiptCount 1
```

Solvency: `0 == 0 + 0 + 0` ✅.

Balances (ugnot). Note: pre-execution balances on 3 Dec were higher than the
1 Dec setup balances above because the separate v1 follow-ups on 2 Dec moved
the same party accounts; the v2 gross movements below are exact.

| Account | Pre-execution (3 Dec) | Gross movement | Final |
|---|---:|---:|---:|
| Payer / buyer | 1,418,697 | +693,002 | 2,111,699 |
| Creator / seller | 3,054,100 | +297,001 | 3,351,101 |
| Judge | 1,766,800 | +110,000 (bond+fee) | 1,876,800 |
| Appeal judge | 1,312,000 | 0 | 1,312,000 |
| Executor alice | 65,968,100 | −9,900 (tx cost) | 65,958,200 |

`qrender invoice/1` confirms: Status **settled**; Ruling **split** buyer
7000 bps / seller 3000 bps; Ruling settlement buyer 0.693002 GNOT · seller
0.297001 GNOT · judge fee 0.10000 GNOT. Raw execution + verification outputs
are appended in [`../demo/v2-e2e-log-2026-12-01.txt`](../demo/v2-e2e-log-2026-12-01.txt).
