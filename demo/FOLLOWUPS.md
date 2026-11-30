# FOLLOW-UP SHOOTS — TavernPay demo video v2

> **Do NOT fake these.** Each flow is time-locked on the Onyx testnet. Film on
> the date shown, with real `gnokey` calls, then cut a **v2 video before the
> 10 Dec internal submit target**. v1 (`tavernpay-demo.mp4`, 2:02) already
> covers Scenes 1–6 + the live #15 shoot; v2 appends/replaces with these
> scenes. All times **WIB**. All commands use the repeatable `-args` form,
> `-gas-fee 10000ugnot -gas-wanted 10000000`, `-chainid onyx-1`,
> `-remote https://rpc.onyx.testnets.gno.land:443`, password `devpass123`
> via stdin (never on camera / in audio). Realm:
> `gno.land/r/g12anqc5cfe65ekt6mxne4fae27j6g9j89at7kzd/tavernpay`.
> Key names live in `~/workspace/gnome-tavern/` (`gnokey-retry.sh`).

## 0. Tonight — 1-hour expiry checks (Mon 30 Nov 2026, evening)

Setup already done 30 Nov ~19:47 WIB (ONCHAIN-EVIDENCE.md §B.12). Both are
**rejections** — film the panic message full-screen, then `GetInvoice` /
`GetAgent` showing the state unchanged.

| Shoot | Earliest | Command (key) | Expected |
|---|---|---|---|
| Expired invoice pay | **Mon 30 Nov 20:46:52 WIB** (`ExpiresAt=1796046412`) | `Pay` `-send 1000000ugnot -args 12` (payer) | `invoice expired`; #12 stays `created` |
| Expired agent pay | **Mon 30 Nov 20:47:07 WIB** (`Expiry=1796046427`) | `PayAsAgent -args 13` (agent2) | `agent expired`; #13 stays `created` |

After the agent-expiry test, the owner may withdraw agent2's 1,000,000 ugnot
allowance (`WithdrawAgent -args <agent2-addr> -args 1000000`, owner) — its
1,000,000 ugnot gas money stays in the agent2 key.

## 1. S7 — ExecuteRuling #9 (refund ruling executes)

| Item | Value |
|---|---|
| **When** | **Wed 2 Dec 2026 19:46:01 WIB** (`AppealUntil=1796215561`, ruling `refund`, bond 100,000) |
| Command | `ExecuteRuling -args 9` (any key — use `payer`) |
| Expected | status `disputed` → `refunded`; payer +990,000; judge +110,000 (bond 100,000 + fee 10,000); escrowTotal −1,000,000; bondTotal −100,000 |
| Verify after | `GetInvoice(9)` + `GetStats()` + dashboard `/invoices/9` screenshot |
| Narration | *"Nobody appealed in forty-eight hours, so anyone can execute the ruling. The payer gets their GNOT back minus the one-percent judge fee — and the judge gets their bond back plus that fee. Honest judging pays."* |
| Evidence | Add rows to ONCHAIN-EVIDENCE.md §B.5 (tx hash + height from terminal) |

## 2. B.3 — ExecuteRuling #14 (release ruling executes)

| Item | Value |
|---|---|
| **When** | **Wed 2 Dec 2026 19:50:16 WIB** (`AppealUntil=1796215816`, ruling `release`, bond 100,000) |
| Command | `ExecuteRuling -args 14` (any key — use `payer`) |
| Expected | status `disputed` → `released`; payee +990,000; judge +110,000 (bond 100,000 + fee 10,000); escrowTotal −1,000,000; bondTotal −100,000 |
| Verify after | `GetInvoice(14)` + `GetStats()` + dashboard `/invoices/14` screenshot |
| Narration | Same S7 line (release variant): *"The keeper gets their GNOT minus the one-percent judge fee — and the judge gets their bond back plus that fee."* |
| Evidence | Add rows to ONCHAIN-EVIDENCE.md §B.3 |

Run S7 + B.3 in one session on 2 Dec evening (4 minutes apart). If either
`ExecuteRuling` is attempted early it must fail with `appeal window still
open` — that rejection is itself evidence; do not retry until the window
has passed.

## 3. S8 — ClaimRelease #10 (7-day timeout, no dispute)

| Item | Value |
|---|---|
| **When** | **Mon 7 Dec 2026 19:46:18 WIB** (`ReleaseAfter=1796647578`) |
| Command | `ClaimRelease -args 10` (**creator/payee** — only the payee may call) |
| Expected | status `paid` → `released`; payee (creator) +1,000,000; escrowTotal −1,000,000 |
| Verify after | `GetInvoice(10)` + `GetStats()` + dashboard `/invoices/10` screenshot |
| Narration | *"Seven days, no dispute — the keeper claims the escrow."* |
| Evidence | Add rows to ONCHAIN-EVIDENCE.md §B.9 |

## 4. S9 — ResolveExpiredDispute #11 (judge silent 7 days)

| Item | Value |
|---|---|
| **When** | **Mon 7 Dec 2026 19:46:32 WIB** (`DisputedAt + 7d = 1796647592`) |
| Command | `ResolveExpiredDispute -args 11` (payer or creator) |
| Expected | status `disputed` → `refunded`; payer +1,000,000 (full, no fee); escrowTotal −1,000,000 |
| Verify after | `GetInvoice(11)` + `GetStats()` + dashboard `/invoices/11` screenshot |
| Narration | *"And if a judge goes silent for seven days, either party can force a full refund. Funds can never lock forever."* |
| Evidence | Add rows to ONCHAIN-EVIDENCE.md §B.6 |

Run S8 + S9 in one session on 7 Dec evening (14 seconds apart — run S8
first, then S9). **Do NOT dispute or rule on #10/#11 before then** — any
new dispute would change the expected states.

## 5. Cutting v2 (before 10 Dec internal submit target)

1. Re-shoot the dashboard pages after 7 Dec (home, `/invoices`,
   `/invoices/9`, `/invoices/10`, `/invoices/11`, `/invoices/14`,
   `/agents`, gnoweb) — same Playwright script pattern as v1
   (`/tmp/pwcheck/shoot.cjs`).
2. Synthesize the S7/S8/S9 narration lines above (Deepgram, same voice
   `aura-asteria-en`; see `demo/BUILD.md`).
3. Append the new scenes after Scene 6 in the v1 timeline (or re-cut:
   S7 after Scene 4, S8/S9 after Scene 5 — editor's call), re-run the
   closing `GetStats()` solvency check on camera, and update the closing
   line counts (invoices/receipts) to the post-7-Dec values.
4. Re-verify the mp4 end-to-end (duration, 1280×720, H.264+AAC, audio
   present, full decode clean) before handing it to the parent.
5. Update ONCHAIN-EVIDENCE.md §B.3/§B.5/§B.6/§B.9/§B.12 with the new tx
   hashes + heights, and this file with the actual shoot times.
