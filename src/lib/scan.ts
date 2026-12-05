import fs from "node:fs/promises";
import path from "node:path";
import { PHOTOS_DIR } from "./config";
import { type Media, db, transaction, upsertMedia } from "./db";
import { typeOf } from "./kinds";
import { pairLive } from "./live";
import { quickHash, takenAt } from "./meta";
import { thumbnail } from "./thumbs";

export type ScanState = { running: boolean; indexed: number; error: string | null };

const g = globalThis as { __scan?: ScanState; __warming?: boolean };
const state: ScanState = (g.__scan ??= { running: false, indexed: 0, error: null });

export function scanState(): ScanState {
  return { ...state };
}

/** Indexes the library in the background. Does nothing if a scan is already running. */
export function startScan() {
  if (state.running) return;
  state.running = true;
  state.indexed = 0;
  state.error = null;
  scan()
    .catch((e) => {
      state.error = e instanceof Error ? e.message : String(e);
      console.error("Scan failed:", e);
    })
    .finally(() => {
      state.running = false;
      warmThumbnails();
    });
}

/**
 * The library is <year>/<month>/. Any other top folder (say, "Scans") becomes
 * a group in the filter; files in year folders belong to none ("").
 */
export function personOf(rel: string) {
  const parts = rel.split("/");
  return parts.length > 1 && !/^\d{4}$/.test(parts[0]) ? parts[0] : "";
}

/** Reads what the index needs about one file. `rel` uses forward slashes. */
export async function readEntry(rel: string, stat: { size: number; mtimeMs: number }) {
  const type = typeOf(rel);
  if (!type) throw new Error("Not a photo or video");
  const abs = path.join(/*turbopackIgnore: true*/ PHOTOS_DIR, rel);
  const mtime = Math.floor(stat.mtimeMs);
  const [taken, qhash] = await Promise.all([
    takenAt(abs, type.kind, mtime),
    quickHash(abs, stat.size),
  ]);
  return {
    path: rel,
    person: personOf(rel),
    kind: type.kind,
    taken_at: taken,
    size: stat.size,
    mtime,
    qhash,
  };
}

async function* walk(dir: string, rel = ""): AsyncGenerator<string> {
  let entries;
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const e of entries) {
    // Skip hidden and NAS system folders (.@__thumb, @eaDir, #recycle…).
    if (/^[.@#]/.test(e.name)) continue;
    const r = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) yield* walk(path.join(/*turbopackIgnore: true*/ dir, e.name), r);
    else if (e.isFile() && typeOf(e.name)) yield r;
  }
}

async function scan() {
  const d = db();
  const known = new Map<string, { size: number; mtime: number }>();
  for (const row of d.prepare("SELECT path, size, mtime FROM media").all() as Pick<
    Media,
    "path" | "size" | "mtime"
  >[]) {
    known.set(row.path, row);
  }

  const seen = new Set<string>();
  let batch: Promise<Awaited<ReturnType<typeof readEntry>> | null>[] = [];
  const flush = async () => {
    // Read metadata in parallel, then write the batch in one transaction.
    const entries = (await Promise.all(batch)).filter((e) => e !== null);
    batch = [];
    transaction(() => entries.forEach(upsertMedia));
    state.indexed += entries.length;
  };

  for await (const rel of walk(PHOTOS_DIR)) {
    seen.add(rel);
    let stat;
    try {
      stat = await fs.stat(path.join(/*turbopackIgnore: true*/ PHOTOS_DIR, rel));
    } catch {
      continue;
    }
    const old = known.get(rel);
    if (old && old.size === stat.size && old.mtime === Math.floor(stat.mtimeMs)) {
      state.indexed++;
      continue;
    }
    batch.push(
      readEntry(rel, stat).catch((e) => {
        console.warn(`Skipped ${rel}:`, e instanceof Error ? e.message : e);
        return null;
      }),
    );
    if (batch.length >= 8) await flush();
  }
  await flush();

  const gone = [...known.keys()].filter((p) => !seen.has(p));
  transaction(() => {
    const del = d.prepare("DELETE FROM media WHERE path = ?");
    for (const p of gone) del.run(p);
  });

  linkLivePhotos();
}

function linkLivePhotos() {
  const d = db();
  const items = d.prepare("SELECT id, path, kind FROM media").all() as Pick<
    Media,
    "id" | "path" | "kind"
  >[];
  const pairs = pairLive(items);
  transaction(() => {
    d.exec("UPDATE media SET live_id = NULL, hidden = 0");
    const hide = d.prepare("UPDATE media SET hidden = 1 WHERE id = ?");
    const link = d.prepare("UPDATE media SET live_id = ? WHERE id = ?");
    for (const [video, photo] of pairs) {
      hide.run(video);
      link.run(video, photo);
    }
  });
}

/** Makes grid thumbnails ahead of time, newest first, so scrolling is quick. */
async function warmThumbnails() {
  if (g.__warming) return;
  g.__warming = true;
  try {
    const rows = db()
      .prepare("SELECT * FROM media WHERE hidden = 0 ORDER BY taken_at DESC")
      .all() as Media[];
    for (const m of rows) {
      if (state.running) break; // A new scan will warm again when it ends.
      try {
        await thumbnail(m, "grid", true);
      } catch (e) {
        console.warn(`No thumbnail for ${m.path}:`, e instanceof Error ? e.message : e);
      }
    }
  } finally {
    g.__warming = false;
  }
}
