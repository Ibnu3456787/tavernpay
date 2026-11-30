import { NextResponse } from "next/server";
import { getInvoice } from "@/lib/gno";

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  const num = Number(id);
  if (!Number.isInteger(num) || num <= 0) {
    return NextResponse.json({ error: "Invalid invoice id" }, { status: 400 });
  }
  return NextResponse.json(await getInvoice(num));
}
