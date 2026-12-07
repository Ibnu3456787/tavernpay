// gno.js — read client for the TavernPay v2 realm on Gno Onyx testnet.
//
// Reads go through the Onyx RPC `abci_query` path `vm/qeval_json`, which
// returns Amino JSON. This module decodes it to plain JS values using the
// same proven approach as the TavernPay web frontend (web/src/lib/gno.ts):
//   - primitive int64/etc. -> decimal string (N field, base64 little-endian)
//   - primitive string     -> string ("" when the zero value is omitted)
//   - primitive bool       -> boolean
//   - address              -> "g1…" string ("" when unset)
//   - struct               -> positional array of field values
//   - slice / array        -> array of element values
//   - RefValue             -> resolved via vm/qobject_json, then converted
//
// Field order below mirrors tavernpay2.gno struct declarations exactly.

export const RPC_URL =
  process.env.TAVERNPAY_RPC || "https://rpc.onyx.testnets.gno.land:443";
export const REALM_PATH =
  process.env.TAVERNPAY_REALM ||
  "gno.land/r/g12anqc5cfe65ekt6mxne4fae27j6g9j89at7kzd/tavernpay2";
export const CHAIN_ID = process.env.TAVERNPAY_CHAINID || "onyx-1";

const QUERY_TIMEOUT_MS = 20000;

async function abciQuery(path, dataB64) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), QUERY_TIMEOUT_MS);
  try {
    const res = await fetch(RPC_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: "tavernpay-mcp",
        method: "abci_query",
        params: { path, data: dataB64 },
      }),
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`RPC HTTP ${res.status}`);
    const json = await res.json();
    const data = json?.result?.response?.ResponseBase?.Data;
    if (!data) throw new Error("RPC returned no data");
    return JSON.parse(Buffer.from(data, "base64").toString("utf8"));
  } finally {
    clearTimeout(timer);
  }
}

// N field: 8-byte little-endian value, base64-encoded (GnoVM PrimitiveType).
function decodeN(base64, primValue) {
  const buf = new Uint8Array(8);
  const raw = Buffer.from(base64, "base64");
  buf.set(raw.subarray(0, 8));
  const view = new DataView(buf.buffer);
  switch (primValue) {
    case 4: // Bool
    case 2: // UntypedBool
      return buf[0] !== 0 ? "true" : "false";
    case 32: // Int
    case 1024: // Int64
      return view.getBigInt64(0, true).toString();
    case 64: // Int8
      return view.getInt8(0).toString();
    case 128: // Int16
      return view.getInt16(0, true).toString();
    case 256: // UntypedRune
    case 512: // Int32
      return view.getInt32(0, true).toString();
    case 2048: // Uint
    case 65536: // Uint64
      return view.getBigUint64(0, true).toString();
    case 4096: // Uint8
    case 8192: // DataByte
      return buf[0].toString();
    case 16384: // Uint16
      return view.getUint16(0, true).toString();
    case 32768: // Uint32
      return view.getUint32(0, true).toString();
    default:
      return "0";
  }
}

async function qobjectValue(objectId) {
  const ev = await abciQuery(
    "vm/qobject_json",
    Buffer.from(objectId, "utf8").toString("base64"),
  );
  return ev.value ?? null;
}

async function aminoPlain(tv) {
  if (!tv || typeof tv !== "object") return null;
  const t = tv.T;
  const v = tv.V;
  const n = tv.N;

  if (v && v["@type"] === "/gno.RefValue") {
    const resolved = await qobjectValue(String(v.ObjectID ?? ""));
    if (resolved === null) return null;
    return aminoPlain({ V: resolved });
  }
  if (v && v["@type"] === "/gno.StructValue") {
    const out = [];
    for (const f of v.Fields ?? []) out.push(await aminoPlain(f));
    return out;
  }
  if (v && v["@type"] === "/gno.SliceValue") {
    const base = v.Base;
    if (base && base["@type"] === "/gno.ArrayValue") {
      const list = base.List ?? [];
      const off = parseInt(v.Offset || "0", 10);
      const len = parseInt(v.Length || "0", 10);
      const out = [];
      for (const e of list.slice(off, off + len)) out.push(await aminoPlain(e));
      return out;
    }
    return [];
  }
  if (v && v["@type"] === "/gno.ArrayValue") {
    const out = [];
    for (const e of v.List ?? []) out.push(await aminoPlain(e));
    return out;
  }
  if (t && t["@type"] === "/gno.PrimitiveType") {
    const prim = parseInt(t.value ?? "", 10);
    if (prim === 16 || prim === 8)
      return v && v["@type"] === "/gno.StringValue" ? v.value ?? "" : "";
    if (prim === 4 || prim === 2) return n ? decodeN(n, prim) === "true" : false;
    if (n) return decodeN(n, prim);
    return "0";
  }
  if (t && t["@type"] === "/gno.RefType" && t.ID === ".uverse.address") {
    return v && v["@type"] === "/gno.StringValue" ? v.value ?? "" : "";
  }
  return null;
}

/** Run one qeval expression against the realm; throws on chain/RPC error. */
export async function qeval(expr) {
  const ev = await abciQuery(
    "vm/qeval_json",
    Buffer.from(`${REALM_PATH}.${expr}`, "utf8").toString("base64"),
  );
  if (ev["@error"]) throw new Error(`qeval ${expr}: ${ev["@error"]}`);
  if (!ev.results || ev.results.length === 0)
    throw new Error(`qeval ${expr}: no results`);
  return aminoPlain(ev.results[0]);
}

/* ------------------------------------------------------------------ */
/* Struct field maps (order = tavernpay2.gno declarations)             */
/* ------------------------------------------------------------------ */

