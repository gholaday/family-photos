import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { type NextRequest, NextResponse } from "next/server";
import { COOKIE, isValidSession } from "@/lib/auth";
import { PHOTOS_DIR, UPLOAD_FOLDER } from "@/lib/config";
import { findByHash, upsertMedia } from "@/lib/db";
import { typeOf } from "@/lib/kinds";
import { quickHash, takenAt } from "@/lib/meta";
import { personOf } from "@/lib/scan";

/**
 * One file per request, streamed straight to disk: PUT /api/upload?name=IMG_1.HEIC&modified=<ms>.
 * Files go to <year>/<month>/ by the date they were taken, next to the iCloud imports.
 */
export async function PUT(req: NextRequest) {
  if (!isValidSession(req.cookies.get(COOKIE)?.value)) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }
  const url = new URL(req.url);
  const name = path.basename(url.searchParams.get("name") ?? "").replace(/[\\/:*?"<>|\x00-\x1f]/g, "_");
  const type = typeOf(name);
  if (!name || name.startsWith(".") || !type) {
    return NextResponse.json({ error: "Only photos and videos can be uploaded." }, { status: 415 });
  }
  if (!req.body) return NextResponse.json({ error: "Empty upload." }, { status: 400 });

  const uploads = path.join(/*turbopackIgnore: true*/ PHOTOS_DIR, UPLOAD_FOLDER);
  // Kept inside the library so the final move is a rename on the same disk.
  // A dot folder, so the scan skips half-written files.
  const incoming = path.join(/*turbopackIgnore: true*/ uploads, ".incoming");
  await fs.promises.mkdir(incoming, { recursive: true });
  const tmp = path.join(/*turbopackIgnore: true*/ incoming, `${randomUUID()}${path.extname(name)}`);

  try {
    await pipeline(Readable.fromWeb(req.body as never), fs.createWriteStream(tmp));
    const { size } = await fs.promises.stat(tmp);
    if (size === 0) throw new Error("Empty upload.");

    const qhash = await quickHash(tmp, size);
    if (findByHash(qhash)) {
      await fs.promises.rm(tmp, { force: true });
      return NextResponse.json({ status: "duplicate" });
    }

    const modified = Number(url.searchParams.get("modified")) || Date.now();
    const taken = await takenAt(tmp, type.kind, modified);
    const d = new Date(taken);
    const dir = path.join(/*turbopackIgnore: true*/ uploads, String(d.getFullYear()), String(d.getMonth() + 1).padStart(2, "0"));
    await fs.promises.mkdir(dir, { recursive: true });

    const ext = path.extname(name);
    const stem = path.basename(name, ext);
    let dest = path.join(/*turbopackIgnore: true*/ dir, name);
    for (let n = 2; fs.existsSync(dest); n++) dest = path.join(/*turbopackIgnore: true*/ dir, `${stem}-${n}${ext}`);
    await fs.promises.rename(tmp, dest);

    const stat = await fs.promises.stat(dest);
    const rel = path.relative(PHOTOS_DIR, dest).split(path.sep).join("/");
    upsertMedia({
      path: rel,
      person: personOf(rel),
      kind: type.kind,
      taken_at: taken,
      size,
      mtime: Math.floor(stat.mtimeMs),
      qhash,
    });
    return NextResponse.json({ status: "added" });
  } catch (e) {
    await fs.promises.rm(tmp, { force: true });
    console.error("Upload failed:", e);
    return NextResponse.json({ error: "Upload failed." }, { status: 500 });
  }
}
