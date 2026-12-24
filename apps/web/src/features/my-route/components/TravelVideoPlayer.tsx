import { playTravelMusic } from "../services/travelVideoMusic";
import { useEffect, useRef, useState } from "react";
import { LuPause, LuPlay } from "react-icons/lu";
import type { TravelVideoDraft } from "../models/travelVideo";
import { drawTravelVideo } from "../services/travelVideoRenderer";

type Props = {
  audio: () => AudioContext;
  draft: TravelVideoDraft;
  images: ReadonlyMap<string, HTMLImageElement>;
  duration: number;
  busy: boolean;
  previewing: boolean;
  playing: boolean;
  setPlaying: (value: boolean) => void;
};

/** 미리보기와 저장은 같은 타임라인을 사용한다. 미리보기는 작은 캔버스에서 최대 60fps로 재생한다. */
export default function TravelVideoPlayer({ audio, draft, images, duration, busy, previewing, playing, setPlaying }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const time = useRef(0);
  const [position, setPosition] = useState(0);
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
    time.current = Math.min(time.current, duration);
    const start = performance.now() - time.current * 1000;
    // 탐색·일시 정지·탭 전환 후에는 그림과 같은 위치에서 한 번만 재생한다.
    let cycle = -1;
    let stop: (() => void) | undefined;
    let frame = 0;
    let lastFrame = -1;
    function tick(now: number) {
      // 프레임 간격을 누적하지 않아 늦어진 프레임은 건너뛰고 재생 시간은 유지한다.
      const elapsed = Math.max(0, now - start);
      const frameIndex = Math.floor((elapsed * 60) / 1000);
      if (frameIndex !== lastFrame && ctx) {
        lastFrame = frameIndex;
        if (active) time.current = (elapsed / 1000) % duration;
        const current = Math.floor(elapsed / (duration * 1000));
        if (active && draft.music && cycle !== current) {
          cycle = current;
          stop?.();
          const context = audio();
          stop = playTravelMusic(context, context.destination, draft.music, duration, time.current);
        }
        drawTravelVideo(ctx, draft, images, time.current, duration);
        setPosition(Math.floor(time.current * 10) / 10);
      }
      if (active) frame = requestAnimationFrame(tick);
    }
    tick(performance.now());
    return () => {
      cancelAnimationFrame(frame);
      stop?.();
    };
  }, [active, audio, draft, images, duration, busy, hidden]);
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
      <div className="video-stage relative">
        <canvas
          width="432"
          height="768"
          ref={canvas}
          aria-label={english ? "Video preview" : "영상 미리보기"}
        />
        {previewing && (
          <span
            role="status"
            className="pointer-events-none absolute bottom-2 max-w-[85%] truncate rounded-full bg-black/65 px-3 py-1 text-xs font-semibold text-white"
          >
            {english ? "Preview" : "미리듣기"} · {draft.music?.name ?? (english ? "None" : "무음")}
          </span>
        )}
      </div>
      <div className="mx-auto flex w-full max-w-md items-center gap-3 px-4">
        <button
          type="button"
          className="grid size-11 shrink-0 place-items-center"
          disabled={busy}
          aria-label={playing ? (english ? "Pause" : "일시 정지") : english ? "Play" : "재생"}
          onClick={() => {
            if (!playing && draft.music) audio();
            setPlaying(!playing);
          }}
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
          0:{String(Math.floor(position)).padStart(2, "0")} / 0:{String(duration).padStart(2, "0")}
        </span>
      </div>
    </>
  );
}
