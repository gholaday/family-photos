import { createHash } from "node:crypto";
import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import { promisify } from "node:util";
import exifr from "exifr";
import type { Kind } from "./kinds";

const run = promisify(execFile);
const CHUNK = 64 * 1024;

/**
 * A fast fingerprint for spotting the same file twice: size plus the first
 * and last 64 KB. Reading whole files would take hours on a NAS.
 */
export async function quickHash(file: string, size: number): Promise<string> {
  const fh = await fs.open(file, "r");
  try {
    const hash = createHash("sha1").update(String(size));
    const head = Buffer.alloc(Math.min(CHUNK, size));
    await fh.read(head, 0, head.length, 0);
    hash.update(head);
    if (size > CHUNK) {
      const tail = Buffer.alloc(Math.min(CHUNK, size - CHUNK));
      await fh.read(tail, 0, tail.length, size - tail.length);
      hash.update(tail);
    }
    return hash.digest("hex");
  } finally {
    await fh.close();
  }
}

/** When the photo or video was taken, or `fallback` when the file doesn't say. */
export async function takenAt(file: string, kind: Kind, fallback: number): Promise<number> {
  try {
    const t = kind === "photo" ? await photoDate(file) : await videoDate(file);
    if (t && Number.isFinite(t) && t > 0) return t;
  } catch {
    // Unreadable metadata: fall back to the file's date.
  }
  return fallback;
}

async function photoDate(file: string) {
  const tags = await exifr.parse(file, ["DateTimeOriginal", "CreateDate"]);
  const d = tags?.DateTimeOriginal ?? tags?.CreateDate;
  return d instanceof Date ? d.getTime() : null;
}

async function videoDate(file: string) {
  const { stdout } = await run(
    "ffprobe",
    ["-v", "quiet", "-print_format", "json", "-show_entries", "format_tags", file],
    { timeout: 30_000 },
  );
  const tags = JSON.parse(stdout)?.format?.tags ?? {};
  // iPhones store the local time with its offset; creation_time is UTC.
  const raw: string | undefined = tags["com.apple.quicktime.creationdate"] ?? tags.creation_time;
  if (!raw) return null;
  return Date.parse(raw.replace(/([+-]\d\d)(\d\d)$/, "$1:$2"));
}
