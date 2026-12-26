import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { LuChevronLeft, LuChevronRight, LuLoaderCircle, LuMusic2, LuUpload, LuVolumeX } from "react-icons/lu";
import type { TravelVideoDraft } from "../models/travelVideo";
import { localAudioError, validLocalAudioDuration } from "../utils/travelLocalMedia";

// 내장 WebView는 모듈을 data URL로 실행하므로 음원도 선택한 모듈 안에서 읽는다.
const sources = import.meta.glob<string>("../music/*.m4a", { query: "?inline", import: "default" });

/** 압축 파일 크기만으로 메모리를 추정할 수 없어 전체 디코딩 전에 재생 시간을 확인한다. */
async function localDuration(file: File) {
  const url = URL.createObjectURL(file);
  const audio = new Audio();
  try {
    return await new Promise<number>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error()), 8000);
      audio.preload = "metadata";
      audio.onloadedmetadata = () => {
        clearTimeout(timer);
        resolve(audio.duration);
      };
      audio.onerror = () => {
        clearTimeout(timer);
        reject(new Error());
      };
      audio.src = url;
    });
  } finally {
    audio.removeAttribute("src");
    URL.revokeObjectURL(url);
  }
}

const tracks = [
  ["departure", "하우스", "House"],
  ["coast", "보사노바", "Bossa Nova"],
  ["funky", "펑키", "Funk"],
  ["afternoon", "피아노", "Piano"],
  ["moments", "몽환적", "Dreamy"],
  ["again", "재즈힙합", "Jazz Hop"],
] as const;
const recommended = { replay: "again", magazine: "departure", cinematic: "moments", diary: "afternoon" };

type Props = {
  draft: TravelVideoDraft;
  duration: number;
  audio: () => AudioContext;
  playing: boolean;
  audition: (music: TravelVideoDraft["music"], replay?: boolean) => void;
  setPicking: (value: boolean) => void;
};

/** 스와이프와 화면 크기 변경에 맞춰 더 볼 곡이 있는 방향만 표시한다. */
function MusicRow({ english, children }: { english: boolean; children: ReactNode }) {
  const viewport = useRef<HTMLDivElement>(null);
  const [left, setLeft] = useState(false);
  const [right, setRight] = useState(false);

  useLayoutEffect(() => {
    const row = viewport.current!;
    const update = () => {
      setLeft(row.scrollLeft > 1);
      setRight(row.scrollWidth - row.clientWidth - row.scrollLeft > 1);
    };
    const observer = new ResizeObserver(update);
    observer.observe(row);
    observer.observe(row.firstElementChild!);
    row.addEventListener("scroll", update);
    update();
    return () => {
      row.removeEventListener("scroll", update);
      observer.disconnect();
    };
  }, []);

  function arrow(back: boolean) {
    const Icon = back ? LuChevronLeft : LuChevronRight;
    const label = back ? (english ? "Previous tracks" : "이전 곡 보기") : (english ? "More tracks" : "다음 곡 보기");
    return (
      <button
        type="button"
        aria-label={label}
        onClick={() => {
          const row = viewport.current!;
          row.scrollBy({ left: (back ? -1 : 1) * Math.max(1, row.clientWidth - 100) });
        }}
        className={`absolute inset-y-0 flex w-11 items-center from-paper via-paper/90 to-transparent dark:from-[#061b19] dark:via-[#061b19]/90 ${back ? "left-0 bg-linear-to-r" : "right-0 justify-end bg-linear-to-l"}`}
      >
        <span className="grid size-8 place-items-center rounded-full border border-brand-100 bg-paper text-brand-900 shadow-sm dark:border-slate-600 dark:bg-slate-800 dark:text-white">
          <Icon aria-hidden size={20} />
        </span>
      </button>
    );
  }

  return (
    <div className="relative">
      <div ref={viewport} className="scrollbar-hide overflow-x-auto scroll-px-11 motion-safe:scroll-smooth">
        <div className="flex w-max gap-2">{children}</div>
      </div>
      {left && arrow(true)}
      {right && arrow(false)}
    </div>
  );
}

