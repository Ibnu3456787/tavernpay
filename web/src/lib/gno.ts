// TavernPay — server-side Gno reads.
//
// Reads go through the Onyx RPC `abci_query` path `vm/qeval_json` —
// server-side only (Next.js API routes), so the browser never touches the
// RPC directly and CORS can never block a judge.
//
// Until the realm is deployed (config.REALM_DEPLOYED === false), every
// reader falls back to the mock layer and reports `source: "mock"` so the
// UI can say so honestly. Swap point: flip the env flag once the realm is
// live — no frontend code changes. Once live, a failed read also falls back
// to mock with an "unreachable" notice — EXCEPT getInvoice(): a missing id
// is a legitimate live answer, so it returns live null (never mock data)
// after a GetStats() liveness probe proves the chain is up.
//
// The realm API is the DESIGN §3 surface (realm/tavernpay.gno is authoritative):
//   reads — GetStats(), ListInvoices(limit), ListAgents(limit), ListReceipts(limit),
//           GetInvoice(id), GetAgent(addr), GetEscrowBalance()
//   writes — see lib/adena.ts / lib/demo-cli.ts (Adena + gnokey paths).
//
// vm/qeval_json returns Amino JSON (see docs/DESIGN-tavernpay.md §3.4):
//   POST /?path=vm/qeval_json with data = base64("gno.land/r/.../tavernpay.Expr")
//   -> result.response.ResponseBase.Data = base64(EvalJSONResult JSON)
//   -> results[0] is an AminoTypedValue.
// Stored structs arrive as RefValue (an ObjectID) and must be resolved with a
// second call, vm/qobject_json (data = base64(ObjectID)).
// Decoding uses the vendored @gnojs/amino (lib/amino/): decodeN for the
// base64 little-endian N-fields. The library's own decodeTypedValue ->
// StateNode path drops address values (they come back as "</gno.StringValue>"),
// so this file walks the raw TypedValue with aminoPlain() instead and reads
// addresses (StringValue.value) directly. The walk is positional: struct
// fields arrive in declaration order (DESIGN §1), no names. Verified
// end-to-end against a live local gnodev realm populated with the full F1–F7
// flow set (see realm/LOCAL-VERIFY.md): GetStats, GetInvoice(2), GetAgent,
// ListInvoices(10), ListReceipts(10), GetEscrowBalance all decode to the
// exact values gnokey prints in text form.
//
// int64 values decode to DECIMAL STRINGS (u64-safe). Mappers convert to
// Number where the frontend type needs a number (ids, unix timestamps) and
// keep ugnot amounts as strings.

import {
  CHAIN_ID,
  REALM_DEPLOYED,
  REALM_PATH,
  REALM_V2_PATH,
  RPC_URL,
} from "./config";
import {
  mockActivity,
  mockAgents,
  mockEscrow,
  mockInvoice,
  mockInvoices,
} from "./mock";
import type {
  ActivityEvent,
  Agent,
  ApiEnvelope,
  EscrowSummary,
  Invoice,
  InvoiceStatus,
  V2Invoice,
  V2Showcase,
  V2Stats,
} from "./types";
import { formatGnot, shortAddr } from "./format";
import { decodeN } from "./amino/primitives";
import type {
  AminoTypedValue,
  AminoValue,
  QobjectResponse,
} from "./amino/types";

export const MOCK_NOTICE =
  "The TavernPay realm is not deployed on Onyx yet. These invoices, agents and events are realistic placeholders shaped exactly like the planned on-chain responses; they flip to live data automatically once the realm deploys.";

const UNREACHABLE_NOTICE =
  "The realm is deployed but the Onyx RPC did not answer — showing sample data until the chain is reachable again.";

/* ------------------------------------------------------------------ */
/* Wire shapes                                                         */
/* ------------------------------------------------------------------ */

/** One EvalJSONResult as returned inside ResponseBase.Data. */
interface EvalJSONResult {
  "@error"?: string;
  results?: AminoTypedValue[];
}

/* ------------------------------------------------------------------ */
/* Low-level RPC                                                       */
/* ------------------------------------------------------------------ */

function abciQuery(path: string, dataB64: string): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  return fetch(RPC_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: "tavernpay",
      method: "abci_query",
      params: { path, data: dataB64 },
    }),
    signal: controller.signal,
    cache: "no-store",
  }).finally(() => clearTimeout(timer));
}

function responseData(json: unknown): string | null {
  const r = json as {
    result?: { response?: { ResponseBase?: { Data?: string } } };
  };
  return r.result?.response?.ResponseBase?.Data ?? null;
}

