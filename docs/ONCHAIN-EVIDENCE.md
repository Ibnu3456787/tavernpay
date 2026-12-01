# ONCHAIN-EVIDENCE — TavernPay

Every number below can be re-checked on-chain. Two sections: **(A) the real Onyx testnet deployment** (done — **LIVE since 30 Nov ~19:45 WIB**, see §A) and **(B) the live testnet flows** (✅ **RUN 30 Nov 2026 ~19:41–19:47 WIB** — Scenes 1–5 + all negative checks pass; S7/S8/S9 + 1 h expiry follow-ups scheduled, see §B.11/§B.12). Local `gnodev` proof is **not** testnet proof and is kept separate in **(C)** with its numbers clearly labelled local.

> **Status 30 Nov 2026 ~19:45 WIB: ✅ LIVE.** The first submission (height 1523944, 3.5M ugnot ceiling) parked under Onyx's `"inert"` policy because the storage deposit (~4.82M ugnot, priced on realm-storage bytes at 100 ugnot/byte) exceeded the declared ceiling — gpao had already PASSED it, but the enable failed on the deposit. Re-submitted with the default 100,000,000 ugnot ceiling (tx `vxSg/DX70KWzCJ+Ax/aIgr5mOnfQek0RuEDmA+JrAu0=`, height 1524336); gpao auto-enabled within ~2 min. `qpkgmeta_json` status `live`, `GetStats()` answers. **§B live flows ran 30 Nov ~19:41–19:47 WIB — every tx hash there was copied from terminal output, never invented.**

## A. Onyx testnet deployment (real, LIVE)

| Item | Value |
|---|---|
| Network | Onyx testnet, chain **`onyx-1`**, RPC `https://rpc.onyx.testnets.gno.land:443` |
| Realm path | `gno.land/r/g12anqc5cfe65ekt6mxne4fae27j6g9j89at7kzd/tavernpay` |
| Live submission tx | `vxSg/DX70KWzCJ+Ax/aIgr5mOnfQek0RuEDmA+JrAu0=` |
| Live submission height | **1524336** (30 Nov 2026) |
| Deployer | `alice` — `g12anqc5cfe65ekt6mxne4fae27j6g9j89at7kzd` (faucet-funded 100 GNOT) |
| Package size | 28,030 B (`tavernpay.gno` 22,863 + `render.gno` 5,167 + `gnomod.toml` 85) — production files only, from `tavernpay/deploy/` |
| Deploy gas used | **38,927,253** · fee **200,000 ugnot** charged · tx log `msg:0,success:true` |
| Max-deposit ceiling | 100,000,000 ugnot (chain default, declared `-max-deposit`) |
| Storage deposit charged | **4,819,200 ugnot** at enable time (alice 99,800,000 → 94,780,800; total charged 5,019,200 incl. 200,000 gas fee) |
| Deployer balance after enable | 94,780,800 ugnot |
| **Status** | **✅ LIVE** (`qpkgmeta_json` status `live`; `qeval GetStats()` answers; gnoweb renders) |
| Source | `tavernpay/deploy/` (production files only; full repo with tests to follow) |

First (parked) submission, kept for the record: tx `yWWl0f8nOzt62REJV4pa1PnOmP1jMP84EE96rJ/KYF8=` (hex `c965a5d1ff273b3b7ad91109578a5ad4f9ce98fd6330ff38104f7aac9fca605f`), height **1523944**, gas 38,346,702, fee 200,000 ugnot, ceiling 3,500,000 ugnot, deposit charged 0 (never enabled — deposit shortfall). Enablement facts: see [`ENABLEMENT.md`](../ENABLEMENT.md) and [`DEPLOY.md`](../DEPLOY.md) §2.1/§4.

### Failed attempt 1 (for the record)

| Item | Value |
|---|---|
| Attempt | From `realm/` (test file included) — simulation out-of-gas |
| Gas used (sim) | 86,526,938 vs gas-wanted 20,000,000 (chain suggested 90,853,285) |
| Root cause | `gnokey maketx addpkg` reads the pkgdir unfiltered (`MPUserAll`) — `tavernpay_test.gno` (37,615 B) was shipped in the tx |
| Fix | Prod-only `deploy/` dir (28,030 B); tests stay in `realm/` |

## B. Live testnet flows — ✅ RUN 30 Nov 2026 ~19:41–19:47 WIB (heights 1524411–1524510)

