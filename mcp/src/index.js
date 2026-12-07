#!/usr/bin/env node
// index.js — TavernPay MCP server (stdio transport).
//
// Exposes the TavernPay v2 realm (invoice + agent escrow with basis-point
// partial dispute rulings on Gno Onyx testnet) as MCP tools, so any MCP
// client (Claude Code, Cursor, custom agents) can run paid jobs through
// escrow without bespoke chain code:
//
//   Reads (no key needed):  stats, solvency check, invoices, agents,
//                           receipts, split preview (pure math).
//   Writes (gnokey keys):   create/pay/confirm invoices, agent registry +
//                           allowance funding, disputes, bps rulings,
//                           ruling execution. Every write is simulated
//                           before broadcast and fails closed (see gnokey.js).
//
// Realm: gno.land/r/g12anqc5cfe65ekt6mxne4fae27j6g9j89at7kzd/tavernpay2
// Docs:  https://tavernpay-ten.vercel.app/mcp

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import {
  REALM_PATH,
  bondFor,
  checkSolvency,
  getAgent,
  getInvoice,
  getStats,
  listAgents,
  listInvoices,
  listReceipts,
  splitPreview,
} from "./gno.js";
import { callRealm, keyAddress } from "./gnokey.js";

const server = new McpServer({ name: "tavernpay-mcp", version: "1.0.0" });

const json = (data) => ({
  content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
});
const fail = (err) => ({
  content: [{ type: "text", text: `Error: ${err.message ?? err}` }],
  isError: true,
});
const wrap = (fn) => async (args) => {
  try {
    return json(await fn(args));
  } catch (err) {
    return fail(err);
  }
};

const keyArg = z
  .string()
  .describe("gnokey key name that signs (must be listed in TAVERNPAY_KEYS)");
const invoiceId = z.number().int().positive().describe("Invoice id");
const address = z
  .string()
  .regex(/^g1[0-9a-z]{38}$/)
  .describe("Gno bech32 address (g1…)");

/* ------------------------------------------------------------------ */
/* Read tools                                                          */
/* ------------------------------------------------------------------ */

server.tool(
  "tavernpay_stats",
  "Realm dashboard: invoice counts by status, escrow/allowance/bond pools, realm balance (ugnot). Read-only.",
  {},
  wrap(async () => ({ realm: REALM_PATH, ...(await getStats()) })),
);

server.tool(
  "tavernpay_solvency",
  "Verify the realm solvency invariant: balance == escrow + allowances + judge bonds. Read-only.",
  {},
  wrap(async () => checkSolvency()),
);

server.tool(
  "tavernpay_get_invoice",
  "Fetch one invoice by id (status, parties, ruling bps, settlement amounts). Read-only.",
  { id: invoiceId },
  wrap(async ({ id }) => getInvoice(id)),
);

server.tool(
  "tavernpay_list_invoices",
  "List the latest invoices (highest id first). Read-only.",
  { limit: z.number().int().min(1).max(100).default(20) },
  wrap(async ({ limit }) => listInvoices(limit)),
);

server.tool(
  "tavernpay_get_agent",
  "Fetch one registered agent (owner, spend limit, funded/spent allowance). Read-only.",
  { agent: address },
  wrap(async ({ agent }) => getAgent(agent)),
);

server.tool(
  "tavernpay_list_agents",
  "List registered agents. Read-only.",
  { limit: z.number().int().min(1).max(100).default(20) },
  wrap(async ({ limit }) => listAgents(limit)),
);

server.tool(
  "tavernpay_list_receipts",
  "List the latest payment receipts (on-chain proof of payment). Read-only.",
  { limit: z.number().int().min(1).max(100).default(20) },
  wrap(async ({ limit }) => listReceipts(limit)),
);

server.tool(
  "tavernpay_split_preview",
  "Preview a basis-point dispute ruling exactly as the realm computes it: 1% judge fee first, buyer share floored, remainder to seller (zero dust). Also returns the judge bond required. Pure math, no chain call.",
  {
    amountUgnot: z.number().int().positive(),
    buyerBps: z.number().int().min(0).max(10000),
    sellerBps: z.number().int().min(0).max(10000),
  },
  wrap(async ({ amountUgnot, buyerBps, sellerBps }) => ({
    ...splitPreview(amountUgnot, buyerBps, sellerBps),
    judgeBondUgnot: bondFor(amountUgnot),
  })),
);

