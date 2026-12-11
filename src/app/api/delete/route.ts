import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { RECYCLE_FOLDER, libraryPath } from "@/lib/config";
import { type Media, db, getMedia, transaction } from "@/lib/db";

/**
 * Deletes photos (with their Live Photo videos) by moving them into the
 * recycle folder under the same paths. Nothing is ever erased: to restore,
 * move a file back and refresh.
 */
export async function POST(req: Request) {
  const { ids } = (await req.json().catch(() => ({}))) as { ids?: unknown };
  if (!Array.isArray(ids)) return NextResponse.json({ error: "No ids" }, { status: 400 });

  const files: Media[] = [];
  for (const id of ids) {
    const m = Number.isInteger(id) ? getMedia(id as number) : undefined;
    if (!m) continue;
    files.push(m);
    const live = m.live_id ? getMedia(m.live_id) : undefined;
    if (live) files.push(live);
  }

  const moved: number[] = [];
  for (const m of files) {
    try {
      const from = libraryPath(m.path);
      const ext = path.extname(from);
      const base = libraryPath(`${RECYCLE_FOLDER}/${m.path.slice(0, m.path.length - ext.length)}`);
      await fs.mkdir(path.dirname(base), { recursive: true });
      // Never overwrite an earlier deleted file of the same name.
      let to = `${base}${ext}`;
      for (let n = 2; await exists(to); n++) to = `${base}-${n}${ext}`;
      await fs.rename(from, to);
      moved.push(m.id);
    } catch (e) {
      console.error(`Couldn't delete ${m.path}:`, e);
    }
  }

  transaction(() => {
    const del = db().prepare("DELETE FROM media WHERE id = ?");
    for (const id of moved) del.run(id);
  });
  return NextResponse.json({ deleted: moved.length, failed: files.length - moved.length });
}

async function exists(p: string) {
  return fs.access(p).then(
    () => true,
    () => false,
  );
}
