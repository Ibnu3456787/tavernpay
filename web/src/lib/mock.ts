// TavernPay — mock data layer.
//
// Shaped EXACTLY like the planned `vm/qeval_json` responses (see types.ts
// + CONTRACT.md). The API routes serve this until the realm is deployed on
// Onyx; the frontend never knows the difference — it only sees the envelope
// `{ source: "mock" | "live", data }`.
//
// Mock actors (clearly fictional testnet personas, not real users):
//   - tavern keeper "Mira"  g1mira…  (payee of most invoices)
//   - regular "Bram"       g1bram…  (human payer)
//   - agent "Pip"          g1pip…   (registered agent, pays autonomously)
//   - judge "Sage"         g1sage…  (fixed neutral judge)

import type { ActivityEvent, Agent, EscrowSummary, Invoice } from "./types";

const H = 3600;
const now = () => Math.floor(Date.now() / 1000);

export const MOCK_ACTORS = {
  mira: "g1mirakeeper7x9q2v5tavernpay0000000000000000",
  bram: "g1bramregular4k8m3n6tavernpay000000000000000",
  pip: "g1pipagentbot9z2w8tavernpay000000000000000000",
  sage: "g1sagejudge1a4b7tavernpay0000000000000000000",
  nell: "g1nellbrewer5d6f2tavernpay000000000000000000",
} as const;

function seedInvoices(): Invoice[] {
  const t = now();
  return [
    {
      id: 7,
      payee: MOCK_ACTORS.mira,
      payer: null,
      amountUgnot: "8500000",
      memo: "Barrel of ember ale — Winterfest order, 2 kegs",
      status: "Created",
      createdAt: t - 2 * H,
      expiresAt: t + 46 * H,
      judge: MOCK_ACTORS.sage,
      paidAt: null,
      releasedAt: null,
      txHash: null,
      paidByAgent: null,
    },
    {
      id: 6,
      payee: MOCK_ACTORS.mira,
      payer: MOCK_ACTORS.bram,
      amountUgnot: "2500000",
      memo: "Table 12 — roast boar + honey mead (Friday night)",
      status: "Paid",
      createdAt: t - 26 * H,
      expiresAt: t + 22 * H,
      judge: MOCK_ACTORS.sage,
      paidAt: t - 5 * H,
      releasedAt: null,
      txHash: "QMQ3TzmlyMphiGklt4HLTGlCUyZNFGOZKX59nvGtdPM",
      paidByAgent: null,
    },
    {
      id: 5,
      payee: MOCK_ACTORS.nell,
      payer: MOCK_ACTORS.bram,
      amountUgnot: "1200000",
      memo: "Brewery restock — hops & yeast, paid by agent Pip",
      status: "Paid",
      createdAt: t - 30 * H,
      expiresAt: t + 18 * H,
      judge: MOCK_ACTORS.sage,
      paidAt: t - 9 * H,
      releasedAt: null,
      txHash: "QMQ8Kx2vR7pLq9sT4wYbN3mD6hF1jG5aC8eV0rUoP",
      paidByAgent: MOCK_ACTORS.pip,
    },
    {
      id: 4,
      payee: MOCK_ACTORS.mira,
      payer: MOCK_ACTORS.bram,
      amountUgnot: "4000000",
      memo: "Private room hire — bards' night, deposit",
      status: "Released",
      createdAt: t - 4 * 24 * H,
      expiresAt: t - 2 * 24 * H,
      judge: MOCK_ACTORS.sage,
      paidAt: t - 4 * 24 * H + 1800,
      releasedAt: t - 3 * 24 * H,
      txHash: "QMQ1Ab9cD3eF5gH7jK2lM4nP6qR8sT0uV2wX4yZ6",
      paidByAgent: null,
    },
    {
      id: 3,
      payee: MOCK_ACTORS.nell,
      payer: MOCK_ACTORS.bram,
      amountUgnot: "3000000",
      memo: "Cask delivery — disputed (one cask arrived cracked)",
      status: "Disputed",
      createdAt: t - 2 * 24 * H,
      expiresAt: t + 4 * H,
      judge: MOCK_ACTORS.sage,
      paidAt: t - 2 * 24 * H + 3600,
      releasedAt: null,
      txHash: "QMQ5Mn7oP9qR1sT3uV5wX7yZ9aB1cD3eF5gH7jK",
      paidByAgent: null,
    },
    {
      id: 2,
      payee: MOCK_ACTORS.mira,
      payer: MOCK_ACTORS.bram,
      amountUgnot: "1500000",
      memo: "Cider tasting flight — refunded, batch was off",
      status: "Refunded",
      createdAt: t - 6 * 24 * H,
      expiresAt: t - 5 * 24 * H,
      judge: MOCK_ACTORS.sage,
      paidAt: t - 6 * 24 * H + 900,
      releasedAt: null,
      txHash: "QMQ9Zx1cV3bN5mK7jH9fD1sA3qW5eR7tY9uI0oP",
      paidByAgent: null,
    },
    {
      id: 1,
      payee: MOCK_ACTORS.mira,
      payer: null,
      amountUgnot: "6000000",
      memo: "Firewood delivery — expired unpaid",
      status: "Expired",
      createdAt: t - 9 * 24 * H,
      expiresAt: t - 7 * 24 * H,
      judge: MOCK_ACTORS.sage,
      paidAt: null,
      releasedAt: null,
      txHash: null,
      paidByAgent: null,
    },
  ];
}

