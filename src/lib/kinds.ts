import path from "node:path";

export type Kind = "photo" | "video";

const TYPES: Record<string, { kind: Kind; mime: string }> = {
  ".jpg": { kind: "photo", mime: "image/jpeg" },
  ".jpeg": { kind: "photo", mime: "image/jpeg" },
  ".png": { kind: "photo", mime: "image/png" },
  ".gif": { kind: "photo", mime: "image/gif" },
  ".webp": { kind: "photo", mime: "image/webp" },
  ".heic": { kind: "photo", mime: "image/heic" },
  ".heif": { kind: "photo", mime: "image/heif" },
  ".mov": { kind: "video", mime: "video/quicktime" },
  ".mp4": { kind: "video", mime: "video/mp4" },
  ".m4v": { kind: "video", mime: "video/mp4" },
};

export function typeOf(file: string) {
  return TYPES[path.extname(file).toLowerCase()] ?? null;
}

export function isHeif(file: string) {
  const ext = path.extname(file).toLowerCase();
  return ext === ".heic" || ext === ".heif";
}
