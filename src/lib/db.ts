import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { DATA_DIR } from "./config";
import type { Kind } from "./kinds";

export type Media = {
  id: number;
  path: string;
  person: string;
  kind: Kind;
  taken_at: number;
  size: number;
  mtime: number;
  qhash: string;
  /** For a Live Photo: the id of its motion video. */
  live_id: number | null;
  /** 1 for the motion half of a Live Photo, which shows with its photo. */
  hidden: number;
};

const g = globalThis as { __photosDb?: DatabaseSync };

export function db(): DatabaseSync {
  if (g.__photosDb) return g.__photosDb;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const d = new DatabaseSync(path.join(/*turbopackIgnore: true*/ DATA_DIR, "index.db"));
  d.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = NORMAL;
    CREATE TABLE IF NOT EXISTS media (
      id INTEGER PRIMARY KEY,
      path TEXT NOT NULL UNIQUE,
      person TEXT NOT NULL,
      kind TEXT NOT NULL,
      taken_at INTEGER NOT NULL,
      size INTEGER NOT NULL,
      mtime INTEGER NOT NULL,
      qhash TEXT NOT NULL,
      live_id INTEGER,
      hidden INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS media_taken ON media (taken_at);
    CREATE INDEX IF NOT EXISTS media_qhash ON media (qhash);
  `);
  g.__photosDb = d;
  return d;
}

export function getMedia(id: number): Media | undefined {
  return db().prepare("SELECT * FROM media WHERE id = ?").get(id) as Media | undefined;
}

export function findByHash(qhash: string): Media | undefined {
  return db().prepare("SELECT * FROM media WHERE qhash = ? LIMIT 1").get(qhash) as Media | undefined;
}

export function upsertMedia(m: Omit<Media, "id" | "live_id" | "hidden">): number {
  const row = db()
    .prepare(
      `INSERT INTO media (path, person, kind, taken_at, size, mtime, qhash)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (path) DO UPDATE SET
         person = excluded.person, kind = excluded.kind, taken_at = excluded.taken_at,
         size = excluded.size, mtime = excluded.mtime, qhash = excluded.qhash
       RETURNING id`,
    )
    .get(m.path, m.person, m.kind, m.taken_at, m.size, m.mtime, m.qhash) as { id: number };
  return row.id;
}

export function transaction(fn: () => void) {
  const d = db();
  d.exec("BEGIN");
  try {
    fn();
    d.exec("COMMIT");
  } catch (e) {
    d.exec("ROLLBACK");
    throw e;
  }
}
