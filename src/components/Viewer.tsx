"use client";

import { useEffect, useRef, useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Icon } from "./Icon";
import { type Item, thumbUrl } from "./item";

type Info = { name: string; person: string; takenAt: number; size: number };

const formatSize = (n: number) =>
  n > 1e9 ? `${(n / 1e9).toFixed(1)} GB` : n > 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.ceil(n / 1e3)} KB`;

export function Viewer({
  items,
  index,
  onIndex,
  onClose,
}: {
  items: Item[];
  index: number;
  onIndex: (i: number) => void;
  onClose: () => void;
}) {
  const it = items[index];
  const [id, takenAt, , isVideo, liveId] = it;
  const [info, setInfo] = useState<Info | null>(null);
  const [playLive, setPlayLive] = useState(false);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const hasPrev = index > 0;
  const hasNext = index < items.length - 1;

  // The phone's back button closes the viewer instead of leaving the page.
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!history.state?.viewer) history.pushState({ viewer: true }, "");
    const pop = () => closeRef.current();
    window.addEventListener("popstate", pop);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("popstate", pop);
      document.body.style.overflow = "";
    };
  }, []);
  const close = () => history.back();

  useEffect(() => {
    setPlayLive(false);
    setInfo(null);
    let live = true;
    fetch(`/api/media/${id}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => live && setInfo(d));
    return () => {
      live = false;
    };
  }, [id]);

  // Load the neighbours so swiping feels instant.
  useEffect(() => {
    for (const j of [index - 1, index + 1]) {
      const n = items[j];
      if (n) new Image().src = thumbUrl(n, "large");
    }
  }, [index, items]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft" && hasPrev) onIndex(index - 1);
      else if (e.key === "ArrowRight" && hasNext) onIndex(index + 1);
      else if (e.key === "Escape") history.back();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [index, hasPrev, hasNext, onIndex]);

  function touchEnd(e: React.TouchEvent) {
    const start = touch.current;
    touch.current = null;
    if (!start) return;
    const dx = e.changedTouches[0].clientX - start.x;
    const dy = e.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) {
      if (dx < 0 && hasNext) onIndex(index + 1);
      if (dx > 0 && hasPrev) onIndex(index - 1);
    } else if (dy > 100 && Math.abs(dy) > Math.abs(dx)) {
      close();
    }
  }

  const when = new Date(takenAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

  return (
    <div className="viewer" role="dialog" aria-modal>
      <div className="viewer-bar">
        <Button variant="ghost" size="icon" className="size-10 rounded-full" onClick={close} aria-label="Close" title="Close">
          <Icon name="close" />
        </Button>
        <div className="viewer-title">
          <span>{when}</span>
          <small>
            {info ? (
              <>
                {info.name}
                <span className="size">{formatSize(info.size)}</span>
              </>
            ) : (
              " "
            )}
          </small>
        </div>
        {liveId > 0 && (
          <Button
            variant="ghost"
            size="icon"
            className={`size-10 rounded-full${playLive ? " text-primary hover:text-primary" : ""}`}
            onClick={() => setPlayLive((p) => !p)}
            aria-label="Play Live Photo"
            title="Play Live Photo"
          >
            <Icon name="live" />
          </Button>
        )}
        <a
          className={buttonVariants({ variant: "ghost", size: "icon", className: "size-10 rounded-full" })}
          href={`/api/file/${id}?download`} aria-label="Download" title="Download original">
          <Icon name="download" />
        </a>
      </div>

      <div
        className="stage"
        onTouchStart={(e) => (touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY })}
        onTouchEnd={touchEnd}
      >
        {isVideo ? (
          <video key={id} src={`/api/file/${id}`} poster={thumbUrl(it, "large")} controls autoPlay playsInline />
        ) : playLive ? (
          <video
            key={`live-${id}`}
            src={`/api/file/${liveId}`}
            poster={thumbUrl(it, "large")}
            autoPlay
            playsInline
            onEnded={() => setPlayLive(false)}
          />
        ) : (
          <img key={id} src={thumbUrl(it, "large")} alt="" onLoad={(e) => e.currentTarget.classList.add("in")} />
        )}
      </div>

      {hasPrev && (
        <Button variant="secondary" size="icon" className="nav prev size-12 rounded-full bg-black/40 text-white hover:bg-black/60" onClick={() => onIndex(index - 1)} aria-label="Previous">
          <Icon name="left" size={28} />
        </Button>
      )}
      {hasNext && (
        <Button variant="secondary" size="icon" className="nav next size-12 rounded-full bg-black/40 text-white hover:bg-black/60" onClick={() => onIndex(index + 1)} aria-label="Next">
          <Icon name="right" size={28} />
        </Button>
      )}
    </div>
  );
}
