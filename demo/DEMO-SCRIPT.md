# DEMO SCRIPT — TavernPay (multi-wallet testnet shoot)

**Purpose:** film every TavernPay flow on the real Onyx testnet, with real `gnokey` transactions, for the Gnome Tavern Hackathon demo video (and to fill [`docs/ONCHAIN-EVIDENCE.md`](../docs/ONCHAIN-EVIDENCE.md) §B).

> **✅ REALM IS LIVE (30 Nov ~19:45 WIB).** Re-submitted with the default 100M ugnot ceiling (tx `vxSg/DX70KWzCJ+Ax/aIgr5mOnfQek0RuEDmA+JrAu0=`, height 1524336); gpao auto-enabled it. Gate check (Step 0) must still pass before filming. Local `gnodev` footage may only ever be labelled "local test chain", never Onyx.
>
> **Testnet only, no real money.** All keys below are fresh throwaway testnet keys, funded from alice's faucet GNOT. **NEVER show a mnemonic / seed / private key on camera or in the video.** Create keys off-camera (or with the terminal output cropped), fund them, then film only `maketx call` / `query` commands. Keep the key files in `keys/` (gitignored) and delete them after the shoot.

## Facts sheet (read aloud / on-screen where noted)

| Item | Value |
|---|---|
| Realm | `gno.land/r/g12anqc5cfe65ekt6mxne4fae27j6g9j89at7kzd/tavernpay` |
| Chain / RPC | `onyx-1` · `https://rpc.onyx.testnets.gno.land:443` |
| Gnoweb (once enabled) | https://onyx.testnets.gno.land/r/g12anqc5cfe65ekt6mxne4fae27j6g9j89at7kzd/tavernpay |
| Deploy height / tx | 1524336 · `vxSg/DX70KWzCJ+Ax/aIgr5mOnfQek0RuEDmA+JrAu0=` (live submission; first attempt 1523944 parked on a 3.5M deposit ceiling — superseded) |
| Demo invoice size | **1 GNOT = 1,000,000 ugnot** (except the cancel demo: 0.5 GNOT) |
| Judge bond (1 GNOT invoice) | **100,000 ugnot** (0.1 GNOT — the floor binds: `max(1,000,000/10, 100,000)`) |
| Judge fee on executed ruling | **10,000 ugnot** (1% of 1 GNOT) |
| Appeal slash split | Payer gets 1,000,000 + 50,000 · payee gets 50,000 · judge gets 0 |
| Gas for every call | `-gas-fee 10000ugnot -gas-wanted 10000000` (measured locally: calls use 4.3M–9.1M; 2M fails out-of-gas) |
| Timeouts | Release 7 days · appeal window 48 h · judge silence 7 days — **scenes needing them are follow-up shoots, not same-day** |

## Step 0 — Gate check (do this first, on camera)

```sh
export PATH="$HOME/go/bin:$HOME/.local/go/bin:$PATH"
cd ~/workspace/gnome-tavern
./gnokey-retry.sh query vm/qrender --data 'gno.land/r/g12anqc5cfe65ekt6mxne4fae27j6g9j89at7kzd/tavernpay:' -remote https://rpc.onyx.testnets.gno.land:443
./gnokey-retry.sh query vm/qeval --data 'gno.land/r/g12anqc5cfe65ekt6mxne4fae27j6g9j89at7kzd/tavernpay.GetStats()' -remote https://rpc.onyx.testnets.gno.land:443
```

- **Expected (enabled):** `qrender` returns the `# 🍺 TavernPay` home page; `qeval` returns a `Stats` struct (all zeros at first — no invoices yet).
- **If you get "package not found" / gnoweb 404:** the realm is still parked. **Stop. Do not film.** Go back to the enablement request (DEPLOY.md §4).

Record the starting stats in the evidence sheet — every later scene's "before → after" is checked against `GetStats()`.

## Prep — keys + funding (OFF camera, before the shoot)

Five roles, five keys. Use `gnokey` in `~/workspace/gnome-tavern/` (where `gnokey-retry.sh` lives). **Create each key off-camera; never display mnemonics.** (Local-verify used these same role names on `gnodev` — reuse the names, generate *fresh* testnet keys; do not reuse the local mnemonics.)

