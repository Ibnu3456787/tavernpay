import { NextResponse } from "next/server";
import { getV2Showcase } from "@/lib/gno";

export async function GET() {
  return NextResponse.json(await getV2Showcase());
}
