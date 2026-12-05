import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { scanState } from "@/lib/scan";

export const dynamic = "force-dynamic";

/**
 * Everything the grid needs, kept compact for libraries of tens of
 * thousands: each item is [id, takenAt, personIndex, isVideo, liveId, version].
 */
export async function GET() {
  const rows = db()
    .prepare(
      `SELECT id, taken_at, person, kind, live_id, qhash FROM media
       WHERE hidden = 0 ORDER BY taken_at DESC, id DESC`,
    )
    .all() as {
    id: number;
    taken_at: number;
    person: string;
    kind: string;
    live_id: number | null;
    qhash: string;
  }[];
  const people: string[] = [];
  const index = new Map<string, number>();
  const items = rows.map((r) => {
    let p = index.get(r.person);
    if (p === undefined) {
      p = people.push(r.person) - 1;
      index.set(r.person, p);
    }
    return [r.id, r.taken_at, p, r.kind === "video" ? 1 : 0, r.live_id ?? 0, r.qhash.slice(0, 8)];
  });
  return NextResponse.json({ people, items, scan: scanState() });
}
