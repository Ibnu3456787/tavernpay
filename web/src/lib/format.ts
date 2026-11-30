// Formatting helpers: GNOT amounts, countdowns, addresses, dates.

import { UGNOT_PER_GNOT } from "./config";

/** "2500000" ugnot -> "2.5 GNOT". Trims trailing zeros, max 6 decimals. */
export function formatGnot(ugnot: string | number): string {
  const n = typeof ugnot === "string" ? BigInt(ugnot) : BigInt(ugnot);
  const whole = n / BigInt(UGNOT_PER_GNOT);
  const frac = n % BigInt(UGNOT_PER_GNOT);
  if (frac === 0n) return `${whole} GNOT`;
  const fracStr = frac.toString().padStart(6, "0").replace(/0+$/, "");
  return `${whole}.${fracStr} GNOT`;
}

/** GNOT decimal string ("2.5") -> ugnot string ("2500000"). Returns null if invalid. */
export function parseGnotToUgnot(input: string): string | null {
  const m = input.trim().match(/^(\d+)(?:\.(\d{1,6}))?$/);
  if (!m) return null;
  const frac = (m[2] ?? "").padEnd(6, "0");
  return (BigInt(m[1]) * BigInt(UGNOT_PER_GNOT) + BigInt(frac)).toString();
}

/** "g12anqc5…89at7kzd" style short address. */
export function shortAddr(addr: string, head = 6, tail = 4): string {
  if (addr.length <= head + tail + 3) return addr;
  return `${addr.slice(0, head)}…${addr.slice(-tail)}`;
}

export function formatDateTime(unixSec: number): string {
  return new Date(unixSec * 1000).toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Human countdown to a unix timestamp: "2d 4h left" / "expired 3h ago". */
export function countdownLabel(expiresAt: number, nowSec: number): {
  label: string;
  urgent: boolean;
  expired: boolean;
} {
  const diff = expiresAt - nowSec;
  if (expiresAt === 0) return { label: "No expiry", urgent: false, expired: false };
  if (diff <= 0)
    return { label: `Expired ${agoLabel(-diff)} ago`, urgent: true, expired: true };
  const d = Math.floor(diff / 86400);
  const h = Math.floor((diff % 86400) / 3600);
  const m = Math.floor((diff % 3600) / 60);
  const parts = d > 0 ? [`${d}d`, `${h}h`] : h > 0 ? [`${h}h`, `${m}m`] : [`${m}m`];
  return {
    label: `${parts.join(" ")} left`,
    urgent: diff < 3600,
    expired: false,
  };
}

function agoLabel(sec: number): string {
  const d = Math.floor(sec / 86400);
  if (d > 0) return `${d}d`;
  const h = Math.floor(sec / 3600);
  if (h > 0) return `${h}h`;
  const m = Math.floor(sec / 60);
  if (m > 0) return `${m}m`;
  return `${sec}s`;
}

/** "3h ago" style relative time. */
export function timeAgo(unixSec: number, nowSec: number): string {
  const diff = nowSec - unixSec;
  if (diff < 60) return "just now";
  return `${agoLabel(diff)} ago`;
}
