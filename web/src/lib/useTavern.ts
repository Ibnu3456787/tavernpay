// Client-side data access: every page reads through the Next.js API routes
// (server-side RPC), never the chain RPC directly.

"use client";

import { useCallback, useEffect, useState } from "react";
import type {
  ActivityEvent,
  Agent,
  ApiEnvelope,
  EscrowSummary,
  Invoice,
  V2Showcase,
} from "./types";

async function getJson<T>(path: string): Promise<ApiEnvelope<T>> {
  const res = await fetch(path, { cache: "no-store" });
  if (!res.ok) throw new Error(`Request failed (${res.status})`);
  return (await res.json()) as ApiEnvelope<T>;
}

export interface TavernData<T> {
  data: T | null;
  source: "live" | "mock" | null;
  notice: string | null;
  loading: boolean;
  error: string | null;
  refresh: () => void;
}

function useEnvelope<T>(path: string): TavernData<T> {
  const [data, setData] = useState<T | null>(null);
  const [source, setSource] = useState<"live" | "mock" | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    getJson<T>(path)
      .then((env) => {
        if (!alive) return;
        setData(env.data);
        setSource(env.source);
        setNotice(env.notice ?? null);
        setError(null);
      })
      .catch(() => {
        if (!alive) return;
        setError("Could not load TavernPay data — check your connection and retry.");
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [path, tick]);

  const refresh = useCallback(() => setTick((t) => t + 1), []);
  return { data, source, notice, loading, error, refresh };
}

export const useInvoices = () => useEnvelope<Invoice[]>("/api/invoices");
export const useInvoice = (id: number) =>
  useEnvelope<Invoice | null>(`/api/invoices/${id}`);
export const useAgents = () => useEnvelope<Agent[]>("/api/agents");
export const useActivity = () => useEnvelope<ActivityEvent[]>("/api/activity");
export const useEscrow = () => useEnvelope<EscrowSummary>("/api/escrow");
export const useV2Showcase = () =>
  useEnvelope<V2Showcase | null>("/api/v2");

export interface ChainStatus {
  chainOk: boolean;
  network?: string;
  height?: string;
  realmDeployed: boolean;
  realmPath: string;
  gnowebUrl: string;
}

export function useChainStatus() {
  const [status, setStatus] = useState<ChainStatus | null>(null);
  useEffect(() => {
    let alive = true;
    fetch("/api/status", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => {
        if (alive) setStatus(j as ChainStatus);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  return status;
}

/** Live clock (1s) for countdowns. Returns unix seconds. */
export function useNow(intervalMs = 1000): number {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  useEffect(() => {
    const t = setInterval(() => setNow(Math.floor(Date.now() / 1000)), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}
