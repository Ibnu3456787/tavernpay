import { NextResponse } from "next/server";
import { getInvoices } from "@/lib/gno";

export async function GET() {
  return NextResponse.json(await getInvoices());
}
