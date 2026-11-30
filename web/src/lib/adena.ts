// TavernPay — Adena writes (client-side only).
//
// Verified against @adena-wallet/sdk 0.1.3 (13 Nov 2026) + @gnolang/gno-js-client 4.0.0:
//   const sdk = AdenaSDK.createAdenaWallet();
//   await sdk.connectWallet();                       // opens the Adena extension
//   const { data } = await sdk.getAccount();         // data.address (g1…)
//   const tx = TransactionBuilder.create()
//     .messages(makeMsgCallMessage({ caller, send, pkg_path, func, args }))
//     .fee(GAS_FEE, "ugnot").gasWanted(GAS_WANTED).memo("TavernPay …").build();
//   const res = await sdk.broadcastTransaction({ tx, broadcastType: "COMMIT" });
//   // broadcastTransaction signs AND broadcasts; res.data.hash is the tx hash.
//
// The extension itself is required: without Adena installed the UI shows a
// friendly "install Adena" state and offers the exact `gnokey` CLI command
// instead (lib/demo-cli.ts). Nothing here ever touches a private key —
// signing happens inside the extension. This module must never be imported
// by a server component (it touches `window` only via the SDK).

"use client";

import {
  AdenaSDK,
  BroadcastType,
  TransactionBuilder,
  makeMsgCallMessage,
} from "@adena-wallet/sdk";
import { CHAIN_ID, GAS_FEE, GAS_WANTED, REALM_PATH } from "./config";

export type AdenaState =
  | { status: "absent" } // no extension detected
  | { status: "disconnected" }
  | { status: "connected"; address: string }
  | { status: "wrong-network"; address: string; chainId: string };

let sdk: AdenaSDK | null = null;

function getSdk(): AdenaSDK {
  if (!sdk) sdk = AdenaSDK.createAdenaWallet();
  return sdk;
}

export function adenaInstalled(): boolean {
  return typeof window !== "undefined" && "adena" in window;
}

export async function connectAdena(): Promise<AdenaState> {
  if (!adenaInstalled()) return { status: "absent" };
  const s = getSdk();
  await s.connectWallet();
  return refreshAdenaState();
}

export async function refreshAdenaState(): Promise<AdenaState> {
  if (!adenaInstalled()) return { status: "absent" };
  const s = getSdk();
  try {
    const connected = await s.isConnected();
    if (connected.status !== "success") return { status: "disconnected" };
    const acc = await s.getAccount();
    const address = acc?.data?.address as string | undefined;
    if (!address) return { status: "disconnected" };
    const net = await s.getNetwork();
    const chainId = net?.data?.chainId as string | undefined;
    if (chainId && chainId !== CHAIN_ID) {
      return { status: "wrong-network", address, chainId };
    }
    return { status: "connected", address };
  } catch {
    return { status: "disconnected" };
  }
}

export async function switchToOnyx(): Promise<boolean> {
  const s = getSdk();
  try {
    const res = await s.switchNetwork({ chainId: CHAIN_ID });
    return res.status === "success";
  } catch {
    return false;
  }
}

export interface WriteResult {
  ok: boolean;
  hash?: string;
  error?: string;
}

function friendlyError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (/rejected|denied|user/i.test(msg)) return "You rejected the transaction in Adena — nothing was sent.";
  if (/insufficient|balance/i.test(msg)) return "Not enough GNOT in this wallet to pay + cover gas. Top up via the Onyx faucet first.";
  if (/timeout|network|fetch/i.test(msg)) return "The Onyx RPC is slow right now — please retry in a moment.";
  return msg || "The transaction failed. Check the details and retry.";
}

/**
 * Send one MsgCall to the TavernPay realm via Adena.
 * `send` is a coin string like "2500000ugnot" ("" = no funds attached).
 * Returns the tx hash on COMMIT success.
 */
