import { NextResponse } from "next/server";
import { getActivity } from "@/lib/gno";

export async function GET() {
  return NextResponse.json(await getActivity());
}