/**
 * One `vm/qeval_json` call. Returns the raw AminoTypedValue of the first
 * result, or null on any failure (network, non-200, chain error, expression
 * panic — e.g. GetInvoice of a missing id — or no result). Never throws.
 */
async function qevalTyped(
  expr: string,
  realmPath: string = REALM_PATH,
): Promise<AminoTypedValue | null> {
  try {
    const res = await abciQuery(
      "vm/qeval_json",
      Buffer.from(`${realmPath}.${expr}`, "utf8").toString("base64"),
    );
    if (!res.ok) return null;
    const dataB64 = responseData(await res.json());
    if (!dataB64) return null;
    const ev = JSON.parse(
      Buffer.from(dataB64, "base64").toString("utf8"),
    ) as EvalJSONResult;
    if (ev["@error"] || !ev.results || ev.results.length === 0) return null;
    return ev.results[0] ?? null;
  } catch {
    return null;
  }
}

/**
 * Resolve one ObjectID (from a RefValue) via vm/qobject_json.
 * Returns the stored AminoValue (a StructValue for our structs).
 */
async function qobjectValue(objectId: string): Promise<AminoValue | null> {
  try {
    const res = await abciQuery(
      "vm/qobject_json",
      Buffer.from(objectId, "utf8").toString("base64"),
    );
    if (!res.ok) return null;
    const dataB64 = responseData(await res.json());
    if (!dataB64) return null;
    const ev = JSON.parse(
      Buffer.from(dataB64, "base64").toString("utf8"),
    ) as QobjectResponse;
    return ev.value ?? null;
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ */
/* Amino -> plain values                                               */
/* ------------------------------------------------------------------ */

/**
 * Convert one AminoTypedValue to a plain JS value.
 *   primitive int64/uint64/... -> decimal string (decodeN, base64 LE)
 *   primitive string           -> string ("" when the zero value is omitted)
 *   primitive bool             -> boolean
 *   address (.uverse.address)  -> "g1…" string ("" when unset)
 *   struct                     -> positional array of field values
 *   slice / array              -> array of element values
 *   RefValue                   -> resolved via qobject_json, then converted
 * Anything unrecognised -> null (callers treat it as a failed read).
 */
/**
 * Loose view of one Amino value/type. The vendored types are a wide union
 * (incl. an index-signature catch-all) that TypeScript cannot narrow by
 * "@type", so the walk below reads the wire fields through this structural
 * shape and checks each "@type" at runtime. The values it reads are the
 * documented Amino JSON shapes (DESIGN §3.4).
 */
type LooseValue = {
  "@type"?: string;
  ObjectID?: string;
  Fields?: AminoTypedValue[];
  Base?: LooseValue;
  List?: AminoTypedValue[];
  Offset?: string;
  Length?: string;
  value?: string;
};
type LooseType = { "@type"?: string; value?: string; ID?: string };

async function aminoPlain(
  tv: AminoTypedValue | { V: AminoValue },
): Promise<unknown> {
  if (!tv || typeof tv !== "object") return null;
  const t = (tv as AminoTypedValue).T as LooseType | undefined;
  const v = tv.V as LooseValue | undefined;
  const n = (tv as AminoTypedValue).N as string | undefined;

  if (v && v["@type"] === "/gno.RefValue") {
    const resolved = await qobjectValue(String(v.ObjectID ?? ""));
    if (resolved === null) return null;
    return aminoPlain({ V: resolved });
  }
  if (v && v["@type"] === "/gno.StructValue") {
    const out: unknown[] = [];
    for (const f of v.Fields ?? []) out.push(await aminoPlain(f));
    return out;
  }
  if (v && v["@type"] === "/gno.SliceValue") {
    const base = v.Base;
    if (base && base["@type"] === "/gno.ArrayValue") {
      const list = base.List ?? [];
      const off = parseInt(v.Offset || "0", 10);
      const len = parseInt(v.Length || "0", 10);
      const out: unknown[] = [];
      for (const e of list.slice(off, off + len))
        out.push(await aminoPlain(e));
      return out;
    }
    return [];
  }
  if (v && v["@type"] === "/gno.ArrayValue") {
    const out: unknown[] = [];
    for (const e of v.List ?? []) out.push(await aminoPlain(e));
    return out;
  }
  if (t && t["@type"] === "/gno.PrimitiveType") {
    const prim = parseInt(t.value ?? "", 10);
    // 16 = string, 8 = rune (treated as string here); 4 = bool, 2 = bool (gno).
    if (prim === 16 || prim === 8)
      return v && v["@type"] === "/gno.StringValue" ? v.value ?? "" : "";
    if (prim === 4 || prim === 2)
      return n ? decodeN(n, prim) === "true" : false;
    if (n) return decodeN(n, prim);
    return "0";
  }
  if (t && t["@type"] === "/gno.RefType" && t.ID === ".uverse.address") {
    return v && v["@type"] === "/gno.StringValue" ? v.value ?? "" : "";
  }
  return null;
}

/**
 * Run one qeval expression and return its Amino-decoded plain value, or
 * null on any failure. Never throws. (Kept as the public low-level entry
 * point; the typed getters below are what pages use.)
 */
export async function qevalJson(
  expr: string,
  realmPath: string = REALM_PATH,
): Promise<unknown> {
  const tv = await qevalTyped(expr, realmPath);
  if (tv === null) return null;
  return aminoPlain(tv);
}

/** Internal alias: same as qevalJson. */
async function qeval(
  expr: string,
  realmPath: string = REALM_PATH,
): Promise<unknown> {
  return qevalJson(expr, realmPath);
}

/* ------------------------------------------------------------------ */
/* Realm logical shapes -> frontend types (field order = DESIGN §1)    */
/* ------------------------------------------------------------------ */

// Invoice: ID, Creator, Payer, Agent, Amount, Memo, Judge, Status, Ruling,
// Reason, CreatedAt, ExpiresAt, PaidAt, ReleaseAfter, DisputedAt, RuledAt,
// AppealUntil, JudgeBond.
const REALM_STATUS: Record<string, InvoiceStatus> = {
  created: "Created",
  paid: "Paid",
  disputed: "Disputed",
  released: "Released",
  refunded: "Refunded",
  cancelled: "Cancelled",
};

function toNum(x: unknown): number {
  return typeof x === "string" ? Number(x) : 0;
}

function toStr(x: unknown): string {
  return typeof x === "string" ? x : "0";
}

function mapInvoice(f: unknown[]): Invoice {
  const status = String(f[7] ?? "");
  let mapped: InvoiceStatus = REALM_STATUS[status] ?? "Created";
  // The realm has no "expired" status: an unpaid invoice past its expiry
  // still reads "created" on-chain. Derive the display status here so live
  // rows match the mock rows (which carry "Expired").
  if (
    status === "created" &&
    toNum(f[11]) !== 0 &&
    toNum(f[11]) <= Math.floor(Date.now() / 1000)
  ) {
    mapped = "Expired";
  }
  const paidAt = toNum(f[12]);
  return {
    id: toNum(f[0]),
    payee: String(f[1] ?? ""),
    payer: String(f[2] ?? "") || null,
    amountUgnot: toStr(f[4]),
    memo: String(f[5] ?? ""),
    status: mapped,
    createdAt: toNum(f[10]),
    expiresAt: toNum(f[11]),
    judge: String(f[6] ?? ""),
    paidAt: paidAt === 0 ? null : paidAt,
    // The realm does not store a release timestamp or a tx hash.
    releasedAt: null,
    txHash: null,
    paidByAgent: String(f[3] ?? "") || null,
  };
}

// Agent: Agent, Owner, Name, SpendLimit, Funded, Spent, Expiry, Revoked,
// CreatedAt. (Funded is not shown by the UI; it is dropped here.)
function mapAgent(f: unknown[]): Agent {
  return {
    address: String(f[0] ?? ""),
    name: String(f[2] ?? ""),
    owner: String(f[1] ?? ""),
    spendLimitUgnot: toStr(f[3]),
    spentUgnot: toStr(f[5]),
    expiresAt: toNum(f[6]),
    revoked: f[7] === true,
    registeredAt: toNum(f[8]),
  };
}

// Receipt: ID, InvoiceID, Payer, Agent, Amount, PaidAt.
// The realm keeps no event log beyond receipts, so the live activity feed
// shows payments only (no InvoiceCreated / Disputed / Released events —
// the mock feed is richer and is used while offline).
function mapReceipt(f: unknown[]): ActivityEvent {
  const invoiceId = toNum(f[1]);
  const agent = String(f[3] ?? "");
  const amount = toStr(f[4]);
  const payer = String(f[2] ?? "");
  const detail = agent
    ? `Agent ${shortAddr(agent)} paid invoice #${invoiceId} — ${formatGnot(amount)}`
    : `${shortAddr(payer)} paid invoice #${invoiceId} — ${formatGnot(amount)} locked in escrow`;
  return {
    id: toNum(f[0]),
    kind: agent ? "AgentPaid" : "Paid",
    invoiceId,
    agentAddress: agent || null,
    actor: payer,
    amountUgnot: amount,
    at: toNum(f[5]),
    txHash: null,
    detail,
  };
}

// Stats: InvoiceCount, PaidCount, DisputedCount, ReleasedCount,
// RefundedCount, CancelledCount, EscrowTotal, AllowanceTotal, BondTotal,
// RealmBalance, AgentCount, ReceiptCount.
interface RealmStats {
  paidCount: number;
  escrowTotal: string;
}

function mapStats(f: unknown[]): RealmStats {
  return {
    paidCount: toNum(f[1]),
    escrowTotal: toStr(f[6]),
  };
}

/* ------------------------------------------------------------------ */
/* Chain liveness probe (used by /api/status)                          */
/* ------------------------------------------------------------------ */

/** Chain liveness probe (used by /api/status). Uses GET /status: the Onyx
 *  node's JSON-RPC `status` method rejects empty params, but the HTTP
 *  endpoint answers (verified in STACK.md §4). */
export async function chainStatus(): Promise<{
  ok: boolean;
  network?: string;
  height?: string;
}> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    const res = await fetch(`${RPC_URL}/status`, {
      signal: controller.signal,
      cache: "no-store",
    });
    if (!res.ok) return { ok: false };
    const json = (await res.json()) as {
      result?: { node_info?: { network?: string }; sync_info?: { latest_block_height?: string } };
    };
    return {
      ok: json.result?.node_info?.network === CHAIN_ID,
      network: json.result?.node_info?.network,
      height: json.result?.sync_info?.latest_block_height,
    };
  } catch {
    return { ok: false };
  } finally {
    clearTimeout(timer);
  }
}