```sh
export PATH="$HOME/go/bin:$HOME/.local/go/bin:$PATH"
cd ~/workspace/gnome-tavern
# -- create one key per role (accept the defaults; store mnemonics in keys/, mode 600, OFF camera) --
./gnokey-retry.sh add creator    # payee — creates invoices
./gnokey-retry.sh add payer      # human payer
./gnokey-retry.sh add judge      # fixed judge for every demo invoice
./gnokey-retry.sh add owner      # agent owner
./gnokey-retry.sh add agent      # the AI agent (its own signing key)
# -- note each address (the query path takes a bech32 ADDRESS, not a key name): --
./gnokey-retry.sh query auth/accounts/<creator-addr>   # repeat per key; get addresses from `./gnokey-retry.sh list`
```

Fund each key from alice (alice holds ~94.78 GNOT after the deploy + enable). `maketx send` syntax verified 30 Nov 2026 via `maketx send --help` (`send [flags] <key-name or address>`, flags `-to` / `-send` / `-gas-fee` / `-gas-wanted` / `-chainid` / `-remote` / `-insecure-password-stdin`) — the form below matches it:

```sh
# fund: creator 2 GNOT, payer 10 GNOT, judge 2 GNOT, owner 5 GNOT, agent 1 GNOT (gas only — the agent never pays from its own balance)
./gnokey-retry.sh maketx send -to <creator-addr> -send 2000000ugnot  -gas-fee 10000ugnot -gas-wanted 10000000 -chainid onyx-1 -remote https://rpc.onyx.testnets.gno.land:443 -insecure-password-stdin alice
./gnokey-retry.sh maketx send -to <payer-addr>   -send 10000000ugnot -gas-fee 10000ugnot -gas-wanted 10000000 -chainid onyx-1 -remote https://rpc.onyx.testnets.gno.land:443 -insecure-password-stdin alice
./gnokey-retry.sh maketx send -to <judge-addr>   -send 2000000ugnot  -gas-fee 10000ugnot -gas-wanted 10000000 -chainid onyx-1 -remote https://rpc.onyx.testnets.gno.land:443 -insecure-password-stdin alice
./gnokey-retry.sh maketx send -to <owner-addr>   -send 5000000ugnot  -gas-fee 10000ugnot -gas-wanted 10000000 -chainid onyx-1 -remote https://rpc.onyx.testnets.gno.land:443 -insecure-password-stdin alice
./gnokey-retry.sh maketx send -to <agent-addr>   -send 1000000ugnot  -gas-fee 10000ugnot -gas-wanted 10000000 -chainid onyx-1 -remote https://rpc.onyx.testnets.gno.land:443 -insecure-password-stdin alice
# verify each balance landed before filming (address, not key name):
./gnokey-retry.sh query auth/accounts/<addr> -remote https://rpc.onyx.testnets.gno.land:443
```

**Key passwords:** `gnokey` prompts for a password per key. Use one shared throwaway password for all five demo keys (e.g. `devpass123`, the same as the local loop) and pipe it with `printf 'devpass123\n' | … -insecure-password-stdin <key>` exactly as in the deploy command — do not type it on camera; keep it out of the video's audio. (Alice's key already uses `devpass123`.)

**Command template for every scene below** (fill in `<func>`, `<args>`, `<send>`, `<key>`):

> **⚠️ `-args` is REPEATABLE — one flag per argument** (verified live 30 Nov: a single space-separated `-args "1000000 \"…\" <judge> 168"` fails with `wrong number of arguments in call to CreateInvoice: want 5 got 2`). Use `-args "1000000" -args "memo" -args "<judge-addr>" -args "168"`, never one combined string.

```sh
printf 'devpass123\n' | ./gnokey-retry.sh maketx call \
  -pkgpath "gno.land/r/g12anqc5cfe65ekt6mxne4fae27j6g9j89at7kzd/tavernpay" \
  -func "<func>" [-send "<amount>ugnot"] -args "<arg1>" [-args "<arg2>" ...] \
  -gas-fee 10000ugnot -gas-wanted 10000000 \
  -chainid onyx-1 -remote https://rpc.onyx.testnets.gno.land:443 \
  -insecure-password-stdin <key>
# after every tx: capture the returned hash + height, then verify with:
./gnokey-retry.sh query vm/qeval --data 'gno.land/r/g12anqc5cfe65ekt6mxne4fae27j6g9j89at7kzd/tavernpay.GetInvoice(<id>)' -remote https://rpc.onyx.testnets.gno.land:443
./gnokey-retry.sh query vm/qeval --data 'gno.land/r/g12anqc5cfe65ekt6mxne4fae27j6g9j89at7kzd/tavernpay.GetStats()' -remote https://rpc.onyx.testnets.gno.land:443
```

