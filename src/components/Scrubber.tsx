"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { type Row, monthAt, yearMarks } from "./layout";

const monthFormat = new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric" });

/** Closest two year labels may sit on the track, in pixels. */
const LABEL_SPACING = 20;

type View = {
  /** Top of the track: just under the top bar. */
  top: number;
  height: number;
  /** Page scroll at which the grid's first row meets the top bar. */
  offset: number;
  /** Largest page scroll. */
  max: number;
  /** Where the page is, 0–1. */
  at: number;
};

/**
 * The year scrubber at the right edge, like Google Photos: years down the
 * track, the month under the pointer, and drag (or click) to jump. The track
 * stands for the whole page, so a spot on it is a scroll position.
 */
export function Scrubber({
  rows,
  grid,
  onScrub,
}: {
  rows: Row[];
  grid: React.RefObject<HTMLElement | null>;
  onScrub: (scrubbing: boolean) => void;
}) {
  const [view, setView] = useState<View | null>(null);
  const [hover, setHover] = useState<{ y: number; label: string } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [recent, setRecent] = useState(false);
  const track = useRef<HTMLDivElement>(null);

  // Keep the track's size and the page position up to date.
  useEffect(() => {
    let frame = 0;
    let idle = 0;
    let first = true;
    const measure = () => {
      frame = 0;
      const node = grid.current;
      if (!node) return;
      const bar = document.querySelector(".bar")?.getBoundingClientRect().height ?? 0;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const next: View = {
        top: bar,
        height: window.innerHeight - bar,
        offset: node.getBoundingClientRect().top + window.scrollY - bar,
        max,
        at: max > 0 ? window.scrollY / max : 0,
      };
      setView((v) =>
        v && Object.keys(next).every((k) => v[k as keyof View] === next[k as keyof View]) ? v : next,
      );
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    const scrolled = () => {
      schedule();
      // On phones the track shows (and can be grabbed) only while the page is moving.
      if (first) return void (first = false);
      setRecent(true);
      clearTimeout(idle);
      idle = window.setTimeout(() => setRecent(false), 1500);
    };
    measure();
    window.addEventListener("scroll", scrolled, { passive: true });
    window.addEventListener("resize", schedule);
    const ro = new ResizeObserver(schedule);
    if (grid.current) ro.observe(grid.current);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(idle);
      window.removeEventListener("scroll", scrolled);
      window.removeEventListener("resize", schedule);
      ro.disconnect();
    };
  }, [grid, rows]);

  const years = useMemo(() => yearMarks(rows), [rows]);

  if (!view || view.max < view.height || !rows.length) return null;

  // Grid position (px) ⇄ point on the track (0–1).
  const toTrack = (p: number) => Math.min(1, Math.max(0, (view.offset + p) / view.max));
  const toGrid = (f: number) => f * view.max - view.offset;

  // Years, top to bottom, dropping any that would crowd the one above.
  const labels: { year: number; y: number }[] = [];
  for (const mark of years) {
    const y = Math.max(LABEL_SPACING / 2, toTrack(mark.top) * view.height);
    if (y > view.height - LABEL_SPACING / 2) break;
    if (labels.length && y - labels[labels.length - 1].y < LABEL_SPACING) continue;
    labels.push({ year: mark.year, y });
  }

  const point = (e: React.PointerEvent) => {
    const rect = track.current!.getBoundingClientRect();
    const y = Math.min(rect.height, Math.max(0, e.clientY - rect.top));
    return { y, f: y / rect.height };
  };
  // Show the month at a spot on the track; with `go`, bring that month's heading to the top.
  const pick = (y: number, f: number, go: boolean) => {
    const month = monthAt(rows, toGrid(f));
    setHover(month && { y, label: monthFormat.format(month.at) });
    if (go && month) window.scrollTo({ top: view.offset + month.top, behavior: "instant" });
  };

  return (
    <div
      ref={track}
      className={`scrubber${dragging ? " dragging" : ""}${recent || dragging ? " active" : ""}`}
      style={{ top: view.top, height: view.height }}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        (e.target as Element).setPointerCapture(e.pointerId);
        setDragging(true);
        onScrub(true);
        const { y, f } = point(e);
        pick(y, f, true);
      }}
      onPointerMove={(e) => {
        const { y, f } = point(e);
        if (dragging || e.pointerType === "mouse") pick(y, f, dragging);
      }}
      onPointerUp={(e) => {
        setDragging(false);
        if (e.pointerType !== "mouse") setHover(null);
        onScrub(false);
      }}
      onPointerCancel={() => {
        setDragging(false);
        setHover(null);
        onScrub(false);
      }}
      onPointerLeave={() => {
        if (!dragging) setHover(null);
      }}
    >
      {labels.map((l) => (
        <span key={l.year} className="scrub-year" style={{ transform: `translateY(${l.y}px)` }}>
          {l.year}
        </span>
      ))}
      <span className="scrub-thumb" style={{ "--at": view.at } as React.CSSProperties} />
      {hover && (
        <span className="scrub-hover" style={{ transform: `translateY(${hover.y}px)` }}>
          <span className="scrub-label">{hover.label}</span>
        </span>
      )}
    </div>
  );
}
