# REPO-CHECKLIST — TavernPay (ready for `git init` + push)

**Status 30 Nov 2026: realm submitted to Onyx testnet, PARKED awaiting pkg-approver enablement (inert policy) — NOT live.** This checklist covers repo readiness only; it does not claim the realm is live. See [`DEPLOY.md`](DEPLOY.md) §3–4.

## Tree — ready

- [x] `README.md` (root) — showcase README, honest parked status, deploy height 1523944 + tx hash, architecture diagram, local-run instructions
- [x] `docs/DESIGN-tavernpay.md` — full realm spec (single source of truth)
- [x] `docs/ARCHITECTURE.md` — mechanism deep-dive, invariants, security, gas/deposit numbers
- [x] `docs/ONCHAIN-EVIDENCE.md` — deploy proof (real) + live-flow tables (empty, "pending enablement" — no hashes invented)
- [x] `demo/DEMO-SCRIPT.md` — multi-wallet shoot plan, exact `gnokey` commands, narration, shot list; time-locked scenes (48 h / 7 d) scheduled as follow-ups
- [x] `LICENSE` — MIT, ModtDoctor Team
- [x] `.gitignore` — node_modules, .next, keys/, .env*, *.log, .DS_Store
- [x] `realm/` — `tavernpay.gno` + `render.gno` + `tavernpay_test.gno` + `LOCAL-VERIFY.md` (16/16 tests, 19/19 local flows)
- [x] `deploy/` — production files only (the exact bytes submitted at height 1523944); copy-only, never edit here
- [x] `web/` — Next.js 16 dashboard (typecheck + build green, mock data until live flip)
- [x] `DEPLOY.md` + `STATUS.md` — deploy record + build timeline

## Before `git init` + push (parent / coordinator)

- [ ] Verify no secret is in the tree: `grep -ri "mnemonic\|private key\|seed phrase" --exclude-dir=node_modules .` — **keys live in `~/workspace/gnome-tavern/keys/` (mode 600) and are gitignored via `keys/`; confirm no key file was ever copied under `tavernpay/`**
- [ ] Confirm `web/node_modules/` is ignored (it is — `.gitignore`) and will not be committed; same for `.next/`, `tsconfig.tsbuildinfo`
- [ ] Decide remote name + visibility: public repo (hackathon judges need it), e.g. `github.com/Ibnu3456787/tavernpay` (parent creates the repo via browser — **do not create/push from here**)
- [ ] `git init && git add . && git status` — review the staged list once; `git commit` + `git push`

## Before the DoraHacks submit (blocked on enablement — do not skip)

- [ ] Realm enabled by a pkg-approver (DEPLOY.md §4) — verify with Step 0 gate check in `demo/DEMO-SCRIPT.md`
- [ ] Live flows run + [`docs/ONCHAIN-EVIDENCE.md`](docs/ONCHAIN-EVIDENCE.md) §B filled with real tx hashes/heights
- [ ] Demo video recorded per `demo/DEMO-SCRIPT.md` (incl. follow-up shoots S7–S9 at 48 h / 7 d) — replace the placeholder link in `README.md` and add the DoraHacks build link
- [ ] Flip `TAVERNPAY_REALM_DEPLOYED=1` and re-verify the frontend against the live realm (read-only first, then Adena writes on a machine with the extension)

## Known issues to fix before the live flip (NOT blockers for pushing the repo)

- [x] **`web/src/lib/config.ts`: `GAS_WANTED = 2,000,000` was too low.** Measured locally, realm calls use 4.3M–9.1M gas; the first `CreateInvoice` at 2M failed out-of-gas (used 4,917,331). **FIXED 30 Nov ~19:xx WIB — raised to 10,000,000** (demo script already uses 10M).
- [x] **`web/CONTRACT.md` was a pre-design DRAFT and `web/src/lib/gno.ts` called its names.** **FIXED 30 Nov ~19:xx WIB** — CONTRACT.md is FINAL; `gno.ts` now calls the real API with Amino decoding; `adena.ts` + `demo-cli.ts` + pages reconciled together (`ConfirmDelivery`, `OpenDispute`/`RuleDispute` with judge bond, `CancelInvoice`, `CreateInvoice(amount, memo, judge, expiryHours)`). `tsc --noEmit` clean, prod build green.
- [x] **`docs/DESIGN-tavernpay.md` §3 listed `runtime.AssertOriginCall()` for `Pay`/`RuleDispute`; the realm code deliberately omits it.** **FIXED 30 Nov ~19:xx WIB** — the §3 lines now match the code (`IsUserCall()` only, with the why); see `realm/tavernpay.gno` lines ~227–240 and `docs/ARCHITECTURE.md` §5.
- [ ] Demo video link + DoraHacks build link are placeholders in `README.md` — fill on recording/submission.
- [ ] Adena writes untested live (no desktop browser in VM) — first live test on a machine with Adena installed; `gnokey` CLI is the demo-video path until then.