**Invoice numbering:** invoice ids are sequential from 1 on the live realm (fresh state). The script assumes scenes run in order and ids land as #1, #2, … — **check the actual returned id after every `CreateInvoice` and use that id in the following steps**, don't trust the script's numbering blindly. (The local verify ran 8 invoices; testnet starts at 1.)

---

## Scene 1 — Human pay → confirm delivery (the happy path) [~2 min]

**Story:** Mira the tavern-keeper bills a customer 1 GNOT for a barrel of ember ale. The customer pays; the money sits in escrow, *not* with Mira. Delivery confirmed → escrow releases.

| Step | Command (key) | Expected on-chain result |
|---|---|---|
| 1a. Create invoice #1 | `-func "CreateInvoice" -args "1000000" -args "Barrel of ember ale — Winterfest order" -args "<judge-addr>" -args "168"` (creator) | Returns id `1`; `GetInvoice(1)`: `Creator=<creator>`, `Amount=1000000`, `Status="created"`, `Judge=<judge>` |
| 1b. Pay #1 | `-func "Pay" -send "1000000ugnot" -args "1"` (payer) | `Status="paid"`, `Payer=<payer>`, `PaidAt` set; escrowTotal 0 → 1,000,000; receipt #1 (`Agent=""`) |
| 1c. Confirm delivery | `-func "ConfirmDelivery" -args "1"` (payer) | `Status="released"`; creator +1,000,000 (net of gas); escrowTotal → 0 |

**Narration:** *"Get paid in GNOT. Mira sends an invoice — one GNOT, ember ale, judge fixed up front. The customer pays, but the money doesn't go to Mira. It locks in escrow on-chain. Delivery confirmed — and only then does the escrow release. No trust, no middleman."*

**Shots:** terminal (1a–1c) → `GetInvoice(1)` after each step → dashboard `/invoices/1` showing `Released` → gnoweb realm page.

## Scene 2 — Wrong amount + double-pay are rejected [~1 min]

**Story:** the same protections that make escrow trustworthy — you cannot overpay, underpay, or pay twice.

| Step | Command (key) | Expected on-chain result |
|---|---|---|
| 2a. Create invoice #2 | `-func "CreateInvoice" -args "1000000" -args "Second barrel" -args "<judge-addr>" -args "168"` (creator) | id `2`, `Status="created"` |
| 2b. Pay wrong amount | `-func "Pay" -send "999999ugnot" -args "2"` (payer) | **Rejected:** `wrong amount: sent 999999, expected 1000000`. No funds move; invoice still `created` |
| 2c. Pay correct amount | `-func "Pay" -send "1000000ugnot" -args "2"` (payer) | `Status="paid"` |
| 2d. Pay again | `-func "Pay" -send "1000000ugnot" -args "2"` (payer) | **Rejected:** `invoice not payable` |

**Narration:** *"Try to pay one ugnot short — rejected. Pay the right amount, then try to pay again — rejected. Exact amount, single payment, enforced by the realm itself."*

**Shots:** terminal showing both rejection messages full-screen (pause on each) → `GetInvoice(2)` still `paid` once.

> Leave invoice #2 `paid` — it becomes the dispute invoice in Scene 4. Do **not** confirm delivery on #2.

## Scene 3 — The AI agent pays (the edge Tavern Wagers doesn't have) [~2.5 min]

**Story:** the owner registers an agent called `buyer-bot` with a 2.5 GNOT spend limit, funds it with 2 GNOT, and the agent pays invoice #3 by itself — no human key, no new funds attached.

