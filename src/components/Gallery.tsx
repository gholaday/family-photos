"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Icon } from "./Icon";
import type { Item } from "./item";
import { PhotoGrid } from "./PhotoGrid";
import { useUploads } from "./useUploads";
import { Viewer } from "./Viewer";

type Data = {
  people: string[];
  items: Item[];
  scan: { running: boolean; indexed: number; error: string | null };
};

export default function Gallery() {
  const [data, setData] = useState<Data | null>(null);
  const [person, setPerson] = useState(-1);
  const [year, setYear] = useState(0);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [open, setOpen] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  /** The delete confirmation: "ask" while open, "busy" while deleting, or an error. */
  const [deleting, setDeleting] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const zipForm = useRef<HTMLFormElement>(null);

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
    window.scrollTo({ top: 0 });
  }, [person, year]);

  // Drag files anywhere onto the page to upload them.
  useEffect(() => {
    let depth = 0;
    // dragstart fires only for drags that begin inside this page (e.g. a
    // photo's <img>, which browsers expose as a file). Those are not uploads.
    let internal = false;
    const start = () => {
      internal = true;
    };
    const end = () => {
      internal = false;
    };
    const hasFiles = (e: DragEvent) =>
      !internal && e.dataTransfer?.types.includes("Files");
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
    window.addEventListener("dragstart", start);
    window.addEventListener("dragend", end);
    window.addEventListener("dragenter", enter);
    window.addEventListener("dragleave", leave);
    window.addEventListener("dragover", over);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragstart", start);
      window.removeEventListener("dragend", end);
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

  async function deleteSelected() {
    setDeleting("busy");
    const res = await fetch("/api/delete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids: [...selected] }),
    }).catch(() => null);
    const r = res?.ok ? ((await res.json()) as { deleted: number; failed: number }) : null;
    load();
    if (r && !r.failed) {
      setDeleting(null);
      stopSelecting();
    } else {
      setDeleting(r ? `${r.failed} couldn't be deleted.` : "Delete failed. Try again.");
    }
  }

  async function rescan() {
    await fetch("/api/scan", { method: "POST" });
    load();
  }

  async function signOut() {
    await fetch("/api/logout", { method: "POST" });
    window.location.href = "/login";
  }

  return (
    <>
      <header className="bar">
        {selecting ? (
          <>
            <h1>{selected.size ? `${selected.size} selected` : "Select photos"}</h1>
            <div className="actions">
              <Button size="lg" className="h-10 px-4" disabled={!selected.size} onClick={downloadSelected}>
                <Icon name="download" size={18} /> Download
              </Button>
              <Button variant="ghost" size="icon" className="size-10 rounded-full" disabled={!selected.size} onClick={() => setDeleting("ask")} aria-label="Delete" title="Delete">
                <Icon name="delete" />
              </Button>
              <Button variant="ghost" size="icon" className="size-10 rounded-full" onClick={stopSelecting} aria-label="Cancel" title="Cancel">
                <Icon name="close" />
              </Button>
            </div>
          </>
        ) : (
          <>
            <h1>Photo Vault</h1>
            <div className="filters">
              {data && data.people.length > 1 && (
                <Filter
                  label="Folder"
                  value={person}
                  onChange={setPerson}
                  options={[{ value: -1, label: "All folders" }, ...data.people.map((p, i) => ({ value: i, label: p || "Photo Vault" }))]}
                />
              )}
              {years.length > 1 && (
                <Filter
                  label="Year"
                  value={year}
                  onChange={setYear}
                  options={[{ value: 0, label: "All years" }, ...years.map((y) => ({ value: y, label: String(y) }))]}
                />
              )}
            </div>
            <div className="actions">
              <Button variant="ghost" size="icon" className="size-10 rounded-full" onClick={() => setSelecting(true)} aria-label="Select" title="Select">
                <Icon name="select" />
              </Button>
              <Button variant="ghost" size="icon" className="size-10 rounded-full"
                onClick={() => fileInput.current?.click()}
                aria-label="Upload"
                title="Upload"
              >
                <Icon name="upload" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className={`size-10 rounded-full${data?.scan.running ? " spinning" : ""}`}
                onClick={rescan}
                aria-label="Look for new files"
                title="Look for new files"
              >
                <Icon name="refresh" />
              </Button>
              <Button variant="ghost" size="icon" className="size-10 rounded-full" onClick={signOut} aria-label="Sign out" title="Sign out">
                <Icon name="logout" />
              </Button>
            </div>
          </>
        )}
      </header>

      {data?.scan.running && (
        <p className="status">Indexing the library: {data.scan.indexed.toLocaleString()} files so far</p>
      )}
      {data?.scan.error && <p className="status error">Couldn&apos;t read the library: {data.scan.error}</p>}

      <PhotoGrid
        items={shown}
        loaded={!!data}
        selecting={selecting}
        selected={selected}
        onTile={(i) => (selecting ? toggle(shown[i][0]) : setOpen(i))}
      />

      {data && !shown.length && !data.scan.running && (
        <div className="empty">
          <p>No photos yet.</p>
          <Button size="lg" className="h-10 px-4" onClick={() => fileInput.current?.click()}>
            <Icon name="upload" size={18} /> Upload photos
          </Button>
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
              <Button variant="ghost" size="icon" className="size-10 rounded-full" onClick={uploads.dismiss} aria-label="Close">
                <Icon name="close" size={18} />
              </Button>
            </>
          ) : (
            <div className="progress">
              <span>
                Uploading {uploads.state.done + 1} of {uploads.state.total}
              </span>
              <small>{uploads.state.current}</small>
              <Progress value={Math.round(uploads.state.progress * 100)} aria-label="Upload progress" />
            </div>
          )}
        </div>
      )}

      {dragging && <div className="drop">Drop to upload</div>}

      <AlertDialog open={deleting !== null} onOpenChange={(o) => !o && deleting !== "busy" && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Delete {selected.size} {selected.size === 1 ? "photo" : "photos"}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              {deleting === "ask" || deleting === "busy"
                ? "Deleted photos can be restored."
                : deleting}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting === "busy"}>Cancel</AlertDialogCancel>
            <AlertDialogAction variant="destructive" disabled={deleting === "busy"} onClick={deleteSelected}>
              <Icon name="delete" size={16} /> Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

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

type Option = { value: number; label: string };

/** A filter dropdown in the top bar. */
function Filter({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  options: Option[];
}) {
  return (
    <Select items={options} value={value} onValueChange={(v) => v !== null && onChange(v)}>
      <SelectTrigger aria-label={label} className="h-9 min-w-36 max-w-40 gap-2 border-0 bg-secondary pr-2.5 pl-3 dark:bg-secondary dark:hover:bg-accent/80">
        <SelectValue />
      </SelectTrigger>
      <SelectContent alignItemWithTrigger={false} align="start">
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value} className="py-1.5">
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
