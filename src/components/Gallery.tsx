"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "./Icon";
import { type Item, thumbUrl } from "./item";
import { useUploads } from "./useUploads";
import { Viewer } from "./Viewer";

type Data = {
  people: string[];
  items: Item[];
  scan: { running: boolean; indexed: number; error: string | null };
};

const PAGE = 300;

const monthLabel = (t: number) =>
  new Date(t).toLocaleDateString(undefined, { month: "long", year: "numeric" });

export default function Gallery() {
  const [data, setData] = useState<Data | null>(null);
  const [person, setPerson] = useState(-1);
  const [year, setYear] = useState(0);
  const [limit, setLimit] = useState(PAGE);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [open, setOpen] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const zipForm = useRef<HTMLFormElement>(null);
  const sentinel = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/media", { cache: "no-store" });
    if (res.status === 401) {
      window.location.href = "/login";
      return;
    }
    if (res.ok) setData(await res.json());
  }, []);
  const uploads = useUploads(load);
  const addUploads = uploads.add;

  useEffect(() => {
    load();
    // Sign-ins expire: check again when the tab comes back, which goes to the login page if needed.
    const onVisible = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [load]);

  // While the library is being indexed, refresh every few seconds.
  useEffect(() => {
    if (!data?.scan.running) return;
    const t = setTimeout(load, 3000);
    return () => clearTimeout(t);
  }, [data, load]);

  const years = useMemo(() => {
    const ys = new Set<number>();
    for (const it of data?.items ?? []) ys.add(new Date(it[1]).getFullYear());
    return [...ys].sort((a, b) => b - a);
  }, [data]);

  const shown = useMemo(
    () =>
      (data?.items ?? []).filter(
        (it) =>
          (person < 0 || it[2] === person) && (!year || new Date(it[1]).getFullYear() === year),
      ),
    [data, person, year],
  );

  useEffect(() => {
    setLimit(PAGE);
    window.scrollTo({ top: 0 });
  }, [person, year]);

  // Render more as the bottom comes into view.
  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) setLimit((l) => l + PAGE);
      },
      { rootMargin: "1200px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [shown.length]);

  // Drag files anywhere onto the page to upload them.
  useEffect(() => {
    let depth = 0;
    const hasFiles = (e: DragEvent) => e.dataTransfer?.types.includes("Files");
    const enter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth++;
      setDragging(true);
    };
    const leave = () => {
      depth = Math.max(0, depth - 1);
      if (!depth) setDragging(false);
    };
    const over = (e: DragEvent) => {
      if (hasFiles(e)) e.preventDefault();
    };
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0;
      setDragging(false);
      addUploads([...(e.dataTransfer?.files ?? [])]);
    };
    window.addEventListener("dragenter", enter);
    window.addEventListener("dragleave", leave);
    window.addEventListener("dragover", over);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragenter", enter);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("dragover", over);
      window.removeEventListener("drop", drop);
    };
  }, [addUploads]);

  function toggle(id: number) {
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function stopSelecting() {
    setSelecting(false);
    setSelected(new Set());
  }

  function downloadSelected() {
    const form = zipForm.current;
    if (!form) return;
    (form.elements.namedItem("ids") as HTMLInputElement).value = [...selected].join(",");
    form.submit();
    stopSelecting();
  }

  async function rescan() {
    await fetch("/api/scan", { method: "POST" });
    load();
  }

  async function signOut() {
    await fetch("/api/logout", { method: "POST" });
    window.location.href = "/login";
  }

  const tiles: React.ReactNode[] = [];
  let lastMonth = "";
  shown.slice(0, limit).forEach((it, i) => {
    const month = monthLabel(it[1]);
    if (month !== lastMonth) {
      lastMonth = month;
      tiles.push(
        <h2 key={`m-${month}`} className="month">
          {month}
        </h2>,
      );
    }
    const isSelected = selected.has(it[0]);
    tiles.push(
      <button
        key={it[0]}
        className={`tile${isSelected ? " selected" : ""}`}
        onClick={() => (selecting ? toggle(it[0]) : setOpen(i))}
      >
        <img src={thumbUrl(it, "grid")} alt="" loading="lazy" decoding="async" />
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
  });

  return (
    <>
      <header className="bar">
        {selecting ? (
          <>
            <h1>{selected.size ? `${selected.size} selected` : "Select photos"}</h1>
            <div className="actions">
              <button className="btn" disabled={!selected.size} onClick={downloadSelected}>
                <Icon name="download" size={18} /> Download
              </button>
              <button className="icon-btn" onClick={stopSelecting} aria-label="Cancel" title="Cancel">
                <Icon name="close" />
              </button>
            </div>
          </>
        ) : (
          <>
            <h1>Photos</h1>
            <div className="filters">
              {data && data.people.length > 1 && (
                <select value={person} onChange={(e) => setPerson(Number(e.target.value))} aria-label="Person">
                  <option value={-1}>Everyone</option>
                  {data.people.map((p, i) => (
                    <option key={p} value={i}>
                      {p}
                    </option>
                  ))}
                </select>
              )}
              {years.length > 1 && (
                <select value={year} onChange={(e) => setYear(Number(e.target.value))} aria-label="Year">
                  <option value={0}>All years</option>
                  {years.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <div className="actions">
              <button className="icon-btn" onClick={() => setSelecting(true)} aria-label="Select" title="Select">
                <Icon name="select" />
              </button>
              <button
                className="icon-btn"
                onClick={() => fileInput.current?.click()}
                aria-label="Upload"
                title="Upload"
              >
                <Icon name="upload" />
              </button>
              <button
                className={`icon-btn${data?.scan.running ? " spinning" : ""}`}
                onClick={rescan}
                aria-label="Look for new files"
                title="Look for new files"
              >
                <Icon name="refresh" />
              </button>
              <button className="icon-btn" onClick={signOut} aria-label="Sign out" title="Sign out">
                <Icon name="logout" />
              </button>
            </div>
          </>
        )}
      </header>

      {data?.scan.running && (
        <p className="status">Indexing the library: {data.scan.indexed.toLocaleString()} files so far</p>
      )}
      {data?.scan.error && <p className="status error">Couldn&apos;t read the library: {data.scan.error}</p>}

      <main className={`grid${data ? " loaded" : ""}`}>{tiles}</main>
      <div ref={sentinel} className="sentinel" />

      {data && !shown.length && !data.scan.running && (
        <div className="empty">
          <p>No photos yet.</p>
          <button className="btn" onClick={() => fileInput.current?.click()}>
            <Icon name="upload" size={18} /> Upload photos
          </button>
        </div>
      )}

      {open !== null && shown[open] && (
        <Viewer items={shown} index={open} onIndex={setOpen} onClose={() => setOpen(null)} />
      )}

      {uploads.state && (
        <div className="toast">
          {uploads.state.finished ? (
            <>
              <span>
                {[
                  uploads.state.added && `${uploads.state.added} added`,
                  uploads.state.duplicates && `${uploads.state.duplicates} already here`,
                  uploads.state.failed && `${uploads.state.failed} failed`,
                ]
                  .filter(Boolean)
                  .join(", ") || "Nothing uploaded"}
              </span>
              <button className="icon-btn" onClick={uploads.dismiss} aria-label="Close">
                <Icon name="close" size={18} />
              </button>
            </>
          ) : (
            <div className="progress">
              <span>
                Uploading {uploads.state.done + 1} of {uploads.state.total}
              </span>
              <small>{uploads.state.current}</small>
              <div className="meter">
                <div style={{ width: `${Math.round(uploads.state.progress * 100)}%` }} />
              </div>
            </div>
          )}
        </div>
      )}

      {dragging && <div className="drop">Drop to upload</div>}

      <input
        ref={fileInput}
        type="file"
        multiple
        hidden
        accept="image/*,video/*,.heic,.heif"
        onChange={(e) => {
          uploads.add([...(e.target.files ?? [])]);
          e.target.value = "";
        }}
      />
      <form ref={zipForm} method="post" action="/api/zip" hidden>
        <input type="hidden" name="ids" />
      </form>
    </>
  );
}
