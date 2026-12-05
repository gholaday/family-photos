/**
 * Grid layout for the virtualized photo grid: the library as rows of month
 * headings and tiles, each with a known position, so only the rows on
 * screen need to exist in the page.
 */

export type Metrics = { cols: number; gap: number; pad: number; tile: number };

export type Row =
  | { kind: "month"; top: number; height: number; at: number }
  | { kind: "tiles"; top: number; height: number; start: number; end: number };

export const MONTH_HEIGHT = 45;
export const BOTTOM_PADDING = 24;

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
  // As many 120px-or-wider tiles as fit.
  const cols = Math.max(1, Math.floor((inner + gap) / (120 + gap)));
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
