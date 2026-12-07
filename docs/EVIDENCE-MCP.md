# TavernPay MCP — on-chain evidence (7 Dec 2026)

All transactions below were executed **through the MCP server**
(`tavernpay/mcp/`, stdio transport, driven by the example MCP clients in
`mcp/example/`) against the live TavernPay v2 realm on Gno Onyx testnet:
`gno.land/r/g12anqc5cfe65ekt6mxne4fae27j6g9j89at7kzd/tavernpay2`.
Every write was simulated (`gnokey -simulate only`) before broadcast, and
every result was re-read from chain state. Hashes are copied from tool
output, never invented. Explorer: https://onyx.testnets.gno.land/tx/<hash>
(URL-encode `+`, `/`, `=`).

Actors (gnokey testnet keys):

- alice (deployer/funder) `g12anqc5cfe65ekt6mxne4fae27j6g9j89at7kzd`
- owner `g1tzkpjgeahmw6atwr9lafutn3gcmp49e7jgaz6d`
- agent `g1rhcndeklpwhde5xpwkpgkgkjppey8vyp8xkucl`
- creator (seller) `g1lnhazg96mhycyd4lpz5zkdts72w7xn87km2cre`
- payer (buyer) `g1u3dgeuss9fya478q9mp9p7le8zgs4za394gtmw`
- judge `g1tcp9t3d5gcpa9tmy0qkfxtkdcme7l5nh9gj64w`

## Setup top-ups (plain bank sends from alice, for gas + storage deposits)

| Tx | Height | Amount |
|---|---|---|
| `3ch4Is3G7MY3Jzy93BqAGiLTFbkBnTZZGLtquIljprk=` | 1678178 | 2,000,000 ugnot → owner |
| `PAMay71LFg5AsGwg/qOs9f95fwaqX00LB4GD+FfHstM=` | 1678185 | 3,000,000 ugnot → owner |
| `wLf0uxxJySgfTFzg7ikFcIlHiv/v4GYdbv9cNbDUlfU=` | 1678194 | 2,000,000 ugnot → agent |
| `rmj5A9n0oBQHAq1VOVDSxJ6vrYwf++06CHIIJqRXwV4=` | 1678203 | 2,000,000 ugnot → payer |
| `Viwvz1sCqYtbglDB+XCkTEWfOyxUBrJu2gLMULaQoYE=` | 1678204 | 1,000,000 ugnot → judge |

## Cycle A — agent paid job, fully settled (invoice #2)

Owner registers an AI agent with a 5,000,000 ugnot spend limit, funds a
2,000,000 ugnot allowance; the creator invoices 1,500,000 ugnot; the agent
pays from its allowance; the owner confirms delivery and escrow releases
in full to the creator.

| Step (MCP tool) | Tx | Height |
|---|---|---|
| `tavernpay_register_agent` | `FdoQ1u0kQw287UrL9YqnXqv15irIHVfr2G2kY3kywn4=` | 1678181 |
| `tavernpay_fund_agent` (2,000,000 ugnot) | `WEMrzf6aFD6ep3G7d90ZKw4ksaKGLszoRu/H6i48uNY=` | 1678188 |
| `tavernpay_create_invoice` #2 (1,500,000 ugnot) | `Apmii0ltrZwqXi+TsiB3CbfBM8a0bTgQkSnlRM87xVY=` | 1678190 |
| `tavernpay_pay_as_agent` | `+92s+OvRlZU/gBPPAsj0/2u6i/1FYVtMu99myFAX3lE=` | 1678198 |
| `tavernpay_confirm_delivery` → status `released` | `D1J6q2FusAsXCWW+xIFWoLjCGu/2+AU+MKX4IiqcwFg=` | 1678200 |

Verified after: invoice #2 `released`; creator balance 3,564,301 ugnot
(1,500,000 payout landed, net of its own create-invoice gas/deposits);
realm balance 500,000 ugnot = remaining agent allowance
(2,000,000 funded − 1,500,000 spent); solvency exact.

## Cycle B — dispute + basis-point ruling (invoice #3)

Creator invoices 1,000,003 ugnot; payer pays into escrow, disputes
(partial delivery); the bonded judge rules 6000/4000 buyer/seller bps.

| Step (MCP tool) | Tx | Height |
|---|---|---|
| `tavernpay_create_invoice` #3 (1,000,003 ugnot) | `sIsiUFk7JUISg8DxFlYXn4gsIWre+nW5GLbXa/FBGCk=` | 1678207 |
| `tavernpay_pay_invoice` | `daH/umPH+o+iDBKHGmHves3WvyImy8xFUO1CEVa1ykA=` | 1678209 |
| `tavernpay_open_dispute` | `Mfc9DEIWnxcxmDGhYUUX6CFYfOYU6RgMQx4wbKXF2ts=` | 1678211 |
| `tavernpay_rule_dispute` 6000/4000, bond 100,000 | `GGTE1xu01oj0ZTwXDIAzbfP1N2jIQnsnbwnnh0B1rXo=` | 1678213 |

Ruling recorded at unix 1796605613; appeal window closes at unix
1796778413 (**9 Dec 2026 08:06:53 WIB**). Expected settlement (previewed
by `tavernpay_split_preview` before ruling, zero dust):
buyer 594,001 + seller 396,002 + judge fee 10,000 = 1,000,003 ugnot;
judge also recovers the 100,000 bond. Execution is scheduled for
9 Dec 2026 08:15 WIB (cron `tavernpay-mcp-execute-ruling3-dec9`); the
execution proof will be appended here.

## Realm state after both cycles (independent gnokey qeval)

`GetStats()` → InvoiceCount 3, Paid 0, Disputed 1, Released 1, Refunded 0,
Settled 1, Cancelled 0, EscrowTotal 1,000,003, AllowanceTotal 500,000,
BondTotal 100,000, RealmBalance 1,600,003, AgentCount 1, ReceiptCount 3.
Solvency: 1,600,003 = 1,000,003 + 500,000 + 100,000 — exact.

`GetInvoice(3)` → status `disputed`, ruling `split`, BuyerBps 6000,
SellerBps 4000, JudgeBond 100,000, AppealUntil 1796778413.

## Safety-rail proof (fail-closed behavior observed live)

- `FundAgent` with insufficient owner balance: simulation failed
  (`insufficient account funds`), **nothing broadcast**; succeeded after
  a top-up.
- `PayAsAgent` before the agent held enough for the storage deposit:
  simulation failed (`lockStorageDeposit … insufficient coins`),
  **nothing broadcast**; succeeded after a top-up.
- `tavernpay_execute_ruling` refuses before the appeal window closes,
  returning the exact ready time.
