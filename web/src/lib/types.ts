// TavernPay — data shapes.
//
// These are the FRONTEND types produced by the mappers in lib/gno.ts from the
// realm's Amino positional responses (see web/CONTRACT.md + DESIGN §1–§3).
// The mock layer (lib/mock.ts) returns exactly these shapes, so swapping
// mock -> live is a one-line change in lib/gno.ts. Two fields are always
// null live: releasedAt and txHash (the realm stores neither); "Expired" is
// derived in the mapper (the realm has no expired status).

export type InvoiceStatus =
  | "Created" // open, awaiting payment
  | "Paid" // funds locked in escrow
  | "Released" // escrow released to payee
  | "Refunded" // escrow refunded to payer
  | "Disputed" // under judge review
  | "Expired" // passed expiry unpaid
  | "Cancelled"; // cancelled by creator before payment

export interface Invoice {
  id: number;
  payee: string; // g1… address that receives on release
  payer: string | null; // g1… address that paid (null until Paid)
  amountUgnot: string; // integer ugnot, as a string (u64-safe)
  memo: string;
  status: InvoiceStatus;
  /** Unix seconds. */
  createdAt: number;
  /** Unix seconds; 0 = no expiry. */
  expiresAt: number;
  /** Fixed neutral judge (g1…), set at creation. */
  judge: string;
  paidAt: number | null;
  releasedAt: number | null;
  txHash: string | null; // last settlement tx
  /** g1… address of the agent that paid, if an agent paid. */
  paidByAgent: string | null;
}

export interface Agent {
  address: string; // agent g1… address
  name: string;
  owner: string; // owner g1… address
  spendLimitUgnot: string;
  spentUgnot: string;
  /** Unix seconds; 0 = never expires. */
  expiresAt: number;
  revoked: boolean;
  registeredAt: number;
}

export type ActivityKind =
  | "InvoiceCreated"
  | "Paid"
  | "AgentPaid"
  | "Released"
  | "Refunded"
  | "Disputed"
  | "DisputeResolved"
  | "AgentRegistered"
  | "AgentRevoked"
  | "Cancelled"
  | "Expired";

export interface ActivityEvent {
  id: number;
  kind: ActivityKind;
  invoiceId: number | null;
  agentAddress: string | null;
  actor: string; // g1… address that caused the event
  amountUgnot: string | null;
  /** Unix seconds. */
  at: number;
  txHash: string | null;
  detail: string; // human-readable, e.g. "Agent Pip paid #3 (2.5 GNOT)"
}

export interface EscrowSummary {
  /** Total ugnot currently locked in escrow (== sum of Paid invoices). */
  lockedUgnot: string;
  paidCount: number;
  releasedTotalUgnot: string;
  refundedTotalUgnot: string;
}

export interface V2Stats {
  invoiceCount: number;
  paidCount: number;
  disputedCount: number;
  releasedCount: number;
  refundedCount: number;
  settledCount: number;
  cancelledCount: number;
  escrowTotalUgnot: string;
  allowanceTotalUgnot: string;
  bondTotalUgnot: string;
  realmBalanceUgnot: string;
  agentCount: number;
  receiptCount: number;
}

export interface V2Invoice {
  id: number;
  creator: string;
  payer: string | null;
  agent: string | null;
  amountUgnot: string;
  memo: string;
  judge: string;
  appealJudge: string;
  status: string;
  ruling: string;
  buyerBps: number;
  sellerBps: number;
  reason: string;
  createdAt: number;
  expiresAt: number;
  paidAt: number;
  disputedAt: number;
  ruledAt: number;
  appealUntil: number;
  judgeBondUgnot: string;
  appealOpened: boolean;
  appealRuled: boolean;
  appealBuyerBps: number;
  appealSellerBps: number;
  appealExecuteAt: number;
  appealJudgeBondUgnot: string;
  settledBuyerUgnot: string;
  settledSellerUgnot: string;
  settledJudgeFeeUgnot: string;
}

export interface V2Showcase {
  stats: V2Stats;
  invoice: V2Invoice | null;
}

export type DataSource = "live" | "mock";

export interface ApiEnvelope<T> {
  source: DataSource;
  /** Present when source === "mock": why live data is unavailable. */
  notice?: string;
  data: T;
}
