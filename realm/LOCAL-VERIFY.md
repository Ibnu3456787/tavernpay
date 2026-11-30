# LOCAL-VERIFY — TavernPay realm (gnodev, 30 Nov 2026 ~19:15–19:35 WIB)

- Realm: `gno.land/r/g12anqc5cfe65ekt6mxne4fae27j6g9j89at7kzd/tavernpay`
- Method: `gnodev .` in `tavernpay/realm/` (node ready 3.4s, gnoweb
  http://127.0.0.1:8888) + `gnokey maketx call` (chain `dev`,
  remote `http://localhost:26657`, password `devpass123`).
  Full raw log: `/tmp/verify.log` (298 lines); rerun script: `/tmp/local-verify.sh`.
- Local keys (throwaway, mnemonics in `~/workspace/gnome-tavern/keys/`, mode 600):
  creator `g1lnhazg96mhycyd4lpz5zkdts72w7xn87km2cre`,
  payer `g1u3dgeuss9fya478q9mp9p7le8zgs4za394gtmw`,
  judge `g1tcp9t3d5gcpa9tmy0qkfxtkdcme7l5nh9gj64w`,
  owner `g1tzkpjgeahmw6atwr9lafutn3gcmp49e7jgaz6d`,
  agent `g1rhcndeklpwhde5xpwkpgkgkjppey8vyp8xkucl`.
  gnodev prefunds every local key with 10,000 GNOT, so no funding step was needed.
- Gas note: realm calls use **4.3M–9.1M gas** (PayAsAgent highest, 9.1M).
  All live calls used `-gas-fee 10000ugnot -gas-wanted 10000000`. The first
  `CreateInvoice` at 2M gas-wanted failed `out of gas` (used 4,917,331);
  10M works. Deploy command below uses 20M headroom.

## Unit gates (before local loop)

- `gno fmt ./...` — clean. `gno lint ./...` — clean.
- `gno test ./...` — **ok, 16/16 tests pass** (~5s).
  Invariant asserted after (nearly) every step: realm balance ==
  escrowTotal + allowanceTotal + bondTotal (delta-based per test — see test
  file header for why).

## Live flows — all executed with real `gnokey` txs (heights 3–49)

| # | Flow | Result |
|---|---|---|
| F1 | create #1 (1M) → pay (payer, `-send 1000000ugnot`) → ConfirmDelivery | ✅ released; creator +1,000,000 (net of gas). Tx `1SdP4BVz…`, `NWybiPbN…`, `+IcumrTJ…` |
| F2 | create #2 → pay WRONG amount 999999 | ✅ rejected: `wrong amount: sent 999999, expected 1000000` |
| F2 | pay #2 correct → pay #2 AGAIN | ✅ double-pay rejected: `invoice not payable` |
| F2 | dispute #2 (payer) → judge RuleDispute release + bond 100,000 → Appeal (creator) | ✅ slash+refund: payer got 1,000,000 + 50,000; creator got 50,000; judge got 0 (lost the 100,000 bond + ~13,600 gas). Exact split incl. odd-bond case covered in tests. |
| F3 | create #3 → pay → dispute (creator) → judge RuleDispute refund + bond | ✅ disputed, ruling `refund`, bond 100,000 locked |
| F3 | ExecuteRuling #3 immediately | ✅ rejected: `appeal window still open` |
| F4 | create #4 (500k) → CancelInvoice → pay #4 | ✅ cancelled; pay rejected: `invoice not payable` |
| F5 | RegisterAgent buyer-bot (limit 2.5M, 720h) → FundAgent 2M → create #5 → PayAsAgent #5 → owner ConfirmDelivery | ✅ agent paid from allowance; creator +1,000,000; receipt #4 has Agent set, Payer=owner |
| F6 | create #6 (2M) → PayAsAgent | ✅ rejected: `spend limit exceeded` (spent 1M + 2M > 2.5M) |
| F6 | create #7 (1.5M) → PayAsAgent | ✅ rejected: `insufficient allowance` (fits limit, exceeds 1M available) |
| F7 | RevokeAgent → create #8 → PayAsAgent | ✅ rejected: `agent revoked` |
| F7 | WithdrawAgent 1,000,000 (funded 2M − spent 1M) | ✅ owner +1,000,000 |
| R | `qeval GetStats()` | ✅ InvoiceCount 8, Paid 0, Disputed 1, Released 2, Refunded 1, Cancelled 1, EscrowTotal 1,000,000, AllowanceTotal 0, BondTotal 100,000, **RealmBalance 1,100,000 = 1M + 0 + 100K — solvency invariant holds LIVE** |
| R | `qeval GetInvoice(2)` / `GetAgent` / `ListInvoices(10)` / `ListReceipts(10)` | ✅ all return correct structs; lists latest-first (8→1, receipts 4→1); agent shows Funded 1M, Spent 1M, Revoked true |
| R | `qeval_json GetStats()` | ✅ decodes (via base64 LE fields) to exactly the stats above — **frontend must use `@gnojs/amino`, NOT hand-parse** (DESIGN §3.4 corrected) |
| R | `qrender` home + gnoweb `curl /r/…/tavernpay` | ✅ renders: escrow/allowance/bond table, status counts, latest invoices |

