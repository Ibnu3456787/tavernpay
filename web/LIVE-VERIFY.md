# TavernPay — LIVE verification record

**Date:** 30 Nov 2026, ~19:41–19:55 WIB (12:41–12:54 UTC)
**Realm:** `gno.land/r/g12anqc5cfe65ekt6mxne4fae27j6g9j89at7kzd/tavernpay`
**Chain:** Onyx testnet (`onyx-1`), RPC `https://rpc.onyx.testnets.gno.land:443`
**Gnoweb:** https://onyx.testnets.gno.land/r/g12anqc5cfe65ekt6mxne4fae27j6g9j89at7kzd/tavernpay
**Frontend:** `tavernpay/web/` (Next.js 16.4.6), prod server left running on `http://localhost:3000`
**Verdict: LIVE ✅** — all reads come from the on-chain realm; no "Demo data" anywhere.

> **Moving target — read this first.** A sibling agent was running live
> multi-wallet flows on the realm *during* this verification, so the chain
> state grew while I worked: GetStats went from all-zeros (19:41 WIB) to
> InvoiceCount 14 (19:54 WIB). Every snapshot below is timestamped; the
> "empty state" the task expected no longer exists — the pages now render
> the live *populated* state instead, which is a stronger verification.
> Where a number changed between two reads, the two reads are shown together
> so the drift is visible, not hidden.

## 1. Flip method

The flag is read in `src/lib/config.ts`:

```ts
export const REALM_DEPLOYED = process.env.TAVERNPAY_REALM_DEPLOYED === "1";
```

It is consumed **server-side only** (`src/lib/gno.ts` readers + `/api/status`).
There was no `.env*` file. Flip, two layers so the value is present at build
*and* at serve time:

1. Created `web/.env.local` (gitignored via `tavernpay/.gitignore` `.env.*`):
   `TAVERNPAY_REALM_DEPLOYED=1` (public testnet flag, not a secret).
2. Every build/serve command also ran with `TAVERNPAY_REALM_DEPLOYED=1` exported.

Start command (server left running):

```bash
cd ~/workspace/gnome-tavern/tavernpay/web
TAVERNPAY_REALM_DEPLOYED=1 npx next start -p 3000
```

## 2. Pre-flip re-verification (fixer work — confirmed true, not redone)

- `GAS_WANTED = 10_000_000` in `src/lib/config.ts` ✅
- `src/lib/gno.ts` calls the real DESIGN §3 API (`GetStats`, `ListInvoices`,
  `ListAgents`, `ListReceipts`, `GetInvoice`, `GetEscrowBalance` named only in
  comments) with Amino decoding via vendored `@gnojs/amino` (`decodeN`,
  `aminoPlain`, `vm/qeval_json` + `vm/qobject_json`) ✅
- `web/CONTRACT.md` is FINAL ✅ (edited once more by me, §5, to document the
  mock-fallback fix — see §5 below)
- `tsc --noEmit` clean before the flip ✅

## 3. Fixes made during this task (follow-ups from the mismatch-fixer)

### 3.1 MOCK-FALLBACK BUG — FIXED (was live, now fixed + proven)

**Bug:** `getInvoice()` on a missing id fell back to a mock invoice — a live
"not found" looked like sample data. Reproduced pre-fix (19:41 WIB, chain
all-zeros): `GET /api/invoices/1` returned
`{"source":"mock","notice":"The realm is deployed but the Onyx RPC did not
answer …","data":{"id":1,"memo":"Firewood delivery — expired unpaid",…}}`.

**Fix** (`src/lib/gno.ts`, `getInvoice()` only): a `GetInvoice` miss is now
disambiguated with a `GetStats()` liveness probe — if the chain answers, the
invoice genuinely does not exist and the getter returns
`{source:"live", data:null}`; mock is used only when the chain itself is
unreachable. `web/CONTRACT.md` updated (GetInvoice row + wiring paragraph)
to match; header comment in `gno.ts` updated.

**Other getters audited:** no `getAgent()` / `getReceipt()` single-item
getter exists in `gno.ts` (only the list getters + `getInvoice`), so there
was no other instance of the pattern. List getters (`getInvoices`,
`getAgents`, `getActivity`, `getEscrow`) are safe: an empty on-chain list
decodes to a live `[]`, and mock appears only on real RPC failure, with the
"unreachable" notice saying so.

