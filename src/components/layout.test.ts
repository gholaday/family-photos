import assert from "node:assert/strict";
import test from "node:test";
import { MONTH_HEIGHT, buildRows, gridMetrics, visibleRows } from "./layout.ts";

const day = 24 * 60 * 60 * 1000;
const june = new Date(2019, 5, 20).getTime();
const may = new Date(2019, 4, 20).getTime();

test("phones get 4 columns, tiny screens 3", () => {
  assert.equal(gridMetrics(390, true, false).cols, 4);
  assert.equal(gridMetrics(320, true, true).cols, 3);
});

test("desktop fits as many 120px tiles as it can", () => {
  const m = gridMetrics(1280, false, false);
  assert.equal(m.cols, 10);
  assert.ok(m.tile >= 120);
});

test("each month starts with a heading and fills rows of tiles", () => {
  const times = [june, june - day, june - 2 * day, june - 3 * day, june - 4 * day, may];
  const m = { cols: 4, gap: 2, pad: 0, tile: 100 };
  const { rows, height } = buildRows(times.length, (i) => times[i], m);
  assert.deepEqual(
    rows.map((r) => (r.kind === "month" ? "M" : `${r.start}-${r.end}`)),
    ["M", "0-4", "4-5", "M", "5-6"],
  );
  assert.equal(rows[1].top, MONTH_HEIGHT);
  assert.equal(rows[2].top, MONTH_HEIGHT + 102);
  assert.equal(height, rows[4].top + 102 + 24);
});

test("an empty library has no rows", () => {
  assert.deepEqual(buildRows(0, () => 0, gridMetrics(1000, false, false)), { rows: [], height: 0 });
  assert.deepEqual(visibleRows([], 0, 100), [0, -1]);
});

test("finds the rows on screen in a large library", () => {
  const n = 100_000;
  const m = { cols: 4, gap: 2, pad: 0, tile: 98 };
  const { rows } = buildRows(n, (i) => june - Math.floor(i / 50) * day, m);
  const [first, last] = visibleRows(rows, 500_000, 501_000);
  assert.ok(rows[first].top <= 500_000 && rows[first].top + rows[first].height > 500_000);
  assert.ok(rows[last].top < 501_000);
  assert.ok(last === rows.length - 1 || rows[last + 1].top >= 501_000);
  assert.ok(last - first < 20);
});