server.tool(
  "tavernpay_key_address",
  "Resolve a configured gnokey key name to its bech32 address. Read-only.",
  { key: keyArg },
  wrap(async ({ key }) => ({ key, address: await keyAddress(key) })),
);

/* ------------------------------------------------------------------ */
/* Write tools (simulate-before-broadcast, fail closed)                */
/* ------------------------------------------------------------------ */

server.tool(
  "tavernpay_create_invoice",
  "Create an invoice. The signing key becomes the creator (payee). Judge and appeal judge are fixed at creation and must be neutral (not the creator, not each other). Returns the new invoice id after verifying on-chain.",
  {
    key: keyArg,
    amountUgnot: z.number().int().positive(),
    memo: z.string().max(280),
    judge: address,
    appealJudge: address,
    expiryHours: z.number().int().min(1).max(720).default(168),
  },
  wrap(async ({ key, amountUgnot, memo, judge, appealJudge, expiryHours }) => {
    const before = await getStats();
    const tx = await callRealm({
      key,
      func: "CreateInvoice",
      args: [amountUgnot, memo, judge, appealJudge, expiryHours],
    });
    const after = await getStats();
    const id = after.invoiceCount;
    if (id !== before.invoiceCount + 1)
      throw new Error("invoice count did not advance by one; verify on-chain");
    return { ...tx, invoiceId: id, invoice: await getInvoice(id) };
  }),
);

server.tool(
  "tavernpay_pay_invoice",
  "Pay an invoice as a human: locks the exact amount in escrow (attached as -send). Funds go to the realm, not the payee, until delivery is confirmed or a ruling executes.",
  { key: keyArg, id: invoiceId },
  wrap(async ({ key, id }) => {
    const inv = await getInvoice(id);
    if (inv.status !== "created")
      throw new Error(`invoice ${id} is "${inv.status}", not payable`);
    const tx = await callRealm({
      key,
      func: "Pay",
      args: [id],
      sendUgnot: inv.amountUgnot,
    });
    return { ...tx, invoice: await getInvoice(id) };
  }),
);

server.tool(
  "tavernpay_pay_as_agent",
  "Pay an invoice from the signing agent's pre-funded allowance (no new coins attached). The realm enforces the agent's spend limit, funding, and expiry.",
  { key: keyArg, id: invoiceId },
  wrap(async ({ key, id }) => {
    const tx = await callRealm({ key, func: "PayAsAgent", args: [id] });
    return { ...tx, invoice: await getInvoice(id) };
  }),
);

server.tool(
  "tavernpay_confirm_delivery",
  "Confirm delivery (payer only): releases the full escrow to the payee, no judge fee. This is the happy-path settlement for a paid job.",
  { key: keyArg, id: invoiceId },
  wrap(async ({ key, id }) => {
    const tx = await callRealm({ key, func: "ConfirmDelivery", args: [id] });
    return { ...tx, invoice: await getInvoice(id) };
  }),
);

server.tool(
  "tavernpay_cancel_invoice",
  "Cancel an unpaid invoice (creator only, while status is created).",
  { key: keyArg, id: invoiceId },
  wrap(async ({ key, id }) => {
    const tx = await callRealm({ key, func: "CancelInvoice", args: [id] });
    return { ...tx, invoice: await getInvoice(id) };
  }),
);

server.tool(
  "tavernpay_open_dispute",
  "Open a dispute on a paid invoice (either party). Blocks release/refund until the judge rules or the 7-day ruling window expires.",
  { key: keyArg, id: invoiceId, reason: z.string().max(280) },
  wrap(async ({ key, id, reason }) => {
    const tx = await callRealm({ key, func: "OpenDispute", args: [id, reason] });
    return { ...tx, invoice: await getInvoice(id) };
  }),
);

server.tool(
  "tavernpay_rule_dispute",
  "Rule a dispute in basis points (judge only): buyerBps + sellerBps must sum to exactly 10000. Locks the judge bond max(amount/10, 100000) ugnot. Settlement executes after the 48h appeal window via tavernpay_execute_ruling.",
  {
    key: keyArg,
    id: invoiceId,
    buyerBps: z.number().int().min(0).max(10000),
    sellerBps: z.number().int().min(0).max(10000),
  },
  wrap(async ({ key, id, buyerBps, sellerBps }) => {
    const inv = await getInvoice(id);
    const preview = splitPreview(inv.amountUgnot, buyerBps, sellerBps);
    const tx = await callRealm({
      key,
      func: "RuleDispute",
      args: [id, buyerBps, sellerBps],
      sendUgnot: bondFor(inv.amountUgnot),
    });
    return { ...tx, preview, invoice: await getInvoice(id) };
  }),
);

