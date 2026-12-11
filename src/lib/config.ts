import path from "node:path";

/** The photo library: <year>/<month>/ folders. */
export const PHOTOS_DIR = path.resolve(/*turbopackIgnore: true*/ process.env.PHOTOS_DIR ?? "library");

/** The index database and thumbnail cache. Safe to delete: it is rebuilt. */
export const DATA_DIR = path.resolve(/*turbopackIgnore: true*/ process.env.DATA_DIR ?? "data");

/** Folder inside the library that web uploads go into; by default the year folders themselves. */
export const UPLOAD_FOLDER = process.env.UPLOAD_FOLDER ?? "";

/** Thumbnails made at once. Two suits a four-core NAS. */
export const THUMB_CONCURRENCY = Number(process.env.THUMB_CONCURRENCY ?? 2);

/** Absolute path of a library-relative path, refusing anything outside the library. */
export function libraryPath(rel: string): string {
  const abs = path.resolve(/*turbopackIgnore: true*/ PHOTOS_DIR, rel);
  if (abs !== PHOTOS_DIR && !abs.startsWith(PHOTOS_DIR + path.sep)) {
    throw new Error("Path outside the library");
  }
  return abs;
}

/**
 * Folder inside the library that deleted files are moved to, under their old
 * paths, so they can be put back. A dot folder, so the scan skips it.
 */
export const RECYCLE_FOLDER = process.env.RECYCLE_FOLDER ?? ".recycle";