**Proof post-fix:** `GET /api/invoices/999` →
`{"source":"live","data":null}`. The detail + receipt pages already had
honest empty states (`EmptyState "Invoice #999 not found"` /
`"Receipt for #999 not found"`), now reachable with live data — verified in
Playwright desktop + mobile (§7).

### 3.2 React #418 hydration error on /invoices/new — FIXED (found live-only)

**Found in Playwright run 1:** 1 page error on both viewports, only on
`/invoices/new`: `Minified React error #418`. Dev-mode diagnosis showed the
exact diff — the client rendered the `<div className="callout warn mt">`
("Realm not deployed yet") while the server rendered the `<form>` instead.

**Root cause:** `/invoices/new` branched on `config.REALM_DEPLOYED`, which
reads a non-`NEXT_PUBLIC_` env var. Next inlines such vars as `undefined`
in client bundles, so the client *always* saw "not deployed" while the
server saw the real flag. In mock mode both sides were `false`, so the bug
was invisible until the live flip.

**Fix** (`src/app/invoices/new/page.tsx`): the page no longer imports
`REALM_DEPLOYED`; it uses the existing `useChainStatus()` hook
(`GET /api/status`, server-side truth). First render (SSR and client) has
no warning; after mount the warning appears only in mock mode, never in
live mode. No other client code imports `REALM_DEPLOYED` (verified by grep —
only `src/lib/gno.ts` and `src/app/api/status/route.ts`, both server-side).

### 3.3 Missing favicon → console 404 — FIXED

**Found in Playwright run 1:** 1 console error (desktop): `Failed to load
resource: the server responded with a status of 404 (Not Found)`.
`curl /favicon.ico` → 404; the app had no icon at all.

**Fix:** added `src/app/icon.svg` (dark tavern tile + 🍺). Next serves it as
`/icon.svg` and links it in `<head>`; browsers no longer request
`/favicon.ico`. Verified: `/icon.svg` → 200, final Playwright run has 0
console errors.

## 4. Judge-bond wiring — VERIFIED (item 2)

- `src/lib/adena.ts` `judgeBondFor(amountUgnot)` = `max(amount/10, 100_000)`
  ugnot, exactly DESIGN §4. Unit-checked against the shipped source text:
  `1,000,000 → 100000`, `8,500,000 → 850000`, `50,000 → 100000` (floor),
  `20,000,000 → 2000000`, `999,999 → 100000`, `10,000,000 → 1000000` — all OK.
- `src/app/invoices/[id]/page.tsx` passes `judgeBondFor(inv.amountUgnot)` to
  `tavernWrites.resolveDispute` for **both** Rule buttons (release + refund),
  and the CLI box shows the same value. `resolveDispute` attaches it as
  `send: "${bondUgnot}ugnot"`; `demo-cli.ts` likewise uses
  `-send "${bondUgnot}ugnot"`.
- **Live proof:** Disputed invoice #14 (1 GNOT) renders the CLI box
  `… -func "RuleDispute" -send "100000ugnot" -args "14" -args "true" alice`
  — **100,000 ugnot for a 1 GNOT invoice**, as required (the 10% figure
  equals the floor here).

## 5. Escrow total source — VERIFIED (item 3)

- `GetEscrowBalance()` is **never called** for a figure: grep over `src/`
  finds it only in `gno.ts` comments, including the explicit note that it is
  NOT used because it returns the realm's whole balance.
- `getEscrow()` uses `GetStats().EscrowTotal` for `lockedUgnot` /
  `paidCount`, plus released/refunded sums over `ListInvoices(100)`.
  The home page renders those values from `/api/escrow`.
- **Live proof the premise is real:** at 19:54 WIB
  `GetEscrowBalance()` = **6,200,000** ugnot while `GetStats().EscrowTotal`
  = **4,000,000** — the whole-balance figure is 55% higher than escrow-only
  (allowance 2,000,000 + bond 200,000). The frontend shows the correct
  4 GNOT locked (see §6), not 6.2 GNOT.

## 6. Live-read verification (on-chain vs on-page)

### 6.1 Chain snapshots (gnokey, via `~/workspace/gnome-tavern/gnokey-retry.sh`)

