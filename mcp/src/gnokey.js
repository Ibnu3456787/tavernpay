// gnokey.js — write path for the TavernPay MCP server.
//
// Writes shell out to `gnokey maketx call` against the Onyx testnet RPC.
// Safety rails (fail closed):
//   - Only keys named in TAVERNPAY_KEYS (comma-separated gnokey key names)
//     may sign. No list configured -> all writes refused.
//   - Every write is simulated first (`-simulate only`); a failed simulation
//     aborts before anything is broadcast.
//   - Amounts are capped by TAVERNPAY_MAX_UGNOT (default 5,000,000 ugnot).
//   - Chain id is pinned (default onyx-1, a testnet). This server is a
//     testnet tool; it never touches mainnet value.
//   - The key password comes from TAVERNPAY_KEY_PASSWORD and is passed via
//     stdin only — never logged, never returned in tool output.

import { spawn } from "node:child_process";
import { CHAIN_ID, REALM_PATH, RPC_URL } from "./gno.js";

const GNOKEY_BIN = process.env.TAVERNPAY_GNOKEY || "gnokey";
const GAS_FEE = process.env.TAVERNPAY_GAS_FEE || "200000ugnot";
const GAS_WANTED = process.env.TAVERNPAY_GAS_WANTED || "10000000";
const MAX_UGNOT = Number(process.env.TAVERNPAY_MAX_UGNOT || 5_000_000);
const MAX_ATTEMPTS = 4; // egress stalls ("context deadline exceeded") retry

function allowedKeys() {
  return (process.env.TAVERNPAY_KEYS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function runGnokeOnce(args, password) {
  return new Promise((resolve) => {
    const child = spawn(GNOKEY_BIN, args, { stdio: ["pipe", "pipe", "pipe"] });
    let out = "";
    let err = "";
    const timer = setTimeout(() => child.kill("SIGKILL"), 75_000);
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (err += d));
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code: code ?? 1, out, err });
    });
    child.on("error", (e) => {
      clearTimeout(timer);
      resolve({ code: 1, out, err: String(e) });
    });
    child.stdin.write(password + "\n");
    child.stdin.end();
  });
}

async function runGnoke(args, password) {
  let last;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    last = await runGnokeOnce(args, password);
    const combined = last.out + last.err;
    if (!combined.includes("context deadline exceeded")) return last;
    await new Promise((r) => setTimeout(r, 5000));
  }
  return last;
}

function parseTx(output) {
  const hash = output.match(/TX HASH:\s*(\S+)/)?.[1] ?? null;
  const height = output.match(/HEIGHT:\s*(\d+)/)?.[1] ?? null;
  const gasUsed = output.match(/GAS USED:\s*(\d+)/)?.[1] ?? null;
  const ok = /OK!/.test(output);
  return { ok, txHash: hash, height: height ? Number(height) : null, gasUsed: gasUsed ? Number(gasUsed) : null };
}

/**
 * Call one realm function with the named gnokey key.
 * opts: { sendUgnot?: number } — coins attached via -send.
 * Returns { txHash, height, gasUsed, simulation: "passed" }.
 * Throws (broadcasting nothing) when a guardrail or the simulation fails.
 */
export async function callRealm({ key, func, args = [], sendUgnot = 0 }) {
  const keys = allowedKeys();
  if (keys.length === 0)
    throw new Error(
      "writes disabled: set TAVERNPAY_KEYS to a comma-separated list of gnokey key names",
    );
  if (!keys.includes(key))
    throw new Error(`key "${key}" is not in TAVERNPAY_KEYS (fail closed)`);
  const password = process.env.TAVERNPAY_KEY_PASSWORD;
  if (!password)
    throw new Error("TAVERNPAY_KEY_PASSWORD is not set (fail closed)");
  if (sendUgnot < 0 || sendUgnot > MAX_UGNOT)
    throw new Error(
      `send amount ${sendUgnot} ugnot exceeds cap ${MAX_UGNOT} (fail closed)`,
    );

  const base = [
    "maketx",
    "call",
    "-pkgpath",
    REALM_PATH,
    "-func",
    func,
    ...args.flatMap((a) => ["-args", String(a)]),
    ...(sendUgnot > 0 ? ["-send", `${sendUgnot}ugnot`] : []),
    "-gas-fee",
    GAS_FEE,
    "-gas-wanted",
    GAS_WANTED,
    "-chainid",
    CHAIN_ID,
    "-remote",
    RPC_URL,
    "-insecure-password-stdin",
  ];

  // 1) Simulate (dry run — broadcasts nothing).
  const sim = await runGnoke([...base, "-simulate", "only", key], password);
  const simOut = sim.out + sim.err;
  if (sim.code !== 0 || /panic|error/i.test(simOut.split("\n").slice(-6).join("\n")) && !/OK!/.test(simOut)) {
    throw new Error(
      `simulation failed for ${func}; nothing broadcast. gnokey said: ${simOut.trim().slice(-500)}`,
    );
  }

  // 2) Broadcast (gnokey re-simulates by default with -simulate test).
  const res = await runGnoke([...base, "-simulate", "test", key], password);
  const out = res.out + res.err;
  const tx = parseTx(out);
  if (res.code !== 0 || !tx.ok || !tx.txHash) {
    throw new Error(
      `broadcast of ${func} did not confirm; treat outcome as unknown and verify on-chain before retrying. gnokey said: ${out.trim().slice(-500)}`,
    );
  }
  return { ...tx, simulation: "passed", func, key };
}

/** Resolve a gnokey key name to its bech32 address (read-only). */
export async function keyAddress(key) {
  const password = process.env.TAVERNPAY_KEY_PASSWORD || "";
  const res = await runGnoke(["list"], password);
  const line = (res.out + res.err)
    .split("\n")
    .find((l) => l.includes(`. ${key} (local)`));
  const addr = line?.match(/addr:\s*(g1[0-9a-z]+)/)?.[1];
  if (!addr) throw new Error(`gnokey key "${key}" not found`);
  return addr;
}
