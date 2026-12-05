/** [id, takenAt, personIndex, isVideo, liveId, version] — see /api/media. */
export type Item = [number, number, number, 0 | 1, number, string];

export const thumbUrl = (it: Item, size: "grid" | "large") =>
  `/api/thumb/${it[0]}?s=${size}&v=${it[5]}`;
