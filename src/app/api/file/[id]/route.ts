import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { libraryPath } from "@/lib/config";
import { getMedia } from "@/lib/db";
import { typeOf } from "@/lib/kinds";

/** The original file, unchanged. Supports ranges so videos can seek. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const m = getMedia(Number((await params).id));
  if (!m) return new Response("Not found", { status: 404 });
  const abs = libraryPath(m.path);
  let size: number;
  try {
    size = (await fs.promises.stat(abs)).size;
  } catch {
    return new Response("File is missing from the library", { status: 404 });
  }

  const headers = new Headers({
    "Content-Type": typeOf(abs)?.mime ?? "application/octet-stream",
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, max-age=3600",
  });
  if (new URL(req.url).searchParams.has("download")) {
    const name = path.basename(abs);
    headers.set(
      "Content-Disposition",
      `attachment; filename="${name.replace(/[^\x20-\x7e]|"/g, "_")}"; filename*=UTF-8''${encodeURIComponent(name)}`,
    );
  }

  let start = 0;
  let end = size - 1;
  let status = 200;
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") ?? "");
  if (range && (range[1] || range[2])) {
    if (range[1]) {
      start = Number(range[1]);
      if (range[2]) end = Math.min(Number(range[2]), size - 1);
    } else {
      start = Math.max(0, size - Number(range[2]));
    }
    if (start > end || start >= size) {
      return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
    }
    status = 206;
    headers.set("Content-Range", `bytes ${start}-${end}/${size}`);
  }
  headers.set("Content-Length", String(end - start + 1));
  if (req.method === "HEAD") return new Response(null, { status, headers });
  const stream = fs.createReadStream(abs, { start, end });
  return new Response(Readable.toWeb(stream) as ReadableStream, { status, headers });
}

export const HEAD = GET;
