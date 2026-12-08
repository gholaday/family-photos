import assert from "node:assert/strict";
import test from "node:test";
import { MIN_TILE, MONTH_HEIGHT, buildRows, gridMetrics, monthAt, visibleRows, yearMarks } from "./layout.ts";

const day = 24 * 60 * 60 * 1000;
const june = new Date(2019, 5, 20).getTime();
const may = new Date(2019, 4, 20).getTime();

test("phones get 4 columns, tiny screens 3", () => {
  assert.equal(gridMetrics(390, true, false).cols, 4);
  assert.equal(gridMetrics(320, true, true).cols, 3);
});

test("desktop fits as many minimum-size tiles as it can", () => {
  const m = gridMetrics(1280, false, false);
  assert.equal(m.cols, 6);
  assert.ok(m.tile >= MIN_TILE);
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

test("years start at their first month heading", () => {
  const times = [june, may, new Date(2018, 11, 5).getTime(), new Date(2018, 2, 5).getTime(), new Date(2016, 0, 1).getTime()];
  const m = { cols: 4, gap: 2, pad: 0, tile: 100 };
  const { rows } = buildRows(times.length, (i) => times[i], m);
  const months = rows.filter((r) => r.kind === "month");
  assert.deepEqual(yearMarks(rows), [
    { year: 2019, top: months[0].top },
    { year: 2018, top: months[2].top },
    { year: 2016, top: months[4].top },
  ]);
});

test("finds the month at a point in the grid", () => {
  const times = [june, june - day, may];
  const m = { cols: 1, gap: 0, pad: 0, tile: 100 };
  const { rows } = buildRows(times.length, (i) => times[i], m);
  assert.deepEqual(monthAt(rows, 0), { at: june, top: 0 });
  assert.deepEqual(monthAt(rows, MONTH_HEIGHT + 150), { at: june, top: 0 });
  assert.deepEqual(monthAt(rows, rows[3].top + 10), { at: may, top: rows[3].top });
  assert.deepEqual(monthAt(rows, 1e9), { at: may, top: rows[3].top });
  assert.equal(monthAt([], 0), null);
});
