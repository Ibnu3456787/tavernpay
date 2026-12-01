// TavernPay — shared config. Single source of truth for chain + realm.
// No secrets here: everything is a public testnet endpoint / path.

/** Onyx testnet (Gnome Tavern runs on Onyx; `latest` always points at it). */
export const RPC_URL = "https://rpc.onyx.testnets.gno.land:443";
export const CHAIN_ID = "onyx-1";

/** Deploy account (alice, throwaway dev key) + realm paths. */
export const DEPLOYER_ADDRESS =
  "g12anqc5cfe65ekt6mxne4fae27j6g9j89at7kzd";
export const REALM_PATH = `gno.land/r/${DEPLOYER_ADDRESS}/tavernpay`;
export const REALM_V2_PATH = `gno.land/r/${DEPLOYER_ADDRESS}/tavernpay2`;

/** Set to "1" once the realm is deployed on Onyx; API routes then read live. */
export const REALM_DEPLOYED = process.env.TAVERNPAY_REALM_DEPLOYED === "1";

/** gnoweb + explorer links for the realms (public, no login). */
export const GNOWEB_URL = `https://onyx.testnets.gno.land/r/${DEPLOYER_ADDRESS}/tavernpay`;
export const GNOWEB_V2_URL = `https://onyx.testnets.gno.land/r/${DEPLOYER_ADDRESS}/tavernpay2`;
export const EXPLORER_TX_URL = (hash: string) =>
  `https://gnoscan.com/tx/${encodeURIComponent(hash)}`;

/** Gas defaults for Adena MsgCall writes (ugnot).
 *  GAS_WANTED 10M: measured locally against gnodev, realm calls use
 *  4.3M–9.1M gas (PayAsAgent is the highest at 9.1M); 2M failed out-of-gas.
 *  The same 10M is used by gnokey calls (demo-cli.ts, demo script, deploy). */
export const GAS_FEE = 5000;
export const GAS_WANTED = 10_000_000;

/** 1 GNOT = 1_000_000 ugnot. */
export const UGNOT_PER_GNOT = 1_000_000;