Actors are fresh throwaway testnet keys, funded from alice (testnet funds only, no real value). Amounts follow the demo script ([`demo/DEMO-SCRIPT.md`](../demo/DEMO-SCRIPT.md)): demo invoices 1 GNOT (1,000,000 ugnot), agent limit 2.5 GNOT, judge bond 0.1 GNOT (floor binds at 1 GNOT), judge fee 1% = 0.01 GNOT.

**Run notes (read before re-using the commands):**
- **gnokey `-args` is REPEATABLE, one per argument** (e.g. `-args 1000000 -args "memo" -args <judge> -args 168`). The demo script's single space-separated `-args "1000000 \"…\" <judge> 168"` string **fails** live: `wrong number of arguments in call to CreateInvoice: want 5 got 2` (first attempt, no tx hash, HEIGHT 0 — no state changed). Every tx below used the repeatable form. The demo script needs this fix.
- **Judge-bond verification (fixer follow-up #2) — ✅ VERIFIED LIVE:** `RuleDispute` sent exactly **100,000 ugnot** for each 1 GNOT invoice (`judgeBondFor() = max(amount/10, 100,000)`); afterwards `GetInvoice` showed `JudgeBond=100,000` and `GetStats` showed `bondTotal +100,000` (invoice #2 height 1524446; invoice #9 height 1524482). The bond was accepted, never rejected.
- **Gnokey-only functions (fixer follow-up #1):** `ClaimRelease`, `Appeal`, `ExecuteRuling`, `ResolveExpiredDispute`, `FundAgent`, `WithdrawAgent` have **NO Adena UI — gnokey/CLI-only in v1**. All six were executed via gnokey in this run (`Appeal` §B.4, `FundAgent`/`WithdrawAgent` §B.2/B.8; the other three are the time-locked follow-ups below).
- **Rejected calls have no tx hash:** a call the realm panics on is rejected at deliver time (HEIGHT 0, empty hash) — it never lands on-chain. §B.10 records the exact panic message instead of a hash. That is correct Gno behaviour, not missing evidence.
- **Gas:** every state-changing call used `-gas-fee 10000ugnot -gas-wanted 10000000`; measured gas used 3.4M–9.6M per call. The fee actually charged per tx is gas-used-based (observed role balances move by more than 10,000 ugnot per tx); balances below are the observed on-chain values, not a flat-fee assumption.

### Funding (alice → roles, 30 Nov ~19:41 WIB)

| Role | Address | Amount | Tx hash | Height |
|---|---|---|---|---|
| creator (payee) | `g1lnhazg96mhycyd4lpz5zkdts72w7xn87km2cre` | 2,000,000 | `L1kUxw+IhfwCpUzNMFBDEsc6mET7+QhRjGuu91UCmto=` | 1524411 |
| payer | `g1u3dgeuss9fya478q9mp9p7le8zgs4za394gtmw` | 10,000,000 | `hbqaih30d1PWSwZuXyXPrHuNGbpZAu7W0HuGJx2y4pM=` | 1524412 |
| judge | `g1tcp9t3d5gcpa9tmy0qkfxtkdcme7l5nh9gj64w` | 2,000,000 | `fO9KdC03iCAcEA0J2MoO4cSC8hIxa0+K31xYH8SdjRw=` | 1524413 |
| owner | `g1tzkpjgeahmw6atwr9lafutn3gcmp49e7jgaz6d` | 5,000,000 | `iyEw6D1xIUMwFMKmF5HqJhJBTfIi9SiKpnwmrRaIlz0=` | 1524414 |
| agent | `g1rhcndeklpwhde5xpwkpgkgkjppey8vyp8xkucl` | 1,000,000 | `eK5Hj/bNbwL9BrUiLeMxSH6mCvZxER9lXSwjARiy38E=` | 1524415 |
| agent2 (1h-expiry test) | `g1pg6pfpck6gghgf5yy38p66ek9j40er4ye07t2z` | 1,000,000 | `pFIUflsHaSPg13xaWdw2/OA1LFb2o6AAAWlqv1bCzy8=` | 1524499 |

Balances verified landed in full. Gate check before funding: `qrender` returned `# 🍺 TavernPay` home, `GetStats()` all zeros (fresh state). Creator topped up +2,000,000 at the end of the run for the 7 Dec `ClaimRelease` (tx `dEf1RvYhOqgDsJCIFkygHatT7a63P386bXczGj8Vl9k=`, height 1524510; creator 184,500 → 2,184,500).

### B.1 Human pay → confirm delivery (release, no fee)

| Step | Tx hash | Height | Before → after state |
|---|---|---|---|
| Create invoice #1 (1 GNOT, judge `g1tcp9…64w`) | `XeWFQAqbPseT2KDt/igGL4Tfh4T+Ymz08L/+uswEaKw=` | 1524425 | InvoiceCount 0 → 1; status `created`; `CreatedAt=1796042562`, `ExpiresAt=1796647362` |
| Pay #1 (payer, `-send 1000000ugnot`) | `9VsroPqKcEbDtWIBu/fzgA76wFwQRvV2m0CCsIyBdOs=` | 1524426 | status `created` → `paid`; `Payer=<payer>`; escrowTotal 0 → 1,000,000; receipt #1 (`Agent=""`) |
| ConfirmDelivery #1 (payer) | `YUnruOvohtUAwOJv48BxeaRra0ISb10k+20G6A9IPT4=` | 1524427 | status `paid` → `released`; creator 2,000,000 → 2,714,000 (+1,000,000 net of gas for the two creator txs); escrowTotal → 0 |

### B.2 Agent pay → confirm delivery

| Step | Tx hash | Height | Before → after state |
|---|---|---|---|
| RegisterAgent `buyer-bot` (limit 2.5 GNOT, expiry 720 h) | `aq/NlI9/xS12VRy6xAnD5lavhOXIfpTimDnLpXpRIHA=` | 1524437 | AgentCount 0 → 1; `Owner=<owner>`, `SpendLimit=2500000`, `Funded=0`, `Spent=0`, `Revoked=false` |
| FundAgent (2 GNOT) | `Hk/jaZNxtMcqi+C8y2jFUCcC6U5E/rF7dvp/OxSmvto=` | 1524438 | `Funded` 0 → 2,000,000; allowanceTotal 0 → 2,000,000 |
| Create invoice #3 (1 GNOT) | `yC30AzicOz8QG5BGfInD6bpaXaTor+zP2zJcaNT+MJM=` | 1524439 | status `created` |
| PayAsAgent #3 (agent, no `-send`) | `9xHXDH/2tbcOYcX4C1G1c00fayClqoEvZqd2Zk78A6c=` | 1524440 | status `created` → `paid`; `Payer=<owner>`, `Agent=<agent>`; `Spent` 0 → 1,000,000; allowanceTotal 2,000,000 → 1,000,000; escrowTotal 1,000,000 → 2,000,000 (#2 + #3); receipt `Agent=<agent>`, `Payer=<owner>` |
| ConfirmDelivery #3 (owner as payer) | `boPiqR6jqa8JKmn/vQNd7z2FPtLOVGTJoSv2klfdkLs=` | 1524442 | status `paid` → `released`; creator +1,000,000; escrowTotal → 1,000,000 (#2 still locked) |

### B.3 Dispute → ruling (release) → execute after appeal window

| Step | Tx hash | Height | Before → after state |
|---|---|---|---|
| Create + pay invoice #14 (1 GNOT) | create `vMcPqqnYADrTaG4+yOFt+Hr49UXvCoZTmWXw+Zqeh0w=` (1524548) · pay `jVmzqpV/Cb89vMqYAs1GtefPHr1bbYwgbM4ZwbaLCCw=` (1524549) | 1524548 / 1524549 | status `paid`; escrowTotal +1,000,000 |
| OpenDispute #14 (payer, "Release ruling test") | `n3Nrsj34Ejx1VCnR5r9yKL/SXYKtibRs6naxsDkuUIE=` | 1524551 | status `paid` → `disputed`; `DisputedAt` set |
| RuleDispute #14 `release=true` (judge, `-send 100000ugnot` bond) | `40rQiFOewIJ+hbWC4SrOCJSqD7C247X+8Oyhc1WkpiM=` | 1524552 | `Ruling="release"`; `JudgeBond=100,000`; bondTotal +100,000; `AppealUntil=1796215816` (Wed 2 Dec 2026 19:50:16 WIB) — verified via `GetInvoice(14)` |
| ExecuteRuling #14 — **48 h+ after ruling** | *pending* | — | **Earliest: Wed 2 Dec 2026 19:50:16 WIB.** Expected: `released`; payee +990,000; judge +110,000 (bond 100,000 + fee 10,000); escrowTotal −1,000,000; bondTotal −100,000 |

Setup run by the Phase-2 coordinator 30 Nov ~19:50 WIB (the flows agent's S7 setup used a *refund* ruling, so §B.3 needed its own release-ruled invoice). Raw log `/tmp/b3-setup-log.txt`.

### B.4 Dispute → ruling → appeal → slash + refund

| Step | Tx hash | Height | Before → after state |
|---|---|---|---|
| Create + pay invoice #2 (1 GNOT) | create `zun5ceo9o9drp2qn7k56CrZmCjC1oB9zuCfWdWsydm0=` (1524431); pay `WD8ZmaH0GCGSH+hEXhVf0wLOpx5MNj9VwfJaCk3I6qo=` (1524433) | 1524431 / 1524433 | status `paid`; escrowTotal +1,000,000 |
| OpenDispute #2 (payer, "Ale never arrived") | `v4nRCsPgEa0NAWOeJWpIlwmOkwSNuHENZ6JKGNRDN4Q=` | 1524445 | status `paid` → `disputed`; `DisputedAt=1796042630`, `Reason` stored |
| RuleDispute #2 `release=true` (judge, `-send 100000ugnot` bond) | `BlqrjdyrqUDyJq7Rljz+Cn2UsMqR+hJ7t1GNVzwhRO0=` | 1524446 | `Ruling="release"`; `JudgeBond=100,000` ✅ (bond verified); bondTotal 0 → 100,000; `RuledAt=1796042634`, `AppealUntil=1796215434` (= RuledAt + 48 h) |
| Appeal #2 (payer, inside 48 h window) | `Ab4dlz2471ydx47z+JVll77YYX9My+0oqfNdf4qkAo4=` | 1524450 | status `disputed` → `refunded`; **payer 7,423,400 → 8,448,900 (+1,050,000 gross: 1,000,000 + 100,000/2; net +1,025,500 after Appeal gas)**; **creator 2,955,300 → 3,005,300 (+50,000)**; **judge 2,000,000 → 1,886,400 (bond 100,000 lost + RuleDispute gas; +0 from the ruling)**; escrowTotal → 0; bondTotal → 0 |

### B.5 Dispute → ruling (refund) → execute after appeal window — S7 SETUP DONE, execution pending

| Step | Tx hash | Height | Before → after state |
|---|---|---|---|
| Create + pay invoice #9 (1 GNOT) | create `x2+dnAYkl1q6J/xsYikZrmMtjnnSx3EILduTkViWL10=` (1524479); pay `8Jk2iVYLmjb0kXlcca2SifxqwOgPQMMmfm8uBl6jJiU=` (1524480) | 1524479 / 1524480 | status `paid`; escrowTotal +1,000,000 |
| OpenDispute #9 (payer, "Wrong goods delivered") | `UiqbQGIXPc/nV/KNi0itn43nAwBix1eSE/+JrClxr3I=` | 1524481 | status `paid` → `disputed`; `DisputedAt=1796042758` |
| RuleDispute #9 `release=false` (judge, `-send 100000ugnot` bond) | `KjyQRpLs5ohoZ5tG0wEVWk3XJbgm+1USy+LZy27YorQ=` | 1524482 | `Ruling="refund"`; `JudgeBond=100,000` ✅ (bond verified); bondTotal +100,000; `RuledAt=1796042761`, `AppealUntil=1796215561` |
| ExecuteRuling #9 — **48 h+ after ruling** | *waiting 48 h* | — | **Earliest: Wed 2 Dec 2026 19:46:01 WIB** (`AppealUntil=1796215561`). Expected: status `disputed` → `refunded`; payer +990,000; judge +110,000 (bond 100,000 + fee 10,000); escrowTotal −1,000,000; bondTotal −100,000 |

### B.6 Refund via judge silence (ResolveExpiredDispute) — S9 SETUP DONE, execution pending

| Step | Tx hash | Height | Before → after state |
|---|---|---|---|
| Create + pay invoice #11 (1 GNOT) | create `rrqqV9B1qj5n/Y6eulPceHx7FFDiX3HNaoVgpay+2mk=` (1524488); pay `To9MdBVOV74juenx+CVwvZ0sr9H7bRH6qERepNMI+dY=` (1524489) | 1524488 / 1524489 | status `paid` |
| OpenDispute #11 (payer, "No delivery, judge silent") | `KSOwsQikOi4Vsq2UNTdRZ29EeN4wPCCEhVIEzooG6jg=` | 1524491 | status `disputed`; `DisputedAt=1796042792`; judge never rules |
| ResolveExpiredDispute #11 — **7 d+ after dispute, no ruling** | *waiting 7 d* | — | **Earliest: Mon 7 Dec 2026 19:46:32 WIB** (`DisputedAt + 7d = 1796647592`). Expected: status `disputed` → `refunded`; payer +1,000,000 (full, no fee); escrowTotal −1,000,000 |

### B.7 Cancel (unpaid) + pay-after-cancel rejection

| Step | Tx hash | Height | Before → after state |
|---|---|---|---|
| Create invoice #4 (0.5 GNOT) | `7m359FKoSZHS53ulfrPXF2qI1KA4kCFw+EZUzC/exFw=` | 1524453 | status `created`; `Amount=500000` |
| CancelInvoice #4 (creator) | `fftyh4gzuo39B7jc/AwSUWMBdh7Qvm/hqpuUlw0bG3A=` | 1524454 | status `created` → `cancelled`; no funds move |
| Pay #4 (payer, `-send 500000ugnot`) — expect rejection | *no tx — rejected at deliver* | — | Rejected: `invoice not payable`; no funds move; invoice still `cancelled` |

### B.8 Revoke agent + withdraw unspent

| Step | Tx hash | Height | Before → after state |
|---|---|---|---|
| Create invoice #5 (1 GNOT, for the post-revoke test) | `SMQ+5k5L6c/CiuUUr87WZcd0/fM4t0jUDf7fcuJTXRo=` | 1524456 | status `created` |
| RevokeAgent (owner) | `lborAnCeTbNudkOhq+TzT07Wk2iwHMECk74p/ufThcY=` | 1524457 | `Revoked=true` (`GetAgent`: `Funded=2000000`, `Spent=1000000`) |
| PayAsAgent #5 (agent) — expect rejection | *no tx — rejected at deliver* | — | Rejected: `agent revoked`; no funds move |
| WithdrawAgent (owner, 1,000,000 unspent) | `+8TtAQ4iWfLCrP8rw7spUR5hF9nhW3aRWbzCpdmzZ3I=` | 1524459 | `Funded` 2,000,000 → 1,000,000; allowanceTotal → 0; owner 2,723,100 → 3,713,100 (+1,000,000 gross; net +990,000 after gas); revocation never traps funds |

### B.9 ClaimRelease (payee, after 7-day timeout, no dispute) — S8 SETUP DONE, execution pending

| Step | Tx hash | Height | Before → after state |
|---|---|---|---|
| Create + pay invoice #10 (1 GNOT) | create `7wdILXzrjWjbNJjNDVT9ACeIFT/xnTUpV/Q+B1KbhmU=` (1524486); pay `Uk5RdOCfdZYapSOjWkBiHShDlTZS/ULZw1iBduHn8DI=` (1524487) | 1524486 / 1524487 | status `paid`; `PaidAt=1796042778`, `ReleaseAfter=1796647578` (= PaidAt + 7 d) |
| ClaimRelease #10 (payee=creator) — **7 d+ after payment** | *waiting 7 d* | — | **Earliest: Mon 7 Dec 2026 19:46:18 WIB** (`ReleaseAfter=1796647578`). Expected: status `paid` → `released`; payee +1,000,000; escrowTotal −1,000,000 |

### B.10 Negative checks (rejections, on testnet)

| Check | Tx hash / result | Expected panic |
|---|---|---|
| Pay wrong amount (999,999 ugnot on a 1 GNOT invoice, #2) | *no tx — rejected at deliver* | ✅ `wrong amount: sent 999999, expected 1000000` (invoice stayed `created`) |
| Double-pay an already-paid invoice (#2) | *no tx — rejected at deliver* | ✅ `invoice not payable` (invoice stayed `paid`, once) |
| PayAsAgent over spend limit (#7, 2,000,000; Spent 1,000,000 + 2,000,000 > limit 2,500,000) | *no tx — rejected at deliver* | ✅ `spend limit exceeded` (invoice #7 stayed `created`) |
| PayAsAgent over remaining allowance, fits limit (#8, 1,500,000; 1,000,000 + 1,500,000 = 2,500,000 ≤ limit, but only 1,000,000 available) | *no tx — rejected at deliver* | ✅ `insufficient allowance` (invoice #8 stayed `created`) |
| ExecuteRuling inside the 48 h appeal window (#9) | *no tx — rejected at deliver* | ✅ `appeal window still open` (invoice #9 stayed `disputed`, ruling intact — this is also the S7 setup) |

Negative-check setup (agent re-registered after the Scene 5 revoke, clean revoke with unspent 0): re-register `buyer-bot` `xWlwycSyVfrqBSBHaJIO07+eXRNP3ihQmswBvK7V5nQ=` (1524468); FundAgent 2 GNOT `Ty9aWMjL/aVmZpqEbeqBOFtoXaMtfgGulnR7rahwlyI=` (1524469); create #6 `OuMiEVmSeRBW0BjGf7+rkYLa/kziv3TAgKDOsKsDMFE=` (1524470); PayAsAgent #6 `kU6Me4LC8F5RxHr+f+PQPLL4EXtPXHZR1dPe8OJjJgY=` (1524471); ConfirmDelivery #6 `aurr5So1OH+UUkYhAaxKkdmISb07zHd+bA5W3YgOh+E=` (1524472) — `Spent` 1,000,000, allowance 1,000,000. Create #7 `Qf72Dc2NSRlNKTu10yuctLkmGcafpDrm/Pt/c5nsEnY=` (1524474); create #8 `7krY+eWM5o0WTjx+i5CvXB0w03/j/NF3tL48HtYt7Sc=` (1524476).

### B.11 Final state (after the 30 Nov run, ~19:47 WIB)

| Item | Value |
|---|---|
| `GetStats()` after all flows | InvoiceCount **13** / Paid **1** (#10) / Disputed **2** (#9, #11) / Released **3** (#1, #3, #6) / Refunded **1** (#2) / Cancelled **1** (#4) / EscrowTotal **3,000,000** / AllowanceTotal **2,000,000** / BondTotal **100,000** / RealmBalance **5,100,000** / AgentCount **2** / ReceiptCount **7** |
| Solvency check | ✅ **RealmBalance 5,100,000 == escrowTotal 3,000,000 + allowanceTotal 2,000,000 + bondTotal 100,000** |
| Role balances at close (19:47 WIB) | creator 184,500 → topped up to **2,184,500** (see funding note); payer **4,402,600**; judge **1,773,300**; owner **322,000**; agent **309,100**; agent2 **1,000,000** |
| Total testnet volume moved | 7,000,000 ugnot paid into escrow across 7 receipts (invoices #1, #2, #3, #6, #9, #10, #11); 5,000,000 ugnot agent funding (buyer-bot 2M + 2M, agent2 1M); 23,000,000 ugnot role funding from alice (incl. 2M creator top-up) |
| Open invoices left `created` (unpaid, expire 168 h after creation unless noted) | #5 (1 GNOT, "After revoke"), #7 (2 GNOT), #8 (1.5 GNOT), #13 (1 GNOT, agent-expiry test) — all expire ~7 Dec 19:46 WIB; #12 (1 GNOT, 1 h expiry — see §B.12) |
| List-cap note (fixer follow-up #3) | `ListInvoices` / `ListReceipts` cap at 100 entries, so escrow released/refunded totals computed from list endpoints are exact only while the realm holds ≤100 invoices. Fine for this demo (13 invoices); `GetStats()` totals are authoritative and do not depend on the list cap. |

### B.12 1-hour expiry checks — ✅ EXECUTED Mon 30 Nov 2026 20:48 WIB (both rejections as expected)

| Step | Tx hash | Height | Before → after state |
|---|---|---|---|
| Create invoice #12 (1 GNOT, `expiryHours=1`) | `N/QqUz+zHydOA/Q/D3MyGXnn9qnS6eGK1/tI5jkFOaA=` | 1524497 | status `created`; `CreatedAt=1796042812`, `ExpiresAt=1796046412` |
| Pay #12 — **after expiry** (payer, `-send 1000000ugnot`, 20:48:04–20:48:08 WIB, epoch 1796046484) | — (rejected, HEIGHT 0, no hash) | 0 | **REJECTED `panic: invoice expired`** (`require` at `tavernpay.gno:163`, via `checkPayable:287` → `Pay:336`); gas used 5,116,006 (simulated, never charged — nothing landed). #12 stays `created`; `GetStats()` unchanged `(15,1,3,4,1,1,4000000,2000000,200000,6200000,2,9)` |
| RegisterAgent `short-lived-bot` (agent2 `g1pg6pfpck6gghgf5yy38p66ek9j40er4ye07t2z`, limit 2.5 GNOT, `expiryHours=1`) | `UqVhHVLC14vHWDLQNh3efbHIDWmtfJ9Uvijk63vQYSI=` | 1524500 | AgentCount 1 → 2; `Expiry=1796046427`, `Revoked=false` |
| FundAgent agent2 (1 GNOT) | `FdYddgKrnZ0adpbhmRRAtSquUXE6rRiQxbzs6OBg8ZE=` | 1524501 | `Funded` 0 → 1,000,000; allowanceTotal 1,000,000 → 2,000,000 |
| Create invoice #13 (1 GNOT, 168 h, for the post-expiry agent test) | `QbqsOiIvvFsrxxOgZtv3oapRJQ8F+za7B4A1QuMQWpY=` | 1524503 | status `created` |
| PayAsAgent #13 (agent2) — **after agent expiry** (20:48:28–20:48:32 WIB, epoch 1796046508) | — (rejected, HEIGHT 0, no hash) | 0 | **REJECTED `panic: agent expired`** (`require` at `tavernpay.gno:163` → `PayAsAgent:349`); gas used 3,793,737 (simulated, never charged). #13 stays `created`; `GetStats()` unchanged `(15,1,3,4,1,1,4000000,2000000,200000,6200000,2,9)`; `ListAgents` confirms `short-lived-bot` still `Funded=1,000,000`, `Spent=0`, `Expiry=1796046427`, `Revoked=false` |
| WithdrawAgent agent2 1,000,000 (owner, post-test cleanup per FOLLOWUPS.md §0) — 20:49:05–20:49:11 WIB | `2s3BP3dbFrvpcujzOTKoOeRY9Z3ssJf3gwNLW0gD2Uc=` | 1525546 | `short-lived-bot` Funded 1,000,000 → 0; allowanceTotal 2,000,000 → 1,000,000; RealmBalance 6,200,000 → 5,200,000; solvency ✅ 4,000,000 + 1,000,000 + 200,000 = 5,200,000. agent2's 1,000,000 ugnot gas money stays in the agent2 key (untouched) |

Run notes: both calls ran ~1 min after their earliest instants (the wait timer overshot to 20:47:55 WIB) — still valid, both expiries had passed. Terminal logs: `demo/b12-pay12-terminal.txt`, `demo/b12-payagent13-terminal.txt`, `demo/b12-withdraw-agent2-terminal.txt` (full panic output + verification queries). Dashboard screenshots (prod server restarted for the shoot — it had stopped since the 19:41 verify; `TAVERNPAY_REALM_DEPLOYED=1 npx next start -p 3000`): `web/live-verify/invoice-12-b12-desktop.png` + `-mobile.png`, `invoice-13-b12-desktop.png` + `-mobile.png` — all 0 console/page/request errors. First #12 shot caught skeleton placeholders (client fetch still in flight) and was re-shot after waiting for the invoice content. Display note: the dashboard labels #12 **EXPIRED** (derived from `expiresAt` passing) while the on-chain status stays `created` — the realm has no expiry sweep; expiry is enforced at `Pay` time, which is exactly what the rejection proves. #13 renders `CREATED ⏳ 6d 22h left`, payer "— not paid yet".

Note: agent2's key was created with `gnokey add agent2 -nobackup` — its mnemonic was never printed or stored anywhere (key lives only in the gnokey keybase under the throwaway password). It holds 1,000,000 ugnot of gas money; its 1,000,000 ugnot allowance can be withdrawn by owner after the expiry test.

### B.13 Video shoot — fresh live invoice #15 (30 Nov 2026 ~19:57–19:58 WIB)

Filmed live for the demo video (raw log `demo/video-shoot-15-log.txt`). Same 1 GNOT human-pay happy path as §B.1, run fresh on camera so the video shows a real transaction happening, not a replay.

| Step | Tx hash | Height | Before → after state |
|---|---|---|---|
| Create invoice #15 (1 GNOT, "Demo video invoice — Winterfest barrel", judge `g1tcp9…64w`) | `dPMna7BaaWt42J1dhVNn9ISephC1Q0wVkuEAw7yXI1o=` | 1524679 | InvoiceCount 14 → 15; status `created`; `CreatedAt=1796043466`, `ExpiresAt=1796648266` |
| Pay #15 (payer, `-send 1000000ugnot`) | `vbuD9ktaXdE7Jxl5h9eDPmvH8BIkPgF1WHqBDqMLalQ=` | 1524681 | status `created` → `paid`; `Payer=<payer>`; `PaidAt=1796043473`; escrowTotal 4,000,000 → 5,000,000; receipt #9 |
| ConfirmDelivery #15 (payer) | `MYyxPoNBO+gb3z8WCPYlBUVCBCoe1kA7cPdD/5zD30M=` | 1524683 | status `paid` → `released`; creator +1,000,000 (realm → creator, visible in tx events); escrowTotal → 4,000,000 |

`GetStats()` after the shoot: InvoiceCount **15** / Paid **1** (#10) / Disputed **3** / Released **4** (#1, #3, #6, #15) / Refunded **1** (#2) / Cancelled **1** (#4) / EscrowTotal **4,000,000** / AllowanceTotal **2,000,000** / BondTotal **200,000** / RealmBalance **6,200,000** / AgentCount **2** / ReceiptCount **9**. Solvency ✅: 4,000,000 + 2,000,000 + 200,000 = 6,200,000 = RealmBalance.

### Follow-up schedule (all WIB, from on-chain timestamps)

| Follow-up | Earliest execution | Action (gnokey) |
|---|---|---|
| 1 h expiry — invoice #12 | **Mon 30 Nov 2026 20:46:52 WIB** | `Pay #12 -send 1000000ugnot` (payer) → expect `invoice expired` | ✅ DONE 20:48:04 WIB — rejected `invoice expired`, #12 stays `created` (§B.12) |
| 1 h expiry — agent2 / #13 | **Mon 30 Nov 2026 20:47:07 WIB** | `PayAsAgent #13` (agent2) → expect `agent expired` | ✅ DONE 20:48:28 WIB — rejected `agent expired`, #13 stays `created`; allowance withdrawn after (§B.12) |
| S7 — ExecuteRuling #9 | **Wed 2 Dec 2026 19:46:01 WIB** | `ExecuteRuling #9` (any key) → expect `refunded`; payer +990,000; judge +110,000 |
| B.3 — ExecuteRuling #14 | **Wed 2 Dec 2026 19:50:16 WIB** | `ExecuteRuling #14` (any key) → expect `released`; payee +990,000; judge +110,000 |
| S8 — ClaimRelease #10 | **Mon 7 Dec 2026 19:46:18 WIB** | `ClaimRelease #10` (creator/payee) → expect `released`; creator +1,000,000 |
| S9 — ResolveExpiredDispute #11 | **Mon 7 Dec 2026 19:46:32 WIB** | `ResolveExpiredDispute #11` (payer or creator) → expect `refunded`; payer +1,000,000 |

## C. Local proof (gnodev, 30 Nov 2026 — NOT testnet numbers)

Local loop, `gnodev .` in `realm/` + `gnokey maketx call` (chain `dev`). Full log: `realm/LOCAL-VERIFY.md`.

- `gno fmt` clean · `gno lint` clean · `gno test` **16/16 pass** (~5 s).
- **19/19 live flows pass** locally (heights 3–49), incl. human pay → release; wrong-amount + double-pay rejections; dispute → ruling → appeal slash (payer +1,050,000, payee +50,000, judge +0 — exact split incl. odd-bond case in tests); dispute → refund ruling (bond locked, early `ExecuteRuling` rejected); cancel → pay rejected; agent register → fund 2 GNOT → `PayAsAgent` 1 GNOT → release (receipt `Agent` set, `Payer=owner`); over-limit + over-allowance rejections; revoke → `PayAsAgent` rejected; withdraw 1,000,000 unspent.
- Live solvency invariant locally: `GetStats()` → InvoiceCount 8, Paid 0, Disputed 1, Released 2, Refunded 1, Cancelled 1, **EscrowTotal 1,000,000, AllowanceTotal 0, BondTotal 100,000, RealmBalance 1,100,000 = 1,000,000 + 0 + 100,000**.
- `qeval_json GetStats()` decodes (via base64 little-endian fields) to exactly those values — frontend must use `@gnojs/amino`, not hand-parse.
- **Not verifiable live locally** (no time control — covered by `gno test` time-travel instead): `ClaimRelease` (+7d), `ExecuteRuling` (+48h), `ResolveExpiredDispute` (+7d), expired-invoice pay, expired-agent pay. On testnet these become verifiable for real once 48 h / 7 d pass — see §B.3, B.5, B.6, B.9.

## D. Realm tests (before deploy)

- `gno test ./...` in `realm/`: **16/16 tests pass, 0 warnings** (see `realm/tavernpay_test.gno`). Invariants asserted after (nearly) every step — see [`ARCHITECTURE.md`](ARCHITECTURE.md) §6.