/* ------------------------------------------------------------------ */
/* Public getters — ApiEnvelope, mock fallback on any failure          */
/* ------------------------------------------------------------------ */

function mock<T>(data: T): ApiEnvelope<T> {
  return { source: "mock", notice: MOCK_NOTICE, data };
}

function unreachable<T>(data: T): ApiEnvelope<T> {
  return { source: "mock", notice: UNREACHABLE_NOTICE, data };
}

export async function getInvoices(): Promise<ApiEnvelope<Invoice[]>> {
  if (!REALM_DEPLOYED) return mock(mockInvoices());
  const plain = await qeval("ListInvoices(20)");
  if (Array.isArray(plain)) {
    return {
      source: "live",
      data: plain.map((f) => mapInvoice(f as unknown[])),
    };
  }
  return unreachable(mockInvoices());
}

export async function getInvoice(id: number): Promise<ApiEnvelope<Invoice | null>> {
  if (!REALM_DEPLOYED) return mock(mockInvoice(id));
  const plain = await qeval(`GetInvoice(${id})`);
  if (Array.isArray(plain)) {
    return { source: "live", data: mapInvoice(plain) };
  }
  // GetInvoice panics when the id does not exist, and qevalTyped returns
  // null for that exactly as it does when the RPC is unreachable — so a
  // missing id must NOT fall back to mock data (a live "not found" would
  // look like a sample invoice to a judge). Probe liveness with GetStats():
  // if the chain answers, the invoice genuinely does not exist → live null
  // (the detail + receipt pages render an honest "not found" state). Only
  // when the chain itself is unreachable do we fall back to mock, with the
  // notice saying so.
  const statsPlain = await qeval("GetStats()");
  if (Array.isArray(statsPlain)) {
    return { source: "live", data: null };
  }
  return unreachable(mockInvoice(id));
}

