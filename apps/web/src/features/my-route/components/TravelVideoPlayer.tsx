import { useEffect, useRef, useState } from "react";
import { LuPause, LuPlay } from "react-icons/lu";
import type { TravelVideoDraft } from "../models/travelVideo";
import { drawTravelVideo } from "../services/travelVideoRenderer";

type Props = {
  draft: TravelVideoDraft;
  images: ReadonlyMap<string, HTMLImageElement>;
  duration: number;
  busy: boolean;
};

/** 미리보기와 저장은 같은 타임라인을 사용한다. 미리보기에서만 해상도와 갱신 빈도를 낮춘다. */
export default function TravelVideoPlayer({ draft, images, duration, busy }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const time = useRef(0);
  const [position, setPosition] = useState(0);
  const [playing, setPlaying] = useState(() => !window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [hidden, setHidden] = useState(document.hidden);
  const active = playing && !busy && !hidden;
  useEffect(() => {
    const onChange = () => setHidden(document.hidden);
    document.addEventListener("visibilitychange", onChange);
    return () => document.removeEventListener("visibilitychange", onChange);
  }, []);
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx || busy || hidden) return;
    const start = performance.now() - time.current * 1000;
    let frame = 0;
    let last = -Infinity;
    function tick(now: number) {
      if (now - last >= 48 && ctx) {
        last = now;
        if (active) time.current = ((now - start) / 1000) % duration;
        drawTravelVideo(ctx, draft, images, time.current, duration);
        setPosition(Math.floor(time.current * 10) / 10);
      }
      if (active) frame = requestAnimationFrame(tick);
    }
    tick(performance.now());
    return () => cancelAnimationFrame(frame);
  }, [active, draft, images, duration, busy, hidden]);
  const english = draft.english;
  function seek(value: number) {
    setPlaying(false);
    time.current = value;
    setPosition(value);
    const ctx = canvas.current?.getContext("2d");
    if (ctx) drawTravelVideo(ctx, draft, images, value, duration);
  }
  return (
    <>
      <div className="video-stage">
        <canvas
          width="432"
          height="768"
          ref={canvas}
          aria-label={english ? "Video preview" : "영상 미리보기"}
        />
      </div>
      <div className="mx-auto flex w-full max-w-md items-center gap-3 px-4">
        <button
          type="button"
          className="grid size-11 shrink-0 place-items-center"
          disabled={busy}
          aria-label={playing ? (english ? "Pause" : "일시 정지") : english ? "Play" : "재생"}
          onClick={() => setPlaying((v) => !v)}
        >
          {playing ? <LuPause /> : <LuPlay />}
        </button>
        <input
          className="h-9 min-w-0 flex-1 accent-brand-700"
          type="range"
          min={0}
          max={duration}
          step={0.1}
          value={position}
          disabled={busy}
          aria-label={english ? "Position" : "재생 위치"}
          onChange={(e) => seek(+e.target.value)}
        />
        <span className="w-20 text-right text-xs tabular-nums">
          0:{String(Math.floor(position)).padStart(2, "0")} / 0:{duration}
        </span>
      </div>
    </>
  );
}
