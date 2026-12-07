"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useChainStatus } from "@/lib/useTavern";
import { WalletButton } from "./Wallet";

const NAV = [
  { href: "/invoices", label: "Invoices" },
  { href: "/agents", label: "Agents" },
  { href: "/activity", label: "Activity" },
  { href: "/v2", label: "V2 rulings" },
  { href: "/mcp", label: "MCP server" },
];

export function Header() {
  const pathname = usePathname();
  const status = useChainStatus();
  return (
    <header className="topbar">
      <div className="shell">
        <Link href="/" className="brand" aria-label="TavernPay home">
          <span className="brand-mark" aria-hidden="true">🍺</span>
          <span>
            <span className="brand-name">
              Tavern<em>Pay</em>
            </span>
            <br />
            <span className="brand-tag">Gno.land · Onyx testnet</span>
          </span>
        </Link>
        <nav className="nav" aria-label="Main">
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={pathname === item.href || pathname.startsWith(`${item.href}/`) ? "page" : undefined}
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <div className="topbar-end">
          <span className="chain-dot" title={status?.height ? `Onyx block ${status.height}` : "Onyx testnet"}>
            <span className={`dot${status && !status.chainOk ? " off" : ""}`} />
            {status?.chainOk ? `Onyx · #${status.height}` : "Onyx"}
          </span>
          <WalletButton />
        </div>
      </div>
    </header>
  );
}