export async function callRealm(
  func: string,
  args: string[],
  opts: { send?: string; memo?: string } = {},
): Promise<WriteResult> {
  const state = await refreshAdenaState();
  if (state.status === "absent")
    return { ok: false, error: "Adena wallet is not installed in this browser." };
  if (state.status !== "connected")
    return { ok: false, error: "Connect Adena first (Onyx testnet)." };
  const caller = state.address;
  try {
    const tx = TransactionBuilder.create()
      .messages(
        makeMsgCallMessage({
          caller,
          send: opts.send ?? "",
          max_deposit: "",
          pkg_path: REALM_PATH,
          func,
          args,
        }),
      )
      .fee(GAS_FEE, "ugnot")
      .gasWanted(GAS_WANTED)
      .memo(opts.memo ?? `TavernPay ${func}`)
      .build();
    const res = await getSdk().broadcastTransaction({ tx, broadcastType: BroadcastType.COMMIT });
    if (res.status !== "success") {
      return { ok: false, error: `Adena answered ${res.status} (${res.type}).` };
    }
    const hash = (res.data as { hash?: string } | undefined)?.hash;
    return { ok: true, hash };
  } catch (err) {
    return { ok: false, error: friendlyError(err) };
  }
}

// ---- TavernPay writes (one per realm function; args per DESIGN §3) ----

/**
 * Judge bond for ruling a dispute: max(amount/10, 100_000) ugnot
 * (realm bondFor: 10% of the amount, floored at minJudgeBond 100_000).
 * RuleDispute rejects the call unless exactly this is attached.
 */
export function judgeBondFor(amountUgnot: string): string {
  const amount = BigInt(amountUgnot);
  const tenth = amount / 10n;
  return (tenth > 100000n ? tenth : 100000n).toString();
}

export const tavernWrites = {
  // CreateInvoice: the caller becomes the payee (Creator). No payee arg.
  createInvoice: (amountUgnot: string, memo: string, judge: string, expiryHours: number) =>
    callRealm("CreateInvoice", [amountUgnot, memo, judge, String(expiryHours)], {
      memo: "TavernPay CreateInvoice",
    }),
  payInvoice: (id: number, amountUgnot: string) =>
    callRealm("Pay", [String(id)], {
      send: `${amountUgnot}ugnot`,
      memo: `TavernPay Pay invoice #${id}`,
    }),
  // PayAsAgent: only the invoice id. The caller MUST be the registered agent
  // address, and no coins may be attached (the money is already in the realm).
  payInvoiceAsAgent: (id: number) =>
    callRealm("PayAsAgent", [String(id)], {
      memo: `TavernPay agent pay invoice #${id}`,
    }),
  // ConfirmDelivery: only the PAYER may call, only while Paid. (The payee
  // claims after the 7-day timeout via ClaimRelease — gnokey-only for now.)
  confirmDelivery: (id: number) =>
    callRealm("ConfirmDelivery", [String(id)], {
      memo: `TavernPay ConfirmDelivery invoice #${id}`,
    }),
  disputeInvoice: (id: number, reason: string) =>
    callRealm("OpenDispute", [String(id), reason], {
      memo: `TavernPay OpenDispute invoice #${id}`,
    }),
  // RuleDispute: only the judge, only while Disputed — and the judge MUST
  // attach the bond (judgeBondFor(amount)) or the realm rejects the call.
  resolveDispute: (id: number, release: boolean, bondUgnot: string) =>
    callRealm("RuleDispute", [String(id), String(release)], {
      send: `${bondUgnot}ugnot`,
      memo: `TavernPay RuleDispute invoice #${id}`,
    }),
  // RegisterAgent: expiry is in HOURS (1..8760), not seconds.
  registerAgent: (addr: string, name: string, limitUgnot: string, expiryHours: number) =>
    callRealm("RegisterAgent", [addr, name, limitUgnot, String(expiryHours)], {
      memo: `TavernPay RegisterAgent ${name}`,
    }),
  revokeAgent: (addr: string) =>
    callRealm("RevokeAgent", [addr], { memo: "TavernPay RevokeAgent" }),
  cancelInvoice: (id: number) =>
    callRealm("CancelInvoice", [String(id)], {
      memo: `TavernPay CancelInvoice invoice #${id}`,
    }),
} as const;
