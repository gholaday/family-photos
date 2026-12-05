import path from "node:path";

type Item = { id: number; path: string; kind: "photo" | "video" };

function key(p: string, isVideo: boolean) {
  const dir = path.posix.dirname(p);
  let stem = path.posix.basename(p, path.posix.extname(p)).toLowerCase();
  // icloudpd names the motion part IMG_1234_HEVC.MOV; Photos exports use IMG_1234.MOV.
  if (isVideo) stem = stem.replace(/_hevc$/, "");
  return `${dir}/${stem}`;
}

/**
 * Finds Live Photos: a video next to a photo with the same name.
 * Returns video id → photo id.
 */
export function pairLive(items: Item[]): Map<number, number> {
  const photos = new Map<string, number>();
  for (const it of items) if (it.kind === "photo") photos.set(key(it.path, false), it.id);
  const pairs = new Map<number, number>();
  for (const it of items) {
    if (it.kind !== "video") continue;
    const photo = photos.get(key(it.path, true));
    if (photo !== undefined) pairs.set(it.id, photo);
  }
  return pairs;
}
