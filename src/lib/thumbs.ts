import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import sharp from "sharp";
import { DATA_DIR, THUMB_CONCURRENCY, libraryPath } from "./config";
import type { Media } from "./db";
import { isHeif } from "./kinds";

const run = promisify(execFile);

export const SIZES = { grid: 360, large: 2048 } as const;
export type Size = keyof typeof SIZES;

type Job = () => Promise<void>;
type Queue = { active: number; high: Job[]; low: Job[]; inFlight: Map<string, Promise<string>> };
const g = globalThis as { __thumbQueue?: Queue };
const queue: Queue = (g.__thumbQueue ??= { active: 0, high: [], low: [], inFlight: new Map() });

function pump() {
  while (queue.active < THUMB_CONCURRENCY) {
    const job = queue.high.shift() ?? queue.low.shift();
    if (!job) return;
    queue.active++;
    job().finally(() => {
      queue.active--;
      pump();
    });
  }
}

function thumbFile(m: Media, size: Size) {
  return path.join(/*turbopackIgnore: true*/ DATA_DIR, "thumbs", m.qhash.slice(0, 2), `${m.qhash}-${size}.webp`);
}

/**
 * Path of a WebP preview, made on first use. Someone looking at the page
 * goes ahead of background warming (`low`).
 */
export async function thumbnail(m: Media, size: Size, low = false): Promise<string> {
  const out = thumbFile(m, size);
  try {
    await fs.access(out);
    return out;
  } catch {}
  const existing = queue.inFlight.get(out);
  if (existing) return existing;
  const p = new Promise<string>((resolve, reject) => {
    (low ? queue.low : queue.high).push(() =>
      render(m, size, out).then(() => resolve(out), reject),
    );
    pump();
  }).finally(() => queue.inFlight.delete(out));
  queue.inFlight.set(out, p);
  return p;
}

async function render(m: Media, size: Size, out: string) {
  const src = libraryPath(m.path);
  // The tools can write extra files (depth maps, numbered images), so each job gets its own folder.
  const tmpDir = path.join(os.tmpdir(), `photos-${randomUUID()}`);
  try {
    let input = src;
    if (m.kind === "video") {
      await fs.mkdir(tmpDir);
      input = path.join(tmpDir, "frame.jpg");
      await run("ffmpeg", ["-v", "error", "-i", src, "-frames:v", "1", "-y", input], { timeout: 60_000 });
    } else if (isHeif(src)) {
      await fs.mkdir(tmpDir);
      input = await heifToJpeg(src, tmpDir);
    }
    const px = SIZES[size];
    await fs.mkdir(path.dirname(out), { recursive: true });
    const part = `${out}.${process.pid}.part`;
    await sharp(input, { failOn: "none" })
      .rotate()
      .resize(px, px, { fit: size === "grid" ? "cover" : "inside", withoutEnlargement: true })
      .webp({ quality: size === "grid" ? 70 : 82 })
      .toFile(part);
    await fs.rename(part, out);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
}

/** Decodes iPhone HEIC with libheif. Newer versions call the tool heif-dec. */
async function heifToJpeg(src: string, dir: string): Promise<string> {
  const out = path.join(dir, "image.jpg");
  try {
    await run("heif-dec", ["-q", "90", src, out], { timeout: 60_000 });
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
    await run("heif-convert", ["-q", "90", src, out], { timeout: 60_000 });
  }
  // A file with several images comes out as image-1.jpg, image-2.jpg…
  const files = (await fs.readdir(dir)).filter((f) => /^image(-1)?\.jpg$/.test(f)).sort();
  if (!files.length) throw new Error("HEIC decode produced no image");
  return path.join(dir, files[0]);
}