/** 사용자가 고른 한 곡만 읽는다. 파일과 디코딩 결과는 네트워크 요청에 포함하지 않는다. */
export default function TravelMusicPanel({ draft, duration, audio, audition, playing, setPicking }: Props) {
  const { english: en, music } = draft;
  const input = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState("");
  const [error, setError] = useState("");
  const length = music?.buffer.duration ?? 0;
  const max = Math.max(0, Math.floor((length - duration) * 10) / 10);
  const start = Math.min(max, music?.start ?? 0);
  const seconds = (value: number) => Number(value.toFixed(1)) + (en ? "s" : "초");
  const range = length < duration
    ? (en ? `Loop to fill ${seconds(duration)}` : `${seconds(duration)} 영상에 맞춰 반복`)
    : (en ? `Clip ${seconds(start)}–${seconds(start + duration)}` : `사용 구간 ${seconds(start)} ~ ${seconds(start + duration)}`);
  const pick =
    "flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-brand-100 px-3 text-sm font-semibold aria-pressed:border-brand-700 aria-pressed:bg-brand-50 aria-pressed:text-brand-900 dark:border-slate-700 dark:aria-pressed:bg-brand-100";

  function icon(id: string) {
    if (loading === id) return <LuLoaderCircle aria-hidden className="motion-safe:animate-spin" />;
    if (playing && music?.id === id && music.volume > 0) {
      return (
        <span aria-hidden className="music-meter flex h-3.5 w-3.5 items-center justify-center gap-0.5">
          <i /><i /><i />
        </span>
      );
    }
    return id === "local" ? <LuUpload aria-hidden /> : <LuMusic2 aria-hidden />;
  }

  async function load(id: string, name: string, file?: File) {
    setError("");
    const fileError = file && localAudioError(file);
    if (fileError === "size") {
      setError(en ? "Choose a file up to 20 MB." : "20MB 이하의 파일을 선택해 주세요.");
      return;
    }
    setLoading(id);
    setPicking(true);
    try {
      if (fileError) throw new Error("Unsupported audio file.");
      const context = audio();
      if (!file && music?.id === id) {
        audition(music, true);
        return;
      }
      const seconds = file ? await localDuration(file) : 0;
      if (file && !validLocalAudioDuration(seconds)) {
        setError(en ? "Choose a track up to 5 minutes long." : "5분 이하의 곡을 선택해 주세요.");
        return;
      }
      const data = file ?? (await fetch(await sources[`../music/${id}.m4a`]()));
      if (data instanceof Response && !data.ok) throw new Error();
      // 미리보기와 저장에 쓰는 음원은 고역이 잘리지 않도록 48kHz로 읽는다.
      const decoder = context.sampleRate === 48000 ? context : new OfflineAudioContext(2, 1, 48000);
      const buffer = await decoder.decodeAudioData(await data.arrayBuffer());
      if (!buffer.duration || (file && !validLocalAudioDuration(buffer.duration))) throw new Error();
      audition({ id, name, buffer, start: 0, volume: music?.volume ?? 0.7 }, true);
    } catch {
      setError(
        en ? "Couldn’t open this track. Try another file." : "음악을 열지 못했어요. 다른 곡을 선택해 주세요.",
      );
    } finally {
      setLoading("");
      setPicking(false);
    }
  }

  return (
    <fieldset disabled={!!loading} className="min-w-0 space-y-3">
      <MusicRow english={en}>
        <button
          className={pick}
          aria-pressed={!music}
          onClick={() => {
            setError("");
            if (music) audition(undefined);
          }}
        >
          <LuVolumeX />
          {en ? "None" : "무음"}
        </button>
        <button
          className={pick}
          aria-busy={loading === "local"}
          aria-pressed={music?.id === "local"}
          onClick={() => {
            audio();
            input.current?.click();
          }}
        >
          {icon("local")}
          {en ? "My audio" : "내 음악"}
        </button>
        <input
          hidden
          ref={input}
          type="file"
          accept="audio/*,.m4a,.mp3,.wav"
          onChange={(e) => {
            const file = e.currentTarget.files?.[0];
            e.currentTarget.value = "";
            if (file) void load("local", file.name, file);
          }}
        />
        {[...tracks]
          .sort(([a], [b]) => Number(b === recommended[draft.style]) - Number(a === recommended[draft.style]))
          .map(([id, ko, eng]) => (
            <button
              key={id}
              className={pick}
              aria-busy={loading === id}
              aria-pressed={music?.id === id}
              onClick={() => void load(id, en ? eng : ko)}
            >
              {icon(id)}
              {en ? eng : ko}
              {id === recommended[draft.style] && (
                <span className="text-xs text-brand-600">{en ? "Suggested" : "추천"}</span>
              )}
            </button>
          ))}
      </MusicRow>
      {music && (
        <>
          <label className="flex items-center gap-3 text-sm">
            {en ? "Volume" : "음량"}
            <input
              className="h-9 min-w-0 flex-1 accent-brand-700"
              type="range"
              min="0"
              max="100"
              value={Math.round(music.volume * 100)}
              onChange={(e) => audition({ ...music, volume: +e.target.value / 100 })}
            />
            <span className="w-14 text-right tabular-nums">{Math.round(music.volume * 100)}%</span>
          </label>
          <label className="flex items-center gap-3 text-sm">
            {en ? "Start" : "시작점"}
            <input
              className="h-9 min-w-0 flex-1 accent-brand-700"
              type="range"
              min="0"
              max={max}
              step="0.1"
              value={start}
              disabled={!max}
              aria-valuetext={range}
              onChange={(e) => audition({ ...music, start: +e.target.value })}
            />
            <span className="w-14 text-right tabular-nums">
              {start.toFixed(1)}
              {en ? "s" : "초"}
            </span>
          </label>
        </>
      )}
      {error && <p role="alert" className="text-sm text-rose-600 dark:text-rose-300">{error}</p>}
      <div className="text-xs text-slate-500 dark:text-slate-300">
        {music ? (
          <>
            <p className="flex flex-wrap justify-between gap-x-2 tabular-nums">
              <span>{range}</span>
              <span>{en ? "Track" : "곡 길이"} {seconds(length)}</span>
            </p>
            {music.id === "local" && <p className="truncate">{music.name}</p>}
          </>
        ) : (
          en ? "Tap a track to preview or import audio (5 min, 20 MB max)." : "곡을 눌러 미리 들어보세요. 내 음악은 5분, 20MB까지 가능해요."
        )}
      </div>
    </fieldset>
  );
}
