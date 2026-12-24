import { subscribeNativeAppActive } from "@/native-bridge/events";
import { playTravelMusic } from "../services/travelVideoMusic";
import { useEffect, useEffectEvent, useRef, useState } from "react";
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
  const [activation, setActivation] = useState(0);
  const active = playing && !busy && !hidden;
  useEffect(() => {
    const onChange = () => setHidden(document.hidden);
    document.addEventListener("visibilitychange", onChange);
    // WebView는 화면이 보인 뒤에 앱 활성화 신호를 보낼 수 있다.
    const unsubscribe = subscribeNativeAppActive(() => {
      onChange();
      setActivation((value) => value + 1);
    });
    return () => {
      unsubscribe();
      document.removeEventListener("visibilitychange", onChange);
    };
  }, []);
  // 재생 중에는 프레임마다 최신 초안을 읽고, 정지 중에는 편집할 때만 다시 그린다.
  const pausedDraft = active ? null : draft;
  const drawFrame = useEffectEvent((ctx: CanvasRenderingContext2D) => {
    drawTravelVideo(ctx, draft, images, time.current, duration);
  });
  const volume = useRef<GainNode | null>(null);
  const level = draft.music?.volume;
  useEffect(() => {
    const node = volume.current;
    if (node && level !== undefined) node.gain.setTargetAtTime(level, node.context.currentTime, 0.01);
  }, [level]);

  // 마지막 1초 페이드와 슬라이더 음량을 분리해 조절 중에도 같은 소스를 이어서 재생한다.
  const startMusic = useEffectEvent((context: AudioContext) => {
    if (!draft.music) return;
    const node = context.createGain();
    node.gain.value = draft.music.volume;
    node.connect(context.destination);
    volume.current = node;
    const unwatch = watchPreviewAudio(context, () => setPlaying(false));
    const stop = playTravelMusic(context, node, { ...draft.music, volume: 1 }, duration, time.current);
    return () => {
      unwatch();
      stop();
      node.disconnect();
      volume.current = null;
    };
  });

  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx || busy || hidden) return;
    time.current = Math.min(time.current, duration);
    // 잠금 해제 후 오디오가 재개될 때까지 영상도 같은 위치에서 기다린다.
    const context = active && draft.music?.buffer ? audio() : null;
    const start = (context ? context.currentTime * 1000 : performance.now()) - time.current * 1000;
    // 탐색·일시 정지·탭 전환 후에는 그림과 같은 위치에서 한 번만 재생한다.
    let cycle = -1;
    let stop: (() => void) | undefined;
    let frame = 0;
    let lastFrame = -1;
    function tick(now: number) {
      // 프레임 간격을 누적하지 않아 늦어진 프레임은 건너뛰고 재생 시간은 유지한다.
      const elapsed = Math.max(0, (context ? context.currentTime * 1000 : now) - start);
      const frameIndex = Math.floor((elapsed * 60) / 1000);
      if (frameIndex !== lastFrame && ctx) {
        lastFrame = frameIndex;
        if (active) time.current = (elapsed / 1000) % duration;
        const current = Math.floor(elapsed / (duration * 1000));
        if (context && cycle !== current) {
          cycle = current;
          stop?.();
          stop = startMusic(context);
        }
        drawFrame(ctx);
        setPosition(Math.floor(time.current * 10) / 10);
      }
      if (active) frame = requestAnimationFrame(tick);
    }
    tick(performance.now());
    return () => {
      cancelAnimationFrame(frame);
      stop?.();
    };
  }, [active, activation, audio, pausedDraft, draft.music?.buffer, draft.music?.start, duration, busy, hidden]);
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

/** 복귀 직후 재개 요청이 거절되거나 응답이 없어도 무한 대기하지 않고 재생 버튼을 돌려준다. */
function watchPreviewAudio(context: AudioContext, pause: () => void) {
  let timer: number | undefined;
  let recovering = false;
  let disposed = false;
  function check() {
    if (recovering) return;
    window.clearTimeout(timer);
    if (document.hidden) return;
    const position = context.currentTime;
    timer = window.setTimeout(() => {
      if (document.hidden || (context.currentTime > position && context.state === "running")) return;
      recovering = true;
      // 실행 상태로 표시돼도 오디오 시계가 멈췄다면 장치를 다시 깨운다.
      if (context.state === "running") {
        void context.suspend().then(() => {
          if (!disposed && !document.hidden) return context.resume();
        }).catch(() => {});
      } else {
        void context.resume().catch(() => {});
      }
      timer = window.setTimeout(() => {
        recovering = false;
        if (!document.hidden && (context.state !== "running" || context.currentTime <= position)) pause();
      }, 1200);
    }, 300);
  }
  context.addEventListener("statechange", check);
  check();
  return () => {
    disposed = true;
    window.clearTimeout(timer);
    context.removeEventListener("statechange", check);
  };
}