## NOT verifiable live (local chain has no time control) — covered by `gno test` time-travel instead

- `ClaimRelease` (needs PaidAt + 7d), `ExecuteRuling` (needs RuledAt + 48h),
  `ResolveExpiredDispute` (needs DisputedAt + 7d), expired-invoice pay
  (needs ExpiresAt), expired-agent pay (needs agent Expiry). All five are
  asserted in `gno test` via `testing.SetContext` time-travel
  (`TestClaimRelease`, `TestDisputeReleaseRuling`, `TestDisputeRefundRuling`,
  `TestExpiredDisputeRefund`, `TestPayRejects`, `TestAgentExpiryWithdrawReregister`).
  On testnet these become verifiable for real once 48h/7d pass after the
  dispute/payment — the demo script should use them then.

## Deploy sizing (measured)

- Source: `tavernpay.gno` 22,863 B + `render.gno` 5,167 B + `gnomod.toml` 85 B
  = **28,115 bytes → storage deposit ≈ 2,811,500 ugnot** at 100 ugnot/byte.
- Alice testnet balance: **100,000,000 ugnot (100 GNOT)** — deploy (~2.9M ugnot
  all-in) is ~3% of balance. No funding risk.

## Exact testnet deploy command (for the coordinator — DO NOT run until ready)

```sh
export PATH="$HOME/go/bin:$HOME/.local/go/bin:$PATH"
printf 'devpass123\n' | ./gnokey-retry.sh maketx addpkg \
  -pkgpath "gno.land/r/g12anqc5cfe65ekt6mxne4fae27j6g9j89at7kzd/tavernpay" \
  -pkgdir ~/workspace/gnome-tavern/tavernpay/realm \
  -gas-fee 20000ugnot -gas-wanted 20000000 \
  -max-deposit 3500000ugnot \
  -chainid onyx-1 -remote https://rpc.onyx.testnets.gno.land:443 \
  -insecure-password-stdin alice
# run from ~/workspace/gnome-tavern/ (gnokey-retry.sh lives there)
# view at: https://onyx.testnets.gno.land/r/g12anqc5cfe65ekt6mxne4fae27j6g9j89at7kzd/tavernpay
```

Notes: `-gas-wanted 20000000` (local calls already use up to 9.1M gas;
addpkg of a 28KB realm needs headroom over the 5M in the old template).
`-max-deposit 3500000ugnot` caps the ~2,811,500 ugnot storage deposit with
margin; drop the flag if the coordinator's gnokey rejects it. Retry on
`context deadline exceeded` is built into `gnokey-retry.sh` (RPC-UNBLOCK.md).
