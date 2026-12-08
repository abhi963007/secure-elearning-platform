"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { Maximize, Minimize, RotateCw, ShieldCheck } from "lucide-react";
import { getPlaybackAction } from "@/server/actions/student";
import { Watermark } from "../protection/watermark";

type State = { status: "loading" } | { status: "ready"; url: string } | { status: "error"; message: string };

/**
 * Plays a class through a short-lived signed URL fetched after an access check.
 * Fullscreen is applied to our own wrapper (not the iframe) so the identity watermark stays on screen.
 */
export function SecurePlayer({ videoId, viewer, drm }: { videoId: string; viewer: { name: string; email: string }; drm: boolean }) {
  const [state, setState] = useState<State>({ status: "loading" });
  const [pending, start] = useTransition();
  const [full, setFull] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  const load = useCallback(() => {
    start(async () => {
      setState({ status: "loading" });
      const r = await getPlaybackAction(videoId);
      setState(r.ok ? { status: "ready", url: r.data.embedUrl } : { status: "error", message: r.error });
    });
  }, [videoId]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const onChange = () => setFull(document.fullscreenElement === box.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  const toggleFull = async () => {
    if (document.fullscreenElement) await document.exitFullscreen().catch(() => undefined);
    else await box.current?.requestFullscreen?.().catch(() => undefined);
  };

  return (
    <div>
      <div ref={box} className="relative aspect-video w-full overflow-hidden rounded-[var(--radius-panel)] bg-ink [&:fullscreen]:rounded-none">
        {state.status === "ready" ? (
          <iframe
            key={state.url}
            src={state.url}
            title="Class video"
            className="absolute inset-0 h-full w-full border-0"
            allow="encrypted-media; autoplay; picture-in-picture"
            referrerPolicy="origin"
            loading="eager"
          />
        ) : null}

        {state.status === "loading" ? (
          <div className="absolute inset-0 flex items-center justify-center text-white/70">
            <span className="inline-flex items-center gap-2 text-sm">
              <RotateCw className="size-4 animate-spin" aria-hidden /> Preparing a secure stream…
            </span>
          </div>
        ) : null}

        {state.status === "error" ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 px-6 text-center text-white">
            <p className="max-w-sm">{state.message}</p>
            <button
              type="button"
              onClick={load}
              disabled={pending}
              className="inline-flex h-10 items-center gap-2 rounded-[var(--radius-control)] bg-white px-4 text-sm font-medium text-ink"
            >
              <RotateCw className="size-4" aria-hidden /> Try again
            </button>
          </div>
        ) : null}

        <Watermark name={viewer.name} email={viewer.email} density={2} />

        {state.status === "ready" ? (
          <button
            type="button"
            onClick={toggleFull}
            className="absolute right-3 top-3 z-30 inline-flex size-9 items-center justify-center rounded-full bg-ink/60 text-white backdrop-blur hover:bg-ink/80"
          >
            {full ? <Minimize className="size-4" aria-hidden /> : <Maximize className="size-4" aria-hidden />}
            <span className="sr-only">{full ? "Exit full screen" : "Full screen"}</span>
          </button>
        ) : null}
      </div>
      <p className="mt-3 inline-flex items-center gap-1.5 text-[0.8125rem] text-graphite">
        <ShieldCheck className="size-4 text-success" aria-hidden />
        {drm
          ? "Protected stream. Screen recordings of this video come out black."
          : "Protected stream. Your name is shown on the video while you watch."}
      </p>
    </div>
  );
}
