# TavernPay — Deploy Record (Onyx testnet, `onyx-1`)

> ✅ **RESOLVED — realm is LIVE.** Live since 30 Nov 2026 ~19:45 WIB. Re-submitted with the default 100,000,000 ugnot deposit ceiling (tx `vxSg/DX70KWzCJ+Ax/aIgr5mOnfQek0RuEDmA+JrAu0=`, height **1524336**); gpao auto-enabled it within ~2 min (`qpkgmeta_json` status `live`). Diagnosis proven: the old 3,500,000 ugnot max-deposit ceiling was too low — the deposit is priced on realm-storage bytes at 100 ugnot/byte, and the realm needed ~4,819,200 ugnot. Total charged 5,019,200 ugnot (200,000 gas fee + 4,819,200 storage deposit). The parked episode below (Attempt 2, §4) is history — kept for the record. Live flows ran on-chain 30 Nov ~19:41–19:47 WIB, the 1-hour expiry rejections ran 20:48 WIB, the demo video is recorded, the repo is public, and the DoraHacks Build is submitted ([https://dorahacks.io/build/52721](https://dorahacks.io/build/52721), Under Review). All tx hashes in [`docs/ONCHAIN-EVIDENCE.md`](docs/ONCHAIN-EVIDENCE.md) §A–B.12, copied from terminal output, never invented.

## 1. Realm (verified)

- Path: `gno.land/r/g12anqc5cfe65ekt6mxne4fae27j6g9j89at7kzd/tavernpay`
- Source: `tavernpay/realm/` (tavernpay.gno 22,863 B + render.gno 5,167 B + tavernpay_test.gno 37,615 B)
- Design: `tavernpay/docs/DESIGN-tavernpay.md`
- Tests (independently re-run by coordinator 30 Nov): `gno fmt` clean, `gno lint` clean, `gno test` **16/16 pass**. Local gnodev verification: **19/19 flows pass** (`realm/LOCAL-VERIFY.md`), solvency invariant holds live locally (RealmBalance 1,100,000 = escrow 1,000,000 + allowance 0 + bond 100,000).
- Deployer: alice `g12anqc5cfe65ekt6mxne4fae27j6g9j89at7kzd` (faucet-funded 100 GNOT; balance after the successful deploy: 94,780,800 ugnot — 100M minus the 5,019,200 ugnot total charged).

## 2. Deploy attempts

### Attempt 1 — from `realm/` (FAILED, simulation out-of-gas)
- Gas used (sim): 86,526,938 vs gas-wanted 20,000,000 (chain suggested 90,853,285).
- Root cause (proven in `gno-src`): `gnokey maketx addpkg` reads the pkgdir with `MPUserAll` — **no filter, test files included**. `tavernpay_test.gno` (37,615 B) was shipped in the tx. Fix: prod-only dir (below).

### Attempt 2 — from `deploy/` (TX SUCCEEDED, package PARKED — history)
- `tavernpay/deploy/` = production files only (tavernpay.gno + render.gno + gnomod.toml; 28,030 B). Tests stay in `realm/`; keep `deploy/` in sync by copy, never edit there.
- Command:
```sh
export PATH="$HOME/go/bin:$HOME/.local/go/bin:$PATH"
printf 'devpass123\n' | ./gnokey-retry.sh maketx addpkg \
  -pkgpath "gno.land/r/g12anqc5cfe65ekt6mxne4fae27j6g9j89at7kzd/tavernpay" \
  -pkgdir ~/workspace/gnome-tavern/tavernpay/deploy \
  -gas-fee 200000ugnot -gas-wanted 100000000 \
  -max-deposit 3500000ugnot \
  -chainid onyx-1 -remote https://rpc.onyx.testnets.gno.land:443 \
  -insecure-password-stdin alice
```
- Result: **OK!** TX HASH `yWWl0f8nOzt62REJV4pa1PnOmP1jMP84EE96rJ/KYF8=` (hex `c965a5d1ff273b3b7ad91109578a5ad4f9ce98fd6330ff38104f7aac9fca605f`), **height 1523944**, gas used 38,346,702, fee 200,000 ugnot charged, tx log `msg:0,success:true`.
- BUT: the package was NOT live at that point — `qrender`/`qeval` → `package not found`, gnoweb 404, and NO storage deposit was charged (balance 99,800,000 = 100M − 200k fee only).

### Attempt 3 — re-submit with default ceiling (LIVE ✅)
- Diagnosis (ENABLEMENT.md §4, proven from chain + gpao source): the storage deposit is priced on **realm-storage bytes at 100 ugnot/byte**, not source bytes. The old 3,500,000 ugnot ceiling covered only 35,000 bytes; the realm needed **~4,819,200 ugnot** of deposit. gpao had already PASSED the package (gpas "passed" 2026-11-30T12:14:20Z) but its enable attempts failed on the deposit shortfall and were abandoned after 3 retries.
- Command: same as Attempt 2 but `-max-deposit 100000000ugnot` (the chain default; only the actual deposit is charged).
- Result: **OK!** TX HASH `vxSg/DX70KWzCJ+Ax/aIgr5mOnfQek0RuEDmA+JrAu0=`, **height 1524336**, gas used 38,927,253, fee 200,000 ugnot. Within ~2 min: `qpkgmeta_json` → `status: "live"`, `max_deposit: "100000000ugnot"`; `qeval GetStats()` answers (all zeros — fresh state); gnoweb renders.
- Cost proof: alice balance 99,800,000 → **94,780,800 ugnot** (5,019,200 total = 200,000 gas fee + **4,819,200 storage deposit**). The deposit figure is the proof the old 3.5M ceiling was the blocker.

## 3. Root cause — Onyx runs the "inert" code submission policy (proven from source)

`gno-src` v1.8.0, `gno.land/pkg/sdk/vm/keeper.go` (`AddPackage` inert branch) + `keeper_inert.go` (`EnablePackage`):
- When `params.CodeSubmissionPolicy == "inert"`, `addpkg` **stores the package without typechecking or execution**. It becomes callable ONLY after an approver sends `MsgEnablePackage`.
- Only addresses in `Params.PkgApprovers` may enable. The deposit is charged at enable time (ceiling = the submitter's declared `-max-deposit`, stamped in gnomod `[addpkg]`).
- Only the original submitter (alice) may replace the parked bytes; a stranger cannot overwrite them.
- The official docs (docs.gno.land Getting Started) still say "the testnet enables a new package a few seconds after addpkg" — **stale, describes the old permissionless flow**. No public approval process surfaced in web search (30 Nov).
- Control test: Tavern Wagers v4 `qrender` works from the same RPC — the query method is fine; our package was genuinely parked at that point, not a query issue.

## 4. The enablement request (SUPERSEDED — history only; an approver was never needed)

Attempt 3 (§2) fixed it by re-submitting with the default 100,000,000 ugnot ceiling; gpao auto-enabled within ~2 min. The approver channel was never used. Kept below for the record.

Parked submission facts (as they would have been given to an approver):
- Path: `gno.land/r/g12anqc5cfe65ekt6mxne4fae27j6g9j89at7kzd/tavernpay`
- Landed height: **1523944**
- Tx hash: `yWWl0f8nOzt62REJV4pa1PnOmP1jMP84EE96rJ/KYF8=`
- Max-deposit ceiling: 3,500,000 ugnot (expected deposit ≈ 2,803,000 ugnot for 28,030 B)
- Source: `tavernpay/deploy/` (production files only; full repo with tests to follow)

Enable command template (run by the APPROVER, with their key — alice is NOT an approver):
```sh
gnokey maketx enablepkg \
  -pkgpath "gno.land/r/g12anqc5cfe65ekt6mxne4fae27j6g9j89at7kzd/tavernpay" \
  -pkgdir <local copy of tavernpay/deploy/> \
  -pkg-height 1523944 \
  -gas-fee <fee> -gas-wanted <limit> \
  -chainid onyx-1 -remote https://rpc.onyx.testnets.gno.land:443 \
  <approver-key-name>
# (hash is computed from -pkgdir by the command; height pins the submission)
```

**Action for parent agent:** ~~find the approval channel~~ — SUPERSEDED: Attempt 3 (§2) fixed it by re-submitting with the default 100,000,000 ugnot ceiling; gpao auto-enabled within ~2 min. The Discord channel (ENABLEMENT.md §6) remains the fallback only if a future submission ever parks again.

## 5. After enable — verified + done

Verification ran and passed on 30 Nov 2026 ~19:45 WIB:
```sh
./gnokey-retry.sh query vm/qrender --data 'gno.land/r/g12anqc5cfe65ekt6mxne4fae27j6g9j89at7kzd/tavernpay:' -remote https://rpc.onyx.testnets.gno.land:443
./gnokey-retry.sh query vm/qeval --data 'gno.land/r/g12anqc5cfe65ekt6mxne4fae27j6g9j89at7kzd/tavernpay.GetStats()' -remote https://rpc.onyx.testnets.gno.land:443
# view at https://onyx.testnets.gno.land/r/g12anqc5cfe65ekt6mxne4fae27j6g9j89at7kzd/tavernpay
```
Then, all done the same day: multi-wallet live flows on-chain (~19:41–19:47 WIB, proof in `docs/ONCHAIN-EVIDENCE.md` §B) → frontend flipped to `TAVERNPAY_REALM_DEPLOYED=1` and deployed publicly at https://tavernpay-ten.vercel.app → demo video recorded (`demo/tavernpay-demo.mp4`) → repo pushed public → DoraHacks Build submitted ([https://dorahacks.io/build/52721](https://dorahacks.io/build/52721), Under Review).