const num = (x) => (typeof x === "string" ? Number(x) : 0);
const str = (x) => (typeof x === "string" ? x : "");

export function mapStats(f) {
  return {
    invoiceCount: num(f[0]),
    paidCount: num(f[1]),
    disputedCount: num(f[2]),
    releasedCount: num(f[3]),
    refundedCount: num(f[4]),
    settledCount: num(f[5]),
    cancelledCount: num(f[6]),
    escrowTotalUgnot: num(f[7]),
    allowanceTotalUgnot: num(f[8]),
    bondTotalUgnot: num(f[9]),
    realmBalanceUgnot: num(f[10]),
    agentCount: num(f[11]),
    receiptCount: num(f[12]),
  };
}

export function mapInvoice(f) {
  return {
    id: num(f[0]),
    creator: str(f[1]),
    payer: str(f[2]),
    agent: str(f[3]),
    amountUgnot: num(f[4]),
    memo: str(f[5]),
    judge: str(f[6]),
    appealJudge: str(f[7]),
    status: str(f[8]),
    ruling: str(f[9]),
    buyerBps: num(f[10]),
    sellerBps: num(f[11]),
    reason: str(f[12]),
    createdAt: num(f[13]),
    expiresAt: num(f[14]),
    paidAt: num(f[15]),
    releaseAfter: num(f[16]),
    disputedAt: num(f[17]),
    ruledAt: num(f[18]),
    appealUntil: num(f[19]),
    judgeBondUgnot: num(f[20]),
    appealOpened: f[21] === true,
    appealedBy: str(f[22]),
    appealedAt: num(f[23]),
    appealRuleUntil: num(f[24]),
    appealRuled: f[25] === true,
    appealBuyerBps: num(f[26]),
    appealSellerBps: num(f[27]),
    appealRuledAt: num(f[28]),
    appealExecuteAt: num(f[29]),
    appealJudgeBondUgnot: num(f[30]),
    settledBuyerUgnot: num(f[31]),
    settledSellerUgnot: num(f[32]),
    settledJudgeFeeUgnot: num(f[33]),
  };
}

export function mapAgent(f) {
  return {
    agent: str(f[0]),
    owner: str(f[1]),
    name: str(f[2]),
    spendLimitUgnot: num(f[3]),
    fundedUgnot: num(f[4]),
    spentUgnot: num(f[5]),
    expiry: num(f[6]),
    revoked: f[7] === true,
    createdAt: num(f[8]),
  };
}

export function mapReceipt(f) {
  return {
    id: num(f[0]),
    invoiceId: num(f[1]),
    payer: str(f[2]),
    agent: str(f[3]),
    amountUgnot: num(f[4]),
    paidAt: num(f[5]),
  };
}

/* ------------------------------------------------------------------ */
/* Typed reads                                                         */
/* ------------------------------------------------------------------ */

export async function getStats() {
  return mapStats(await qeval("GetStats()"));
}

export async function getInvoice(id) {
  return mapInvoice(await qeval(`GetInvoice(${id})`));
}

export async function listInvoices(limit = 20) {
  const rows = await qeval(`ListInvoices(${limit})`);
  return (rows ?? []).map(mapInvoice);
}

export async function getAgent(address) {
  return mapAgent(await qeval(`GetAgent(${JSON.stringify(address)})`));
}

export async function listAgents(limit = 20) {
  const rows = await qeval(`ListAgents(${limit})`);
  return (rows ?? []).map(mapAgent);
}

export async function listReceipts(limit = 20) {
  const rows = await qeval(`ListReceipts(${limit})`);
  return (rows ?? []).map(mapReceipt);
}

/** Solvency: realm balance must equal escrow + allowances + bonds. */
export async function checkSolvency() {
  const s = await getStats();
  const pools =
    s.escrowTotalUgnot + s.allowanceTotalUgnot + s.bondTotalUgnot;
  return {
    solvent: s.realmBalanceUgnot === pools,
    realmBalanceUgnot: s.realmBalanceUgnot,
    escrowTotalUgnot: s.escrowTotalUgnot,
    allowanceTotalUgnot: s.allowanceTotalUgnot,
    bondTotalUgnot: s.bondTotalUgnot,
    poolsTotalUgnot: pools,
    differenceUgnot: s.realmBalanceUgnot - pools,
  };
}

/**
 * Mirror of the realm's splitSettlement(): 1% judge fee first, buyer share
 * floored from the net amount, every remainder ugnot to the seller, so
 * buyer + seller + fee == amount exactly (zero dust).
 */
export function splitPreview(amountUgnot, buyerBps, sellerBps) {
  if (
    !Number.isInteger(buyerBps) ||
    !Number.isInteger(sellerBps) ||
    buyerBps < 0 ||
    buyerBps > 10000 ||
    sellerBps < 0 ||
    sellerBps > 10000 ||
    buyerBps + sellerBps !== 10000
  ) {
    throw new Error("buyerBps + sellerBps must sum to exactly 10000");
  }
  const amount = BigInt(amountUgnot);
  const fee = amount / 100n;
  const net = amount - fee;
  const buyer = (net * BigInt(buyerBps)) / 10000n;
  const seller = net - buyer;
  return {
    amountUgnot: Number(amount),
    judgeFeeUgnot: Number(fee),
    buyerShareUgnot: Number(buyer),
    sellerShareUgnot: Number(seller),
    sumCheckUgnot: Number(buyer + seller + fee),
  };
}

/** Judge bond formula: max(amount/10, 100000) ugnot. */
export function bondFor(amountUgnot) {
  return Math.max(Math.floor(amountUgnot / 10), 100000);
}