export async function getAgents(): Promise<ApiEnvelope<Agent[]>> {
  if (!REALM_DEPLOYED) return mock(mockAgents());
  const plain = await qeval("ListAgents(20)");
  if (Array.isArray(plain)) {
    return {
      source: "live",
      data: plain.map((f) => mapAgent(f as unknown[])),
    };
  }
  return unreachable(mockAgents());
}

export async function getActivity(): Promise<ApiEnvelope<ActivityEvent[]>> {
  if (!REALM_DEPLOYED) return mock(mockActivity());
  const plain = await qeval("ListReceipts(20)");
  if (Array.isArray(plain)) {
    return {
      source: "live",
      data: plain.map((f) => mapReceipt(f as unknown[])),
    };
  }
  return unreachable(mockActivity());
}

export async function getEscrow(): Promise<ApiEnvelope<EscrowSummary>> {
  if (!REALM_DEPLOYED) return mock(mockEscrow());
  const [statsPlain, invoicesPlain] = await Promise.all([
    qeval("GetStats()"),
    qeval("ListInvoices(100)"),
  ]);
  if (Array.isArray(statsPlain) && Array.isArray(invoicesPlain)) {
    const stats = mapStats(statsPlain);
    const invoices = invoicesPlain.map((f) => mapInvoice(f as unknown[]));
    // NOTE: GetEscrowBalance() is NOT used here — it returns the realm's
    // whole ugnot balance (escrow + agent allowances + judge bonds), not the
    // escrow-only total. Stats.EscrowTotal is the locked-in-escrow figure.
    // Released/refunded totals are summed from the invoice list (exact while
    // the realm holds <= 100 invoices; the list call caps at 100).
    let releasedTotal = 0n;
    let refundedTotal = 0n;
    for (const inv of invoices) {
      if (inv.status === "Released")
        releasedTotal += BigInt(inv.amountUgnot);
      if (inv.status === "Refunded")
        refundedTotal += BigInt(inv.amountUgnot);
    }
    return {
      source: "live",
      data: {
        lockedUgnot: stats.escrowTotal,
        paidCount: stats.paidCount,
        releasedTotalUgnot: releasedTotal.toString(),
        refundedTotalUgnot: refundedTotal.toString(),
      },
    };
  }
  return unreachable(mockEscrow());
}

