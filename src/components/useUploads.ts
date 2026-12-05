"use client";

import { useCallback, useMemo, useRef, useState } from "react";

type UploadState = {
  total: number;
  done: number;
  added: number;
  duplicates: number;
  failed: number;
  current: string;
  progress: number;
  finished: boolean;
};

type Result = "added" | "duplicate" | "failed";

function put(file: File, onProgress: (p: number) => void): Promise<Result> {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    const q = new URLSearchParams({ name: file.name, modified: String(file.lastModified) });
    xhr.open("PUT", `/api/upload?${q}`);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onload = () => {
      try {
        const body = JSON.parse(xhr.responseText);
        resolve(xhr.status === 200 ? body.status : "failed");
      } catch {
        resolve("failed");
      }
    };
    xhr.onerror = () => resolve("failed");
    xhr.send(file);
  });
}

const isMedia = (f: File) =>
  f.type.startsWith("image/") || f.type.startsWith("video/") || /\.(heic|heif)$/i.test(f.name);

/** Uploads files one at a time and keeps a running tally. */
export function useUploads(onFinished: () => void) {
  const [state, setState] = useState<UploadState | null>(null);
  const queue = useRef<File[]>([]);
  const running = useRef(false);
  const finished = useRef(onFinished);
  finished.current = onFinished;

  const run = useCallback(async () => {
    running.current = true;
    let file: File | undefined;
    while ((file = queue.current.shift())) {
      const name = file.name;
      setState((s) => s && { ...s, current: name, progress: 0 });
      const result = await put(file, (progress) => setState((s) => s && { ...s, progress }));
      setState(
        (s) =>
          s && {
            ...s,
            done: s.done + 1,
            added: s.added + (result === "added" ? 1 : 0),
            duplicates: s.duplicates + (result === "duplicate" ? 1 : 0),
            failed: s.failed + (result === "failed" ? 1 : 0),
          },
      );
    }
    running.current = false;
    setState((s) => s && { ...s, finished: true });
    finished.current();
  }, []);

  const add = useCallback(
    (files: File[]) => {
      const media = files.filter(isMedia);
      if (!media.length) return;
      queue.current.push(...media);
      setState((s) =>
        s && !s.finished
          ? { ...s, total: s.total + media.length }
          : { total: media.length, done: 0, added: 0, duplicates: 0, failed: 0, current: "", progress: 0, finished: false },
      );
      if (!running.current) run();
    },
    [run],
  );

  const dismiss = useCallback(() => setState(null), []);

  return useMemo(() => ({ state, add, dismiss }), [state, add, dismiss]);
}
