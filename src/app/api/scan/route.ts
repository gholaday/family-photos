import { NextResponse } from "next/server";
import { scanState, startScan } from "@/lib/scan";

export async function POST() {
  startScan();
  return NextResponse.json(scanState());
}
