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

/** While drag-selecting, the page scrolls when the mouse is this close to the top or bottom. */
const EDGE = 80;

/** `base` with the photos from index a to b (either way round) added, or removed. */
function withRange(base: Set<number>, items: Item[], a: number, b: number, add: boolean) {
  const next = new Set(base);
  for (let k = Math.min(a, b); k <= Math.max(a, b); k++) {
    if (add) next.add(items[k][0]);
    else next.delete(items[k][0]);
  }
  return next;
}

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
  onSelect,
  onOpen,
}: {
  items: Item[];
  loaded: boolean;
  selecting: boolean;
  selected: Set<number>;
  onSelect: (next: Set<number>) => void;
  onOpen: (index: number) => void;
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

  // Selecting: a click toggles a photo, shift-click selects everything from
  // the last one clicked, and dragging with the mouse selects (or, starting
  // on a selected photo, deselects) every photo it passes over.
  const anchor = useRef<number | null>(null);
  const drag = useRef<{ start: number; add: boolean; base: Set<number>; moved: boolean; x: number; y: number } | null>(null);
  const skipClick = useRef(false);
  const latest = useRef({ items, selected, onSelect });
  latest.current = { items, selected, onSelect };
  useEffect(() => {
    anchor.current = null;
  }, [items, selecting]);

  const tileClick = (e: React.MouseEvent, i: number) => {
    if (!selecting) return onOpen(i);
    if (skipClick.current) {
      skipClick.current = false;
      return;
    }
    const id = items[i][0];
    if (e.shiftKey && anchor.current !== null && anchor.current < items.length) {
      onSelect(withRange(selected, items, anchor.current, i, true));
    } else {
      onSelect(withRange(selected, items, i, i, !selected.has(id)));
    }
    anchor.current = i;
  };

  const tileDown = (e: React.PointerEvent, i: number) => {
    if (!selecting || e.pointerType !== "mouse" || e.button !== 0) return;
    e.preventDefault(); // No text selection or image dragging.
    if (e.shiftKey) return;
    skipClick.current = false;
    drag.current = { start: i, add: !selected.has(items[i][0]), base: selected, moved: false, x: e.clientX, y: e.clientY };
  };

  useEffect(() => {
    if (!selecting) return;
    let frame = 0;
    const pick = () => {
      const d = drag.current;
      if (!d) return;
      const tile = document.elementFromPoint(d.x, d.y)?.closest<HTMLElement>("[data-index]");
      const i = tile ? Number(tile.dataset.index) : NaN;
      if (Number.isNaN(i) || (i === d.start && !d.moved)) return;
      d.moved = true;
      anchor.current = i;
      const { items, onSelect } = latest.current;
      onSelect(withRange(d.base, items, d.start, i, d.add));
    };
    // Near the top or bottom edge, keep scrolling (faster closer in) and keep selecting.
    const scroll = () => {
      frame = 0;
      const d = drag.current;
      if (!d?.moved) return;
      const speed =
        d.y < EDGE ? -(EDGE - d.y) / 3 : d.y > window.innerHeight - EDGE ? (d.y - window.innerHeight + EDGE) / 3 : 0;
      if (!speed) return;
      window.scrollBy(0, speed);
      pick();
      frame = requestAnimationFrame(scroll);
    };
    const move = (e: PointerEvent) => {
      const d = drag.current;
      if (!d) return;
      d.x = e.clientX;
      d.y = e.clientY;
      pick();
      if (!frame) frame = requestAnimationFrame(scroll);
    };
    const up = () => {
      if (drag.current?.moved) skipClick.current = true;
      drag.current = null;
      // A drag that ends off its first tile fires no click to clear the flag.
      setTimeout(() => (skipClick.current = false));
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      cancelAnimationFrame(frame);
      drag.current = null;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  }, [selecting]);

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
          data-index={i}
          onClick={(e) => tileClick(e, i)}
          onPointerDown={(e) => tileDown(e, i)}
          onPointerEnter={(e) => hoverStart(e, it)}
          onPointerLeave={() => clearTimeout(hoverTimer.current)}
        >
          {image && <img src={thumbUrl(it, "grid")} alt="" decoding="async" draggable={!selecting} />}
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
      <main ref={el} className={`photo-grid${loaded ? " loaded" : ""}${selecting ? " selecting" : ""}`} style={style}>
        {rows}
      </main>
      <Scrubber rows={layout.rows} grid={el} onScrub={setScrubbing} />
    </>
  );
}
