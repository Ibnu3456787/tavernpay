#!/usr/bin/env node
// dispute-job.mjs — dispute + basis-point ruling cycle via the MCP server.
//
//   creator invoices -> payer pays into escrow -> payer disputes ->
//   judge rules 60/40 (buyer/seller bps) with bond locked.
//
// Settlement executes after the 48h appeal window via
// tavernpay_execute_ruling; this script prints the exact ready time and
// the expected split so execution can be scheduled and verified later.
//
// Usage: TAVERNPAY_KEY_PASSWORD=… node example/dispute-job.mjs

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const KEYS = {
  payer: process.env.TP_PAYER_KEY || "payer",
  creator: process.env.TP_CREATOR_KEY || "creator",
  judge: process.env.TP_JUDGE_KEY || "judge",
  appealJudge: process.env.TP_APPEAL_KEY || "alice",
};
const AMOUNT = Number(process.env.TP_AMOUNT_UGNOT || 1_000_003);
const BUYER_BPS = Number(process.env.TP_BUYER_BPS || 6000);
const SELLER_BPS = 10000 - BUYER_BPS;

const transport = new StdioClientTransport({
  command: "node",
  args: [join(here, "..", "src", "index.js")],
  env: {
    ...process.env,
    TAVERNPAY_KEYS: Object.values(KEYS).join(","),
    PATH: `${process.env.HOME}/go/bin:${process.env.PATH}`,
  },
});
const client = new Client({ name: "tavernpay-dispute-example", version: "1.0.0" });
await client.connect(transport);

async function call(name, args = {}) {
  const res = await client.callTool({ name, arguments: args });
  const text = res.content?.[0]?.text ?? "";
  if (res.isError) throw new Error(`${name} failed: ${text}`);
  const data = JSON.parse(text);
  console.log(`\n== ${name} ==\n${JSON.stringify(data, null, 2)}`);
  return data;
}

try {
  const judgeAddr = (await call("tavernpay_key_address", { key: KEYS.judge })).address;
  const appealAddr = (await call("tavernpay_key_address", { key: KEYS.appealJudge })).address;

  const created = await call("tavernpay_create_invoice", {
    key: KEYS.creator,
    amountUgnot: AMOUNT,
    memo: "MCP dispute job: partial delivery, bps ruling expected",
    judge: judgeAddr,
    appealJudge: appealAddr,
    expiryHours: 168,
  });
  const id = created.invoiceId;

  await call("tavernpay_pay_invoice", { key: KEYS.payer, id });
  await call("tavernpay_open_dispute", {
    key: KEYS.payer,
    id,
    reason: "Delivered work covers ~40% of the agreed scope; requesting a proportional split.",
  });
  const ruled = await call("tavernpay_rule_dispute", {
    key: KEYS.judge,
    id,
    buyerBps: BUYER_BPS,
    sellerBps: SELLER_BPS,
  });

  const readyAt = ruled.invoice.appealUntil;
  console.log(
    `\nRULING RECORDED: invoice #${id} ruled ${BUYER_BPS}/${SELLER_BPS}. ` +
      `Expected settlement: buyer ${ruled.preview.buyerShareUgnot}, seller ${ruled.preview.sellerShareUgnot}, ` +
      `judge fee ${ruled.preview.judgeFeeUgnot} ugnot. ` +
      `Execute after ${new Date(readyAt * 1000).toISOString()} via tavernpay_execute_ruling.`,
  );
} finally {
  await client.close();
}
