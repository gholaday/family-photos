"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { type Item, thumbUrl } from "./item";
import { Icon } from "./Icon";
import { type Metrics, buildRows, gridMetrics, visibleRows } from "./layout";

const monthFormat = new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric" });

/**
 * The photo grid. Only the rows near the screen exist in the page, so a
 * library of 100,000 photos uses as much memory as one of a few hundred.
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
    const update = () => {
      frame = 0;
      const top = -node.getBoundingClientRect().top;
      const screen = window.innerHeight;
      const [a, b] = visibleRows(layout.rows, top - screen, top + 2 * screen);
      setRange((r) => (r[0] === a && r[1] === b ? r : [a, b]));
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [layout]);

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
    for (let i = row.start; i < row.end; i++) {
      const it = items[i];
      tiles.push(
        <button
          key={it[0]}
          className={`tile${selected.has(it[0]) ? " selected" : ""}`}
          onClick={() => onTile(i)}
        >
          <img src={thumbUrl(it, "grid")} alt="" decoding="async" />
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
    <main ref={el} className={`grid${loaded ? " loaded" : ""}`} style={style}>
      {rows}
    </main>
  );
}