function seedAgents(): Agent[] {
  const t = now();
  return [
    {
      address: MOCK_ACTORS.pip,
      name: "Pip",
      owner: MOCK_ACTORS.bram,
      spendLimitUgnot: "20000000",
      spentUgnot: "1200000",
      expiresAt: t + 29 * 24 * H,
      revoked: false,
      registeredAt: t - 6 * 24 * H,
    },
    {
      address: "g1quillledger2f8tavernpay0000000000000000000",
      name: "Quill",
      owner: MOCK_ACTORS.mira,
      spendLimitUgnot: "50000000",
      spentUgnot: "47500000",
      expiresAt: t + 3 * 24 * H,
      revoked: false,
      registeredAt: t - 20 * 24 * H,
    },
    {
      address: "g1rustyoldbot7tavernpay000000000000000000000",
      name: "Rusty",
      owner: MOCK_ACTORS.bram,
      spendLimitUgnot: "10000000",
      spentUgnot: "10000000",
      expiresAt: t - 2 * 24 * H,
      revoked: true,
      registeredAt: t - 40 * 24 * H,
    },
  ];
}

function seedActivity(): ActivityEvent[] {
  const t = now();
  return [
    { id: 12, kind: "InvoiceCreated", invoiceId: 7, agentAddress: null, actor: MOCK_ACTORS.mira, amountUgnot: "8500000", at: t - 2 * H, txHash: null, detail: "Mira created invoice #7 — 8.5 GNOT, barrel of ember ale" },
    { id: 11, kind: "Paid", invoiceId: 6, agentAddress: null, actor: MOCK_ACTORS.bram, amountUgnot: "2500000", at: t - 5 * H, txHash: "QMQ3TzmlyMphiGklt4HLTGlCUyZNFGOZKX59nvGtdPM", detail: "Bram paid invoice #6 — 2.5 GNOT locked in escrow" },
    { id: 10, kind: "Disputed", invoiceId: 3, agentAddress: null, actor: MOCK_ACTORS.bram, amountUgnot: "3000000", at: t - 7 * H, txHash: "QMQ5Mn7oP9qR1sT3uV5wX7yZ9aB1cD3eF5gH7jK", detail: "Bram disputed invoice #3 — cask arrived cracked, judge Sage to rule" },
    { id: 9, kind: "AgentPaid", invoiceId: 5, agentAddress: MOCK_ACTORS.pip, actor: MOCK_ACTORS.pip, amountUgnot: "1200000", at: t - 9 * H, txHash: "QMQ8Kx2vR7pLq9sT4wYbN3mD6hF1jG5aC8eV0rUoP", detail: "Agent Pip paid invoice #5 autonomously — 1.2 GNOT, within its limit" },
    { id: 8, kind: "AgentRegistered", invoiceId: null, agentAddress: MOCK_ACTORS.pip, actor: MOCK_ACTORS.bram, amountUgnot: null, at: t - 6 * 24 * H, txHash: null, detail: "Bram registered agent Pip — 20 GNOT limit, 30 days" },
    { id: 7, kind: "Released", invoiceId: 4, agentAddress: null, actor: MOCK_ACTORS.mira, amountUgnot: "4000000", at: t - 3 * 24 * H, txHash: "QMQ1Ab9cD3eF5gH7jK2lM4nP6qR8sT0uV2wX4yZ6", detail: "Escrow released — Mira received 4 GNOT for invoice #4" },
    { id: 6, kind: "Refunded", invoiceId: 2, agentAddress: null, actor: MOCK_ACTORS.sage, amountUgnot: "1500000", at: t - 5 * 24 * H, txHash: "QMQ9Zx1cV3bN5mK7jH9fD1sA3qW5eR7tY9uI0oP", detail: "Judge Sage refunded invoice #2 — 1.5 GNOT back to Bram" },
    { id: 5, kind: "AgentRevoked", invoiceId: null, agentAddress: "g1rustyoldbot7tavernpay000000000000000000000", actor: MOCK_ACTORS.bram, amountUgnot: null, at: t - 2 * 24 * H, txHash: null, detail: "Bram revoked agent Rusty — limit exhausted, key retired" },
  ];
}

export function mockInvoices(): Invoice[] {
  return seedInvoices();
}

export function mockInvoice(id: number): Invoice | null {
  return seedInvoices().find((i) => i.id === id) ?? null;
}

export function mockAgents(): Agent[] {
  return seedAgents();
}

export function mockActivity(): ActivityEvent[] {
  return seedActivity();
}

export function mockEscrow(): EscrowSummary {
  const inv = seedInvoices();
  const paid = inv.filter((i) => i.status === "Paid" || i.status === "Disputed");
  const locked = paid.reduce((s, i) => s + BigInt(i.amountUgnot), 0n);
  const released = inv
    .filter((i) => i.status === "Released")
    .reduce((s, i) => s + BigInt(i.amountUgnot), 0n);
  const refunded = inv
    .filter((i) => i.status === "Refunded")
    .reduce((s, i) => s + BigInt(i.amountUgnot), 0n);
  return {
    lockedUgnot: locked.toString(),
    paidCount: paid.length,
    releasedTotalUgnot: released.toString(),
    refundedTotalUgnot: refunded.toString(),
  };
}
