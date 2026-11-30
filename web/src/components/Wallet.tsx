// Adena wallet connection — shared context so every page sees the same
// wallet state. Connect is optional: reads work with no wallet at all.

"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { ReactNode } from "react";
import {
  adenaInstalled,
  connectAdena,
  refreshAdenaState,
  switchToOnyx,
  type AdenaState,
} from "@/lib/adena";
import { shortAddr } from "@/lib/format";
import { useToast } from "./Toast";

interface WalletCtxValue {
  state: AdenaState;
  connect: () => Promise<void>;
  switchNetwork: () => Promise<void>;
  busy: boolean;
}

const WalletCtx = createContext<WalletCtxValue>({
  state: { status: "disconnected" },
  connect: async () => {},
  switchNetwork: async () => {},
  busy: false,
});

export function WalletProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AdenaState>({ status: "disconnected" });
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  useEffect(() => {
    if (!adenaInstalled()) {
      setState({ status: "absent" });
      return;
    }
    refreshAdenaState().then(setState).catch(() => undefined);
  }, []);

  const connect = useCallback(async () => {
    setBusy(true);
    try {
      const next = await connectAdena();
      setState(next);
      if (next.status === "connected") {
        toast(`Adena connected — ${shortAddr(next.address)}`, "good");
      } else if (next.status === "absent") {
        toast("Adena is not installed in this browser.", "bad");
      } else if (next.status === "wrong-network") {
        toast(`Adena is on ${next.chainId} — switch to Onyx testnet to transact.`, "bad");
      }
    } catch {
      toast("Adena connection failed — is the extension unlocked?", "bad");
    } finally {
      setBusy(false);
    }
  }, [toast]);

  const switchNetwork = useCallback(async () => {
    setBusy(true);
    try {
      const ok = await switchToOnyx();
      if (ok) {
        setState(await refreshAdenaState());
        toast("Switched to Onyx testnet.", "good");
      } else {
        toast("Could not switch networks in Adena — switch manually to Onyx.", "bad");
      }
    } finally {
      setBusy(false);
    }
  }, [toast]);

  return (
    <WalletCtx.Provider value={{ state, connect, switchNetwork, busy }}>
      {children}
    </WalletCtx.Provider>
  );
}

export function useWallet() {
  return useContext(WalletCtx);
}

/** Header wallet button: connect / address / wrong-network states. */
export function WalletButton() {
  const { state, connect, switchNetwork, busy } = useWallet();
  if (state.status === "absent") {
    return (
      <a
        className="btn small secondary"
        href="https://chromewebstore.google.com/detail/adena/oefglhbffgfkcpboeackfgdagmlnihnh"
        target="_blank"
        rel="noreferrer"
      >
        Install Adena
      </a>
    );
  }
  if (state.status === "connected") {
    return (
      <span className="chain-dot" title={state.address}>
        <span className="dot" /> {shortAddr(state.address)}
      </span>
    );
  }
  if (state.status === "wrong-network") {
    return (
      <button type="button" className="btn small" onClick={switchNetwork} disabled={busy}>
        {busy ? "Switching…" : `Switch to Onyx (${state.chainId})`}
      </button>
    );
  }
  return (
    <button type="button" className="btn small" onClick={connect} disabled={busy}>
      {busy ? "Connecting…" : "Connect Adena"}
    </button>
  );
}