server.tool(
  "tavernpay_appeal",
  "Appeal a ruling (either party, inside the 48h appeal window). Opens review by the pre-agreed appeal judge.",
  { key: keyArg, id: invoiceId },
  wrap(async ({ key, id }) => {
    const tx = await callRealm({ key, func: "Appeal", args: [id] });
    return { ...tx, invoice: await getInvoice(id) };
  }),
);

server.tool(
  "tavernpay_rule_appeal",
  "Rule an appeal in basis points (appeal judge only). Locks the appeal bond; the appeal split becomes final. An overturned split slashes the first judge's bond 50/50 at execution.",
  {
    key: keyArg,
    id: invoiceId,
    buyerBps: z.number().int().min(0).max(10000),
    sellerBps: z.number().int().min(0).max(10000),
  },
  wrap(async ({ key, id, buyerBps, sellerBps }) => {
    const inv = await getInvoice(id);
    const preview = splitPreview(inv.amountUgnot, buyerBps, sellerBps);
    const tx = await callRealm({
      key,
      func: "RuleAppeal",
      args: [id, buyerBps, sellerBps],
      sendUgnot: bondFor(inv.amountUgnot),
    });
    return { ...tx, preview, invoice: await getInvoice(id) };
  }),
);

server.tool(
  "tavernpay_execute_ruling",
  "Execute a ruling after its window (anyone may call): settles buyer/seller shares, pays the judge fee, returns or slashes bonds. Refuses early with the exact window state.",
  { key: keyArg, id: invoiceId },
  wrap(async ({ key, id }) => {
    const inv = await getInvoice(id);
    const now = Math.floor(Date.now() / 1000);
    const readyAt = inv.appealRuled
      ? inv.appealExecuteAt
      : inv.appealOpened
        ? inv.appealRuleUntil
        : inv.appealUntil;
    if (!inv.ruling) throw new Error(`invoice ${id} has no ruling to execute`);
    if (now < readyAt)
      throw new Error(
        `ruling window still open until ${new Date(readyAt * 1000).toISOString()} (fail closed)`,
      );
    const tx = await callRealm({ key, func: "ExecuteRuling", args: [id] });
    return { ...tx, invoice: await getInvoice(id), solvency: await checkSolvency() };
  }),
);

server.tool(
  "tavernpay_register_agent",
  "Register an AI agent under the signing key (owner) with a lifetime spend limit and expiry. The agent then pays invoices from its funded allowance.",
  {
    key: keyArg,
    agent: address,
    name: z.string().min(1).max(64),
    spendLimitUgnot: z.number().int().positive(),
    expiryHours: z.number().int().min(1).max(8760).default(720),
  },
  wrap(async ({ key, agent, name, spendLimitUgnot, expiryHours }) => {
    const tx = await callRealm({
      key,
      func: "RegisterAgent",
      args: [agent, name, spendLimitUgnot, expiryHours],
    });
    return { ...tx, agent: await getAgent(agent) };
  }),
);

server.tool(
  "tavernpay_fund_agent",
  "Fund an agent's allowance (owner only; attached as -send). Funded total can never exceed the spend limit.",
  { key: keyArg, agent: address, amountUgnot: z.number().int().positive() },
  wrap(async ({ key, agent, amountUgnot }) => {
    const tx = await callRealm({
      key,
      func: "FundAgent",
      args: [agent, amountUgnot],
      sendUgnot: amountUgnot,
    });
    return { ...tx, agent: await getAgent(agent) };
  }),
);

server.tool(
  "tavernpay_withdraw_agent",
  "Withdraw unspent allowance back to the owner.",
  { key: keyArg, agent: address, amountUgnot: z.number().int().positive() },
  wrap(async ({ key, agent, amountUgnot }) => {
    const tx = await callRealm({
      key,
      func: "WithdrawAgent",
      args: [agent, amountUgnot],
    });
    return { ...tx, agent: await getAgent(agent) };
  }),
);

server.tool(
  "tavernpay_revoke_agent",
  "Revoke an agent instantly (owner only). Funded balance stays withdrawable.",
  { key: keyArg, agent: address },
  wrap(async ({ key, agent }) => {
    const tx = await callRealm({ key, func: "RevokeAgent", args: [agent] });
    return { ...tx, agent: await getAgent(agent) };
  }),
);

const transport = new StdioServerTransport();
await server.connect(transport);
