import path from "node:path";
import { PassThrough, Readable } from "node:stream";
import { ZipArchive } from "archiver";
import { libraryPath } from "@/lib/config";
import { type Media, getMedia } from "@/lib/db";

/** Selected originals (with their Live Photo videos) as one zip. Sent from a form post. */
export async function POST(req: Request) {
  const form = await req.formData();
  const ids = String(form.get("ids") ?? "")
    .split(",")
    .map(Number)
    .filter((n) => Number.isInteger(n) && n > 0);

  const files: Media[] = [];
  for (const id of ids) {
    const m = getMedia(id);
    if (!m) continue;
    files.push(m);
    const live = m.live_id ? getMedia(m.live_id) : undefined;
    if (live) files.push(live);
  }
  if (!files.length) return new Response("Nothing to download", { status: 400 });

  // Photos are already compressed: store them as they are, which is much faster.
  const zip = new ZipArchive({ store: true });
  const out = new PassThrough();
  zip.on("warning", (e: Error) => console.warn("Zip:", e.message));
  zip.on("error", (e: Error) => out.destroy(e));
  zip.pipe(out);

  const used = new Set<string>();
  for (const m of files) {
    const ext = path.posix.extname(m.path);
    const base = `${m.person ? `${m.person}/` : ""}${path.posix.basename(m.path, ext)}`;
    let name = `${base}${ext}`;
    for (let n = 2; used.has(name.toLowerCase()); n++) name = `${base} (${n})${ext}`;
    used.add(name.toLowerCase());
    zip.file(libraryPath(m.path), { name, date: new Date(m.taken_at) });
  }
  zip.finalize();

  const stamp = new Date().toISOString().slice(0, 10);
  return new Response(Readable.toWeb(out) as ReadableStream, {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="photo-vault-${stamp}.zip"`,
    },
  });
}