`GetStats()` field order = DESIGN §1: InvoiceCount, PaidCount,
DisputedCount, ReleasedCount, RefundedCount, CancelledCount, EscrowTotal,
AllowanceTotal, BondTotal, RealmBalance, AgentCount, ReceiptCount.

| Time (WIB) | GetStats() | Note |
|---|---|---|
| 19:41 | `(0,0,0,0,0,0,0,0,0,0,0,0)` | Fresh state; `ListInvoices/Agents/Receipts` all empty slices |
| 19:43 | `(2,1,0,1,0,0,1000000,0,0,1000000,0,2)` | Sibling live flows started: #1 Released, #2 Paid |
| 19:47 | `(7,0,0,3,1,1,0,1000000,0,1000000,1,4)` | #6 created between two reads — race, converged at 7/7 on re-read |
| 19:54 | `(14,1,3,3,1,1,4000000,2000000,200000,6200000,2,8)` | Final snapshot |

Solvency invariant at 19:54: 4,000,000 + 2,000,000 + 200,000 = 6,200,000
= RealmBalance ✅. `GetEscrowBalance()` = 6,200,000 (whole balance, §5).

Gnoweb realm page: HTTP 200, renders TavernPay home content (title
`tavernpay · realm by g12a...7kzd - gno.land`), not a 404 — fetched by curl
19:54 WIB and by browser fetch 19:42 WIB (then showing invoice #1, the
first live invoice).

### 6.2 API vs chain (final snapshot, 19:54 WIB)

