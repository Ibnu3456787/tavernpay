import { NextResponse } from "next/server";
import { getAgents } from "@/lib/gno";

export async function GET() {
  return NextResponse.json(await getAgents());
}
