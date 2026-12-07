#!/usr/bin/env node
// agent-job.mjs — runnable example + end-to-end verification harness.
//
// Drives the TavernPay MCP server over stdio exactly as an MCP client
// (Claude Code, Cursor, a custom agent) would, and runs one complete
// paid-job cycle on the live Onyx testnet realm:
//
//   owner registers agent -> owner funds allowance -> creator invoices
//   -> agent pays from allowance -> owner confirms delivery (escrow
//   released to the creator) -> solvency verified.
//
// Keys are gnokey key names on this machine (testnet demo keys). The
// server simulates every write before broadcasting and fails closed.
//
// Usage:
//   TAVERNPAY_KEY_PASSWORD=… node example/agent-job.mjs
//   TAVERNPAY_KEY_PASSWORD=… node example/agent-job.mjs --dry-run
//     (--dry-run runs reads + split preview only; broadcasts nothing)

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const dryRun = process.argv.includes("--dry-run");

const KEYS = {
  owner: process.env.TP_OWNER_KEY || "owner",
  agent: process.env.TP_AGENT_KEY || "agent",
  creator: process.env.TP_CREATOR_KEY || "creator",
  judge: process.env.TP_JUDGE_KEY || "judge",
  appealJudge: process.env.TP_APPEAL_KEY || "alice",
};
const AMOUNT = Number(process.env.TP_AMOUNT_UGNOT || 1_500_000);
const FUND = Number(process.env.TP_FUND_UGNOT || 2_000_000);

const transport = new StdioClientTransport({
  command: "node",
  args: [join(here, "..", "src", "index.js")],
  env: {
    ...process.env,
    TAVERNPAY_KEYS: Object.values(KEYS).join(","),
    PATH: `${process.env.HOME}/go/bin:${process.env.PATH}`,
  },
});
const client = new Client({ name: "tavernpay-example", version: "1.0.0" });
await client.connect(transport);

const log = [];
async function call(name, args = {}) {
  const res = await client.callTool({ name, arguments: args });
  const text = res.content?.[0]?.text ?? "";
  if (res.isError) throw new Error(`${name} failed: ${text}`);
  const data = JSON.parse(text);
  log.push({ tool: name, args, result: data });
  console.log(`\n== ${name} ==\n${JSON.stringify(data, null, 2)}`);
  return data;
}

try {
  const tools = await client.listTools();
  console.log(`MCP tools available: ${tools.tools.map((t) => t.name).join(", ")}`);

  await call("tavernpay_stats");
  await call("tavernpay_solvency");
  await call("tavernpay_split_preview", {
    amountUgnot: 1000003,
    buyerBps: 6000,
    sellerBps: 4000,
  });

  if (dryRun) {
    console.log("\n--dry-run: reads verified, nothing broadcast.");
    process.exit(0);
  }

  const agentAddr = (await call("tavernpay_key_address", { key: KEYS.agent })).address;
  const judgeAddr = (await call("tavernpay_key_address", { key: KEYS.judge })).address;
  const appealAddr = (await call("tavernpay_key_address", { key: KEYS.appealJudge })).address;

  // Register the agent if this realm has not seen it yet.
  let agent = null;
  try {
    agent = await call("tavernpay_get_agent", { agent: agentAddr });
  } catch {
    agent = null;
  }
  if (!agent) {
    await call("tavernpay_register_agent", {
      key: KEYS.owner,
      agent: agentAddr,
      name: "ModtDoctor MCP agent",
      spendLimitUgnot: 5_000_000,
      expiryHours: 720,
    });
  }
  await call("tavernpay_fund_agent", {
    key: KEYS.owner,
    agent: agentAddr,
    amountUgnot: FUND,
  });

  const created = await call("tavernpay_create_invoice", {
    key: KEYS.creator,
    amountUgnot: AMOUNT,
    memo: "MCP paid job: agent escrow cycle via tavernpay-mcp",
    judge: judgeAddr,
    appealJudge: appealAddr,
    expiryHours: 168,
  });
  const id = created.invoiceId;

  await call("tavernpay_pay_as_agent", { key: KEYS.agent, id });
  const released = await call("tavernpay_confirm_delivery", { key: KEYS.owner, id });
  if (released.invoice.status !== "released")
    throw new Error(`expected released, got ${released.invoice.status}`);

  const solvency = await call("tavernpay_solvency");
  if (!solvency.solvent) throw new Error("solvency invariant broken");

  console.log(`\nPAID JOB COMPLETE: invoice #${id} released ${AMOUNT} ugnot to the creator via agent escrow.`);
} finally {
  await client.close();
}