| Endpoint | Response (source) | Matches chain? |
|---|---|---|
| `/api/status` | `chainOk:true, network:"onyx-1", height:"1524618", realmDeployed:true` | ✅ |
| `/api/invoices` | `live`, 14 invoices, newest-first (#14 Disputed … #1 Released) | ✅ InvoiceCount 14 |
| `/api/invoices/1` | `live`, #1 "Barrel of ember ale - Winterfest order", Released, 1 GNOT | ✅ |
| `/api/invoices/999` | `live`, `data:null` | ✅ (fix §3.1) |
| `/api/agents` | `live`, 2 agents (`short-lived-bot` active, `buyer-bot` spent 1,000,000) | ✅ AgentCount 2 |
| `/api/activity` | `live`, 8 receipts, newest-first, payments only (`Paid`/`AgentPaid`) | ✅ ReceiptCount 8 |
| `/api/escrow` | `live`, `lockedUgnot:"4000000", paidCount:1, releasedTotalUgnot:"3000000", refundedTotalUgnot:"1000000"` | ✅ EscrowTotal 4M, PaidCount 1; released 3×1M, refunded 1×1M |

### 6.3 Home page vs chain (final Playwright run)

`Locked in escrow 4 GNOT · 1 invoices awaiting release` | `Open invoices 5`
| `Settled 4 · 3 GNOT released` | `Active agents 2` — all consistent with
the 19:54 GetStats (EscrowTotal 4M, PaidCount 1, Created 5, Paid+Released 4,
released 3 GNOT, 2 active agents). Banner on every data page:
**"● Live on Onyx testnet"**; **"Demo data" appears nowhere**.

## 7. tsc / build / smoke / Playwright

### 7.1 tsc + build (all with `TAVERNPAY_REALM_DEPLOYED=1`)

| Run | `tsc --noEmit` | `npm run build` |
|---|---|---|
| Pre-fix (flip only) | clean (exit 0) | green (exit 0), 12 static pages |
| Post getInvoice fix | clean (exit 0) | green (exit 0) |
| Post hydration + favicon fixes | clean (exit 0) | green (exit 0), 13 static pages (now incl. `/icon.svg`) |

### 7.2 Prod smoke (13 routes, `next start -p 3000`)

All **13/13 return 200**: `/`, `/invoices`, `/invoices/new`,
`/invoices/1`, `/agents`, `/activity`, `/receipts/1`, `/api/status`,
`/api/invoices`, `/api/invoices/1`, `/api/agents`, `/api/activity`,
`/api/escrow`. Extra probes also 200: `/invoices/999`, `/receipts/999`,
`/api/invoices/999`, `/api/invoices/2`. (Bare `/receipts` correctly 404s —
there is no index route, only `/receipts/[invoiceId]`.)

### 7.3 Playwright (chromium-1255 headless, `playwright-core` in `/tmp/pwcheck`)

| Run | Desktop 1280×800 | Mobile 390×844 |
|---|---|---|
| #1 (flip only) | 1 console err (favicon 404), 1 page err (#418 on `/invoices/new`), 0 failed req, 0 overflow | 0 console err, 1 page err (#418), 0 failed req, 0 overflow |
| #2 (per-route attribution) | #418 isolated to `/invoices/new`; 404 isolated to `/` (favicon); 5× `ERR_ABORTED` on `/invoices` were navigation-abort artifacts of the script (previous page's in-flight fetches), not app failures | — |
| #3 FINAL (fresh context per route, after all fixes) | **0 console errors, 0 page errors, 0 failed requests, 0 overflow** on all 9 routes | **0 / 0 / 0 / 0** on all 9 routes |

Final run also verified in-browser: live banner on all data pages, no
"Demo data", real invoice #1 renders, `/invoices/999` renders the not-found
state, `/invoices/new` shows no realm warning.

Screenshots: `web/live-verify/` — `home-desktop-final.png`,
`home-mobile-final.png`, `invoice-999-desktop-final.png`,
`invoice-999-mobile-final.png` (plus pre-fix `home-*.png` /
`invoice-999-*.png` from run #1).

## 8. GnoKey-only functions — audit (item 4)

`ClaimRelease`, `Appeal`, `ExecuteRuling`, `ResolveExpiredDispute`,
`FundAgent`, `WithdrawAgent` have **no Adena UI and no dead buttons**:

- `tavernWrites` (`src/lib/adena.ts`) exposes only the 9 wired writes
  (CreateInvoice, Pay, PayAsAgent, ConfirmDelivery, OpenDispute,
  RuleDispute, RegisterAgent, RevokeAgent, CancelInvoice). Pages only call
  those: `/invoices/new` → CreateInvoice; `/invoices/[id]` → Pay /
  Pay-as-agent / Cancel / Confirm delivery / Open dispute / Rule
  (release|refund); `/agents` → Register / Revoke.
- `demo-cli.ts` likewise covers only the 9 wired writes — the 6
  gnokey-only functions have **no CLI command helper in the UI either**.
- The only in-UI mention is one informational sentence on the `[id]` page
  (Paid state, payee only): *"you can claim the release after the 7-day
  timeout (gnokey ClaimRelease)"* — text, not a button, and it shows **no
  command** to run.
- **Gap recorded:** a judge/user who needs ClaimRelease/Appeal/
  ExecuteRuling/ResolveExpiredDispute/FundAgent/WithdrawAgent gets no
  copy-paste command from the UI; those commands live only in the demo
  script/video path (per CONTRACT.md). Recommend adding them to
  `demo-cli.ts` + surfacing them on the relevant pages (labelled CLI-only)
  before the demo video is cut — but no dead buttons exist today.

## 9. Adena writes — UNTESTED LIVE (as before)

No Adena write was attempted in the VM (no desktop browser, no extension).
`src/lib/adena.ts` + the 9 wired buttons are verified by code inspection
only (SDK 0.1.3 types, `GAS_WANTED` 10M, bond attached on RuleDispute).
First live write test must happen on a machine with Adena installed.

## 10. Files changed in this task

| File | Change |
|---|---|
| `web/.env.local` | **New.** `TAVERNPAY_REALM_DEPLOYED=1` (the flip) |
| `web/src/lib/gno.ts` | `getInvoice()`: live-`null` for missing ids via `GetStats()` liveness probe; header comment updated |
| `web/CONTRACT.md` | GetInvoice row + wiring paragraph document the live-null rule |
| `web/src/app/invoices/new/page.tsx` | Realm warning now driven by `/api/status` (`useChainStatus`), not client-side `REALM_DEPLOYED` (fixes #418) |
| `web/src/app/icon.svg` | **New.** Favicon (fixes console 404) |
| `web/LIVE-VERIFY.md` | **New.** This record |
| `web/live-verify/*.png` | **New.** Playwright screenshots |

**Not touched:** `docs/ONCHAIN-EVIDENCE.md`, `demo/DEMO-SCRIPT.md`, no deploys,
no repo/push, no submits. Read-only chain access + local build/serve only.
