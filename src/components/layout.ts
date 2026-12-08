/**
 * Grid layout for the virtualized photo grid: the library as rows of month
 * headings and tiles, each with a known position, so only the rows on
 * screen need to exist in the page.
 */

export type Metrics = { cols: number; gap: number; pad: number; tile: number };

export type Row =
  | { kind: "month"; top: number; height: number; at: number }
  | { kind: "tiles"; top: number; height: number; start: number; end: number };

export const MONTH_HEIGHT = 56;
export const BOTTOM_PADDING = 24;
/** Smallest desktop tile. Bigger tiles mean fewer photos to fetch per screen. */
export const MIN_TILE = 180;

/** Columns and tile size. Phones (≤600px wide) get 4 columns, tiny screens 3. */
export function gridMetrics(width: number, phone: boolean, tiny: boolean): Metrics {
  if (tiny || phone) {
    const cols = tiny ? 3 : 4;
    const gap = 2;
    return { cols, gap, pad: 0, tile: (width - (cols - 1) * gap) / cols };
  }
  const gap = 3;
  const pad = 3;
  const inner = width - 2 * pad;
  // As many tiles of at least MIN_TILE as fit.
  const cols = Math.max(1, Math.floor((inner + gap) / (MIN_TILE + gap)));
  return { cols, gap, pad, tile: (inner - (cols - 1) * gap) / cols };
}

const monthOf = (t: number) => {
  const d = new Date(t);
  return d.getFullYear() * 12 + d.getMonth();
};

/** Rows for items sorted newest first (`takenAt` gives each one's time). */
export function buildRows(
  count: number,
  takenAt: (i: number) => number,
  m: Metrics,
): { rows: Row[]; height: number } {
  const rows: Row[] = [];
  const rowHeight = m.tile + m.gap;
  let top = 0;
  let i = 0;
  while (i < count) {
    const month = monthOf(takenAt(i));
    rows.push({ kind: "month", top, height: MONTH_HEIGHT, at: takenAt(i) });
    top += MONTH_HEIGHT;
    let end = i;
    while (end < count && monthOf(takenAt(end)) === month) end++;
    for (let s = i; s < end; s += m.cols) {
      rows.push({ kind: "tiles", top, height: rowHeight, start: s, end: Math.min(s + m.cols, end) });
      top += rowHeight;
    }
    i = end;
  }
  return { rows, height: rows.length ? top + BOTTOM_PADDING : 0 };
}

/** Indexes [first, last] of the rows overlapping `from`–`to` (pixels from the grid's top). */
export function visibleRows(rows: Row[], from: number, to: number): [number, number] {
  if (!rows.length) return [0, -1];
  // First row whose bottom is below `from`.
  let lo = 0;
  let hi = rows.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (rows[mid].top + rows[mid].height <= from) lo = mid + 1;
    else hi = mid;
  }
  let last = lo;
  while (last + 1 < rows.length && rows[last + 1].top < to) last++;
  return [lo, last];
}

/** Where each year begins in the grid (rows newest first): the top of its first month heading. */
export function yearMarks(rows: Row[]): { year: number; top: number }[] {
  const marks: { year: number; top: number }[] = [];
  for (const r of rows) {
    if (r.kind !== "month") continue;
    const year = new Date(r.at).getFullYear();
    if (marks.at(-1)?.year !== year) marks.push({ year, top: r.top });
  }
  return marks;
}

/** The month at `at` pixels down the grid: the heading at or above it (its time and top). */
export function monthAt(rows: Row[], at: number): { at: number; top: number } | null {
  if (!rows.length) return null;
  // Last row starting at or above `at`.
  let lo = 0;
  let hi = rows.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (rows[mid].top <= at) lo = mid;
    else hi = mid - 1;
  }
  for (let r = lo; r >= 0; r--) {
    const row = rows[r];
    if (row.kind === "month") return { at: row.at, top: row.top };
  }
  return null;
}