| Step | Command (key) | Expected on-chain result |
|---|---|---|
| 3a. Register agent | `-func "RegisterAgent" -args "<agent-addr>" -args "buyer-bot" -args "2500000" -args "720"` (owner) | `GetAgent(<agent>)`: `Owner=<owner>`, `SpendLimit=2500000`, `Funded=0`, `Spent=0`, `Revoked=false` |
| 3b. Fund agent | `-func "FundAgent" -send "2000000ugnot" -args "<agent-addr>" -args "2000000"` (owner) | `Funded` 0 → 2,000,000; allowanceTotal 0 → 2,000,000 |
| 3c. Create invoice #3 | `-func "CreateInvoice" -args "1000000" -args "Agent order — 2 kegs" -args "<judge-addr>" -args "168"` (creator) | id `3`, `Status="created"` |
| 3d. Agent pays | `-func "PayAsAgent" -args "3"` (agent — **no `-send`**) | `Status="paid"`, `Payer=<owner>`, `Agent=<agent>`; `Spent` 0 → 1,000,000; allowanceTotal → 1,000,000; escrowTotal → 2,000,000 (#2 + #3); receipt with `Agent` set |
| 3e. Owner confirms (as payer) | `-func "ConfirmDelivery" -args "3"` (owner) | `Status="released"`; creator +1,000,000; escrowTotal → 1,000,000 (#2 still locked) |

**Narration:** *"Now the part no rival has. An AI agent, registered on-chain with a spend limit of two-point-five GNOT and a thirty-day expiry. The owner funds it once — two GNOT. The agent pays the invoice itself, from its allowance, no human involved. It can never exceed its limit, and the owner can revoke it in one call. Every agent payment leaves its own on-chain receipt."*

**Shots:** terminal (3a–3e) → dashboard `/agents` showing `buyer-bot`, limit bar 1,000,000 / 2,500,000 → receipt page for #3 showing `Agent: buyer-bot`.

## Scene 4 — Dispute → ruling → appeal → judge slashed (the bonded judge) [~3 min]

**Story:** invoice #2 (paid in Scene 2, still escrowed) is disputed. The judge rules "release" and stakes 0.1 GNOT. The payer appeals inside the window — the judge loses the whole bond, split between the two parties.

| Step | Command (key) | Expected on-chain result |
|---|---|---|
| 4a. Open dispute on #2 | `-func "OpenDispute" -args "2" -args "Ale never arrived"` (payer) | `Status="disputed"`, `DisputedAt` set, `Reason` stored |
| 4b. Judge rules release + bond | `-func "RuleDispute" -send "100000ugnot" -args "2" -args "true"` (judge) | `Ruling="release"`, `JudgeBond=100,000`, bondTotal 0 → 100,000, `AppealUntil = RuledAt + 48h`. **No funds move yet.** |
| 4c. Appeal | `-func "Appeal" -args "2"` (payer, inside 48 h) | `Status="refunded"`; **payer +1,050,000** (1,000,000 + 50,000); **creator +50,000**; **judge +0** (loses the 100,000 bond); escrowTotal → 0; bondTotal → 0 |

**Narration:** *"Here's the fix for the rival's weakness. Tavern Wagers' judges can collude for free — their bond only punishes players. Here the judge stakes the bond. Rule wrong, get appealed, lose a tenth of a GNOT. The payer gets their GNOT back plus half the bond; the keeper gets the other half; the judge gets nothing. A judge who rules honestly has nothing to fear — and one who doesn't, pays."*

**Shots:** terminal (4a–4c) → `GetInvoice(2)` after each step (highlight `JudgeBond`, then `refunded`) → on-screen money split graphic: payer 1.05 / payee 0.05 / judge 0 → dashboard `/invoices/2` showing `Refunded`.

## Scene 5 — Cancel + revoke + withdraw (owner control) [~1.5 min]

**Story:** an unpaid invoice is cancelled (nothing to refund — nothing was locked), and the agent is revoked but the owner's unspent money is never trapped.

| Step | Command (key) | Expected on-chain result |
|---|---|---|
| 5a. Create invoice #4 | `-func "CreateInvoice" -args "500000" -args "Cancelled order" -args "<judge-addr>" -args "168"` (creator) | id `4`, `Status="created"` |
| 5b. Cancel #4 | `-func "CancelInvoice" -args "4"` (creator) | `Status="cancelled"`; no funds move |
| 5c. Pay cancelled #4 | `-func "Pay" -send "500000ugnot" -args "4"` (payer) | **Rejected:** `invoice not payable` |
| 5d. Revoke agent | `-func "RevokeAgent" -args "<agent-addr>"` (owner) | `Revoked=true` |
| 5e. Agent tries to pay #5 (create it first, 1 GNOT) | `-func "CreateInvoice" -args "1000000" -args "After revoke" -args "<judge-addr>" -args "168"` (creator) then `-func "PayAsAgent" -args "5"` (agent) | **Rejected:** `agent revoked` |
| 5f. Withdraw unspent | `-func "WithdrawAgent" -args "<agent-addr>" -args "1000000"` (owner) | Owner +1,000,000 (funded 2M − spent 1M); `Funded` 2,000,000 → 1,000,000; allowanceTotal → 0 |

**Narration:** *"Cancel before payment — nothing was ever locked, so nothing needs refunding. And revoking the agent is instant — but revocation never traps the owner's money. The unspent GNOT comes straight back."*

**Shots:** terminal (5a–5f) → dashboard `/agents` showing `buyer-bot` revoked, `Funded` 1,000,000 → `GetStats()` final for the day.

## Scene 6 — The dashboard (read-only, no wallet) [~1 min]

**Story:** a judge can verify everything in 30 seconds without a wallet.

**Shots:** browser → frontend home (live stats: escrow locked, released/refunded counts) → `/invoices` list with statuses → `/invoices/2` dispute detail → `/receipts/3` shareable receipt → gnoweb realm page (`Render` home + `invoice/2`). Narration over the top; no terminal in this scene.

**Narration:** *"And a judge doesn't need a wallet to check any of this. The dashboard reads the chain directly — every invoice, every receipt, every GNOT locked in escrow. The code is public, the deployment is public, the settlements are public."*

> **Only film Scene 6 against the live realm** (flip `TAVERNPAY_REALM_DEPLOYED=1` first). If the flip hasn't happened, film the dashboard with its honest "Demo data" banner visible and say so — never present mock data as live.

## Follow-up shoots (time-locked — cannot be filmed same-day)

> **Shoot plan with exact dates, times, commands and v2-cut steps:
> [`demo/FOLLOWUPS.md`](../demo/FOLLOWUPS.md).** v1 video (Scenes 1–6 +
> live invoice #15) is cut: `demo/tavernpay-demo.mp4` (2:02, 30 Nov 2026).
> v2 appends these scenes and is due before the 10 Dec internal submit
> target.

These flows are proven in `gno test` (time-travel) but need real time to pass on testnet. Schedule them; do not fake them with local footage presented as testnet.

| Shoot | When | Scene | Expected result |
|---|---|---|---|
| **S7 — Ruling executes** | **48 h+ after Scene 4's ruling** (or a fresh dispute+ruling pair) | Fresh invoice → pay → dispute → judge rules `refund` + 0.1 GNOT bond → wait 48 h → `ExecuteRuling` (any key) | `refunded`; payer +990,000; judge +110,000 (bond + 1% fee); escrow −1,000,000; bond −100,000 |
| **S8 — ClaimRelease** | **7 d+ after a payment with no dispute** | Fresh invoice → pay → wait 7 d → `ClaimRelease` (payee) | `released`; payee +1,000,000; escrow −1,000,000 |
| **S9 — Judge silence → refund** | **7 d+ after a dispute with no ruling** | Fresh invoice → pay → dispute → judge never rules → wait 7 d → `ResolveExpiredDispute` (either party) | `refunded`; payer +1,000,000 (full, no fee) |

**Narration (S7):** *"Nobody appealed in forty-eight hours, so anyone can execute the ruling. The payer gets their GNOT back minus the one-percent judge fee — and the judge gets their bond back plus that fee. Honest judging pays."*
**Narration (S8/S9):** *"Seven days, no dispute — the keeper claims the escrow. And if a judge goes silent for seven days, either party can force a full refund. Funds can never lock forever."*

## Wrap — evidence capture (after every scene, before editing)

After each scene, record in [`docs/ONCHAIN-EVIDENCE.md`](../docs/ONCHAIN-EVIDENCE.md) §B: tx hash + height + the before→after state you verified with `GetInvoice`/`GetAgent`/`GetStats`. **Copy hashes from terminal output, never from memory.** Then run the closing check:

```sh
./gnokey-retry.sh query vm/qeval --data 'gno.land/r/g12anqc5cfe65ekt6mxne4fae27j6g9j89at7kzd/tavernpay.GetStats()' -remote https://rpc.onyx.testnets.gno.land:443
# assert: RealmBalance == EscrowTotal + AllowanceTotal + BondTotal (solvency invariant, live)
```

**Final on-screen line (after Scene 6):** *"TavernPay — humans send invoices, AI agents pay them, escrow releases on delivery or refunds on dispute. On Gno.land, on the Onyx testnet, verified on-chain."*

## Shot list (checklist for the editor)

- [ ] Step 0 gate check on camera (qrender + GetStats)
- [ ] Scene 1: terminal 1a–1c + GetInvoice(1) after each step + dashboard Released
- [ ] Scene 2: both rejection messages full-screen + GetInvoice(2)
- [ ] Scene 3: terminal 3a–3e + agents page limit bar + receipt #3 with Agent set
- [ ] Scene 4: terminal 4a–4c + GetInvoice(2) bond → refunded + money-split graphic
- [ ] Scene 5: terminal 5a–5f + agents page revoked + final GetStats
- [ ] Scene 6: dashboard read-only tour + gnoweb realm page
- [ ] S7/S8/S9 follow-ups (48 h / 7 d) — separate dates, same checklist
- [ ] Closing GetStats solvency check on camera
- [ ] No mnemonic, seed, password, or private key visible or audible in any take
