import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Header } from "@/components/Header";
import { ToastProvider } from "@/components/Toast";
import { WalletProvider } from "@/components/Wallet";
import { GNOWEB_URL } from "@/lib/config";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "TavernPay — Get paid in GNOT", template: "%s · TavernPay" },
  description:
    "Humans send invoices, AI agents pay them autonomously. Escrow on Gno.land holds the GNOT until delivery — or refunds on dispute. Gnome Tavern Hackathon, Onyx testnet.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <ToastProvider>
          <WalletProvider>
            <Header />
            {children}
            <footer className="footer">
              <div className="shell">
                <p>
                  TavernPay — Gnome Tavern Hackathon entry by ModtDoctor Team · Gno.land Onyx
                  testnet · realm{" "}
                  <a href={GNOWEB_URL} target="_blank" rel="noreferrer" className="mono">
                    gno.land/r/…/tavernpay
                  </a>{" "}
                  · Testnet only — no real value. Read the realm on{" "}
                  <a href={GNOWEB_URL} target="_blank" rel="noreferrer">
                    gnoweb
                  </a>
                  .
                </p>
              </div>
            </footer>
          </WalletProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