/* ------------------------------------------------------------------ */
/* TavernPay v2 showcase (partial rulings)                             */
/* ------------------------------------------------------------------ */

// V2 Stats: InvoiceCount, PaidCount, DisputedCount, ReleasedCount,
// RefundedCount, SettledCount, CancelledCount, EscrowTotal,
// AllowanceTotal, BondTotal, RealmBalance, AgentCount, ReceiptCount.
function mapV2Stats(f: unknown[]): V2Stats {
  return {
    invoiceCount: toNum(f[0]),
    paidCount: toNum(f[1]),
    disputedCount: toNum(f[2]),
    releasedCount: toNum(f[3]),
    refundedCount: toNum(f[4]),
    settledCount: toNum(f[5]),
    cancelledCount: toNum(f[6]),
    escrowTotalUgnot: toStr(f[7]),
    allowanceTotalUgnot: toStr(f[8]),
    bondTotalUgnot: toStr(f[9]),
    realmBalanceUgnot: toStr(f[10]),
    agentCount: toNum(f[11]),
    receiptCount: toNum(f[12]),
  };
}

// V2 Invoice field order mirrors realm-v2/tavernpay2.gno.
function mapV2Invoice(f: unknown[]): V2Invoice {
  return {
    id: toNum(f[0]),
    creator: String(f[1] ?? ""),
    payer: String(f[2] ?? "") || null,
    agent: String(f[3] ?? "") || null,
    amountUgnot: toStr(f[4]),
    memo: String(f[5] ?? ""),
    judge: String(f[6] ?? ""),
    appealJudge: String(f[7] ?? ""),
    status: String(f[8] ?? ""),
    ruling: String(f[9] ?? ""),
    buyerBps: toNum(f[10]),
    sellerBps: toNum(f[11]),
    reason: String(f[12] ?? ""),
    createdAt: toNum(f[13]),
    expiresAt: toNum(f[14]),
    paidAt: toNum(f[15]),
    disputedAt: toNum(f[17]),
    ruledAt: toNum(f[18]),
    appealUntil: toNum(f[19]),
    judgeBondUgnot: toStr(f[20]),
    appealOpened: f[21] === true,
    appealRuled: f[25] === true,
    appealBuyerBps: toNum(f[26]),
    appealSellerBps: toNum(f[27]),
    appealExecuteAt: toNum(f[29]),
    appealJudgeBondUgnot: toStr(f[30]),
    settledBuyerUgnot: toStr(f[31]),
    settledSellerUgnot: toStr(f[32]),
    settledJudgeFeeUgnot: toStr(f[33]),
  };
}

export async function getV2Showcase(): Promise<ApiEnvelope<V2Showcase | null>> {
  const [statsPlain, invoicePlain] = await Promise.all([
    qeval("GetStats()", REALM_V2_PATH),
    qeval("GetInvoice(1)", REALM_V2_PATH),
  ]);
  if (Array.isArray(statsPlain)) {
    return {
      source: "live",
      data: {
        stats: mapV2Stats(statsPlain),
        invoice: Array.isArray(invoicePlain)
          ? mapV2Invoice(invoicePlain)
          : null,
      },
    };
  }
  return {
    source: "mock",
    notice:
      "The TavernPay v2 realm is deployed, but the Onyx RPC did not answer this read. The recorded transaction evidence on this page is still shown.",
    data: null,
  };
}
