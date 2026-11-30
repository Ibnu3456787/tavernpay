import { NextResponse } from "next/server";
import { getEscrow } from "@/lib/gno";

export async function GET() {
  return NextResponse.json(await getEscrow());
}
