"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { type Item, thumbUrl } from "./item";
import { Icon } from "./Icon";
import { type Metrics, buildRows, gridMetrics, visibleRows } from "./layout";
import { Scrubber } from "./Scrubber";

/** How long the mouse rests on a tile before its full-screen image is fetched. */
const HOVER_PRELOAD_MS = 150;

/** Scrolling faster than this (px/ms, about 2.5 screens a second) skips loading images. */
const FLING = 2.5;

const monthFormat = new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric" });

/**
 * The photo grid. Only the rows near the screen exist in the page, so a
 * library of 100,000 photos uses as much memory as one of a few hundred.
 * Images load only for rows on or next to the screen, and not at all while
 * the page flies past (a fling, or dragging the year scrubber).
 */
export function PhotoGrid({
  items,
  loaded,
  selecting,
  selected,
  onTile,
}: {
  items: Item[];
  loaded: boolean;
  selecting: boolean;
  selected: Set<number>;
  onTile: (index: number) => void;
}) {
  const el = useRef<HTMLElement>(null);
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [range, setRange] = useState<[number, number]>([0, -1]);
  // Rows whose images should load: the screen and a quarter screen either side.
  const [near, setNear] = useState<[number, number]>([0, -1]);
  const [flinging, setFlinging] = useState(false);
  const [scrubbing, setScrubbing] = useState(false);
  // Tiles whose image has been asked for keep it, even while flinging.
  const requested = useRef(new Set<number>());
  // Resting the mouse on a tile fetches its full-screen image, so opening it is quick.
  const hoverTimer = useRef(0);
  const preloaded = useRef(new Set<number>());
  const hoverStart = (e: React.PointerEvent, it: Item) => {
    clearTimeout(hoverTimer.current);
    if (e.pointerType !== "mouse" || selecting || preloaded.current.has(it[0])) return;
    hoverTimer.current = window.setTimeout(() => {
      preloaded.current.add(it[0]);
      new Image().src = thumbUrl(it, "large");
    }, HOVER_PRELOAD_MS);
  };
  useEffect(() => () => clearTimeout(hoverTimer.current), []);

  // Columns follow the grid's width and the same breakpoints as the CSS.
  useEffect(() => {
    const node = el.current;
    if (!node) return;
    const phone = window.matchMedia("(max-width: 600px)");
    const tiny = window.matchMedia("(max-width: 340px)");
    const measure = () => setMetrics(gridMetrics(node.clientWidth, phone.matches, tiny.matches));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(node);
    return () => ro.disconnect();
  }, []);

  const layout = useMemo(
    () => (metrics ? buildRows(items.length, (i) => items[i][1], metrics) : { rows: [], height: 0 }),
    [items, metrics],
  );

  // Work out which rows are on screen (plus a screen above and below) as the page scrolls.
  useEffect(() => {
    const node = el.current;
    if (!node) return;
    let frame = 0;
    let settle = 0;
    let last = { top: NaN, time: 0 };
    const same = (a: number, b: number) => (r: [number, number]) =>
      r[0] === a && r[1] === b ? r : ([a, b] as [number, number]);
    const update = () => {
      frame = 0;
      const top = -node.getBoundingClientRect().top;
      const screen = window.innerHeight;
      const now = performance.now();
      if (Math.abs(top - last.top) / Math.max(1, now - last.time) > FLING) {
        setFlinging(true);
        clearTimeout(settle);
        settle = window.setTimeout(() => setFlinging(false), 150);
      }
      last = { top, time: now };
      const [a, b] = visibleRows(layout.rows, top - screen, top + 2 * screen);
      setRange(same(a, b));
      const [c, d] = visibleRows(layout.rows, top - screen / 4, top + screen * 1.25);
      setNear(same(c, d));
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(settle);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [layout]);

  const loading = !flinging && !scrubbing;
  const rows = [];
  for (let r = range[0]; r <= range[1]; r++) {
    const row = layout.rows[r];
    if (!row) break;
    if (row.kind === "month") {
      rows.push(
        <h2 key={`m${row.at}`} className="month" style={{ transform: `translateY(${row.top}px)` }}>
          {monthFormat.format(row.at)}
        </h2>,
      );
      continue;
    }
    const tiles = [];
    const load = loading && r >= near[0] && r <= near[1];
    for (let i = row.start; i < row.end; i++) {
      const it = items[i];
      const image = load || requested.current.has(it[0]);
      if (image) requested.current.add(it[0]);
      tiles.push(
        <button
          key={it[0]}
          className={`tile${selected.has(it[0]) ? " selected" : ""}`}
          onClick={() => onTile(i)}
          onPointerEnter={(e) => hoverStart(e, it)}
          onPointerLeave={() => clearTimeout(hoverTimer.current)}
        >
          {image && <img src={thumbUrl(it, "grid")} alt="" decoding="async" />}
          {it[3] === 1 && (
            <span className="badge">
              <Icon name="play" size={14} />
            </span>
          )}
          {it[4] > 0 && (
            <span className="badge">
              <Icon name="live" size={14} />
            </span>
          )}
          {selecting && <span className="check" />}
        </button>,
      );
    }
    rows.push(
      <div key={`r${items[row.start][0]}`} className="grid-row" style={{ transform: `translateY(${row.top}px)` }}>
        {tiles}
      </div>,
    );
  }

  const style = metrics
    ? ({
        height: layout.height,
        "--cols": metrics.cols,
        "--gap": `${metrics.gap}px`,
        "--pad": `${metrics.pad}px`,
      } as React.CSSProperties)
    : undefined;

  return (
    <>
      <main ref={el} className={`photo-grid${loaded ? " loaded" : ""}`} style={style}>
        {rows}
      </main>
      <Scrubber rows={layout.rows} grid={el} onScrub={setScrubbing} />
    </>
  );
}
