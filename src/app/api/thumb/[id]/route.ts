import fs from "node:fs/promises";
import { getMedia } from "@/lib/db";
import { SIZES, type Size, thumbnail } from "@/lib/thumbs";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const m = getMedia(Number((await params).id));
  if (!m) return new Response("Not found", { status: 404 });
  const s = new URL(req.url).searchParams.get("s");
  const size: Size = s && s in SIZES ? (s as Size) : "grid";
  try {
    const file = await thumbnail(m, size);
    return new Response(new Uint8Array(await fs.readFile(file)), {
      headers: {
        "Content-Type": "image/webp",
        // The URL carries the file's fingerprint, so it can be cached for good.
        "Cache-Control": "private, max-age=31536000, immutable",
      },
    });
  } catch (e) {
    console.warn(`No thumbnail for ${m.path}:`, e instanceof Error ? e.message : e);
    return new Response("Can't preview this file", { status: 500 });
  }
}
