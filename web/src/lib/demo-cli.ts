// TavernPay — CLI demo path (gnokey).
//
// The demo video + README show these commands. The UI surfaces the exact
// command for each write so a judge without Adena can still verify the flow
// from a terminal. Amounts are ugnot; gas matches STACK.md conventions.
// Function names and arg order are the REAL realm API (DESIGN §3);
// every command here was run verbatim against the local gnodev realm
// (realm/LOCAL-VERIFY.md). `alice` is the placeholder key name — use the
// key that holds the role the call requires (creator / payer / judge /
// agent / owner).

import { CHAIN_ID, GAS_FEE, GAS_WANTED, REALM_PATH, RPC_URL } from "./config";

const BASE = `gnokey maketx call -pkgpath "${REALM_PATH}" -gas-fee ${GAS_FEE}ugnot -gas-wanted ${GAS_WANTED} -chainid ${CHAIN_ID} -remote ${RPC_URL}`;

export const cliCommands = {
  // CreateInvoice: the caller becomes the payee (Creator). No payee arg;
  // expiry is in HOURS (1..720).
  createInvoice: (amountUgnot: string, memo: string, judge: string, expiryHours: number) =>
    `${BASE} -func "CreateInvoice" -args "${amountUgnot}" -args "${memo}" -args "${judge}" -args "${expiryHours}" alice`,
  payInvoice: (id: number, amountUgnot: string) =>
    `${BASE} -func "Pay" -send "${amountUgnot}ugnot" -args "${id}" alice`,
  // PayAsAgent: only the invoice id, no -send — the caller must BE the
  // registered agent and the money is already in the realm.
  payInvoiceAsAgent: (id: number) =>
    `${BASE} -func "PayAsAgent" -args "${id}" alice`,
  // ConfirmDelivery: only the PAYER may call, only while Paid.
  confirmDelivery: (id: number) => `${BASE} -func "ConfirmDelivery" -args "${id}" alice`,
  disputeInvoice: (id: number, reason: string) =>
    `${BASE} -func "OpenDispute" -args "${id}" -args "${reason}" alice`,
  // RuleDispute: only the judge, only while Disputed — the judge MUST attach
  // the bond (max(amount/10, 100_000) ugnot; see judgeBondFor in lib/adena.ts).
  resolveDispute: (id: number, release: boolean, bondUgnot: string) =>
    `${BASE} -func "RuleDispute" -send "${bondUgnot}ugnot" -args "${id}" -args "${release}" alice`,
  // RegisterAgent: expiry is in HOURS (1..8760), not seconds.
  registerAgent: (addr: string, name: string, limitUgnot: string, expiryHours: number) =>
    `${BASE} -func "RegisterAgent" -args "${addr}" -args "${name}" -args "${limitUgnot}" -args "${expiryHours}" alice`,
  revokeAgent: (addr: string) => `${BASE} -func "RevokeAgent" -args "${addr}" alice`,
  cancelInvoice: (id: number) => `${BASE} -func "CancelInvoice" -args "${id}" alice`,
  // --- CLI-only helpers (no Adena UI in v1; gnokey only) ---
  // ClaimRelease: only the payee (Creator), only while Paid, only after
  // ReleaseAfter (PaidAt + 7 days). No -send.
  claimRelease: (id: number) => `${BASE} -func "ClaimRelease" -args "${id}" alice`,
  // Appeal: either party, only while Disputed with a ruling, inside the
  // 48 h appeal window. Judge loses the whole bond (split 50/50).
  appealInvoice: (id: number) => `${BASE} -func "Appeal" -args "${id}" alice`,
  // ExecuteRuling: anyone may call, only after the 48 h appeal window.
  // Release ruling: payee gets Amount-fee, judge gets bond+fee.
  // Refund ruling: payer gets Amount-fee, judge gets bond+fee.
  executeRuling: (id: number) => `${BASE} -func "ExecuteRuling" -args "${id}" alice`,
  // ResolveExpiredDispute: either party, only while Disputed with NO ruling
  // and 7+ days after DisputedAt. Full refund to the payer, no fee.
  resolveExpiredDispute: (id: number) =>
    `${BASE} -func "ResolveExpiredDispute" -args "${id}" alice`,
  // FundAgent: only the agent's Owner; the -send envelope must equal the
  // amount arg exactly, and Funded+amount must not exceed SpendLimit.
  fundAgent: (addr: string, amountUgnot: string) =>
    `${BASE} -func "FundAgent" -send "${amountUgnot}ugnot" -args "${addr}" -args "${amountUgnot}" alice`,
  // WithdrawAgent: only the Owner; amount must be <= Funded-Spent.
  withdrawAgent: (addr: string, amountUgnot: string) =>
    `${BASE} -func "WithdrawAgent" -args "${addr}" -args "${amountUgnot}" alice`,
} as const;
