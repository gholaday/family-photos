import path from "node:path";
import { NextResponse } from "next/server";
import { getMedia } from "@/lib/db";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const m = getMedia(Number((await params).id));
  if (!m) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({
    name: path.posix.basename(m.path),
    folder: path.posix.dirname(m.path),
    person: m.person,
    takenAt: m.taken_at,
    size: m.size,
  });
}
