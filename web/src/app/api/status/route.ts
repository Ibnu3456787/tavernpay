import { NextResponse } from "next/server";
import { GNOWEB_URL, REALM_DEPLOYED, REALM_PATH } from "@/lib/config";
import { chainStatus } from "@/lib/gno";

export async function GET() {
  const chain = await chainStatus();
  return NextResponse.json({
    chainOk: chain.ok,
    network: chain.network,
    height: chain.height,
    realmDeployed: REALM_DEPLOYED,
    realmPath: REALM_PATH,
    gnowebUrl: GNOWEB_URL,
  });
}
