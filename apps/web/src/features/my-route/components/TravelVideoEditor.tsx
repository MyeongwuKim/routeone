import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { isNativeRuntime } from "@/native-bridge/runtime";
import { createPortal } from "react-dom";
import { LuChevronLeft, LuDownload, LuShare2, LuX } from "react-icons/lu";
import type { MyRoute } from "../types";
import {
  createTravelVideoDraft,
  getTravelVideoDays,
  type TravelVideoDraft,
  type TravelVideoScope,
} from "../models/travelVideo";
import { travelVideoPlaybackDuration } from "../services/travelVideoRenderer";
import { useCardEditorDialog } from "../hooks/useCardEditorDialog";
import { useTravelVideoAssets } from "../hooks/useTravelVideoAssets";
import { useTravelVideoOutput } from "../hooks/useTravelVideoOutput";
import CardDiscardDialog from "./CardDiscardDialog";
import TravelVideoPlayer from "./TravelVideoPlayer";
import TravelVideoTools from "./TravelVideoTools";

type Props = {
  routes: MyRoute[];
  scope: TravelVideoScope;
  english: boolean;
  onClose: () => void;
  onBack: () => void;
};

const action =
  "flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-brand-800 px-3 text-sm font-bold text-white disabled:opacity-45 dark:bg-brand-600";
const secondary =
  "flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-brand-100 px-3 text-sm font-bold text-brand-800 disabled:opacity-45 dark:bg-slate-800 dark:text-brand-100";

/** DAY를 전환해도 직전 편집을 유지한다. 편집본은 이 창을 닫으면 모두 폐기한다. */
export default function TravelVideoEditor({ routes, scope, english, onClose, onBack }: Props) {
  // 사용자 입력에서 오디오를 활성화하고 일차를 바꿔도 같은 재생 장치를 사용한다.
  const context = useRef<AudioContext | null>(null);
  const audio = useCallback(() => {
    const value = (context.current ??= new AudioContext());
    if (value.state !== "running") void value.resume().catch(() => {});
    return value;
  }, []);
  useEffect(
    () => () => {
      void context.current?.close();
      context.current = null;
    },
    [],
  );
  const [current, setCurrent] = useState(scope);
  const [edits, setEdits] = useState(new Map<number, TravelVideoDraft>());
  const key = "route" in current ? (current.dayIndex ?? 0) : 0;
  const days = useMemo(
    () => ("route" in scope && routes[0] ? getTravelVideoDays(routes[0]) : []),
    [scope, routes],
  );
  const initial = useMemo(() => {
    try {
      return createTravelVideoDraft(routes, current, english);
    } catch {
      return null;
    }
  }, [routes, current, english]);
  const draft = edits.get(key) ?? initial;
  const [picking, setPicking] = useState(false);
  const assets = useTravelVideoAssets(draft?.photos ?? emptyPhotos);
  // 로드할 수 없는 대표 사진은 편집과 저장에서 같이 제외한다. 개인 사진은 재시도를 제공한다.
  const playable = useMemo(() => {
    if (!draft || !assets.images) return draft;
    const photos = draft.photos.filter((p) => !p.representative || assets.images?.has(p.id));
    return photos.length === draft.photos.length ? draft : { ...draft, photos };
  }, [draft, assets.images]);
  const duration = useMemo(() => (playable ? travelVideoPlaybackDuration(playable) : 0), [playable]);
  const pending = useRef(onBack);
  const { dialog, confirm } = useCardEditorDialog(() => leave(onBack));
  const title = english ? "Travel video" : "여행 영상";
  const close = english ? "Close" : "닫기";
  const images = assets.images;
  const [busy, setBusy] = useState(false);
  function leave(next: () => void) {
    pending.current = next;
    if (edits.size || busy) confirm.current?.showModal();
    else next();
  }
  return createPortal(
    <dialog
      ref={dialog}
      aria-label={title}
      onCancel={(e) => {
        // 파일 선택창을 취소해도 편집기와 미리듣기는 유지한다.
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        leave(onBack);
      }}
      className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none overflow-hidden bg-paper p-0 text-brand-900 dark:bg-slate-950 dark:text-brand-50"
    >
      <div className="flex h-full min-h-0 flex-col pt-[var(--app-safe-area-top)]">
        <header className="flex shrink-0 items-center justify-between px-2">
          <button
            className="grid size-11 place-items-center"
            aria-label={english ? "Back" : "뒤로"}
            onClick={() => leave(onBack)}
          >
            <LuChevronLeft size={22} />
          </button>
          <h2 className="font-bold">
            {title}{" "}
            <span className="ml-1 text-sm font-normal text-slate-500 dark:text-slate-300">
              {duration}
              {english ? "s" : "초"}
            </span>
          </h2>
          <button
            className="grid size-11 place-items-center"
            aria-label={close}
            onClick={() => leave(onClose)}
          >
            <LuX size={22} />
          </button>
        </header>
        {"route" in scope && days.length > 0 && (
          <div className="mx-auto flex max-w-full shrink-0 gap-1 overflow-auto px-3 pb-2">
            {[0, ...days].map((day) => (
              <button
                key={day}
                disabled={busy || picking}
                aria-pressed={key === day}
                ref={
                  key === day
                    ? (el) => {
                        el?.scrollIntoView({ block: "nearest", inline: "nearest" });
                      }
                    : undefined
                }
                className="min-h-10 shrink-0 rounded-full bg-brand-50 px-4 text-sm font-semibold aria-pressed:bg-brand-800 aria-pressed:text-white dark:bg-white/10 dark:aria-pressed:bg-brand-600"
                onClick={() => {
                  if (key !== day)
                    setCurrent({
                      type: day ? "day" : "trip",
                      route: scope.route,
                      dayIndex: day || undefined,
                    });
                }}
              >
                {day ? "DAY " + day : english ? "Entire trip" : "여행 전체"}
              </button>
            ))}
          </div>
        )}
        {playable ? (
          <VideoSession
            key={key}
            draft={playable}
            audio={audio}
            duration={duration}
            images={images}
            retry={assets.retry}
            picking={picking}
            setPicking={setPicking}
            setBusy={setBusy}
            edit={(changes) => setEdits((prev) => new Map(prev).set(key, { ...playable, ...changes }))}
          />
        ) : (
          <p role="alert" className="m-auto">
            {english ? "No visits for this selection." : "선택한 일정에 방문 기록이 없어요."}
          </p>
        )}
      </div>
      <CardDiscardDialog
        dialog={confirm}
        onDiscard={() => pending.current()}
        heading={english ? "Leave the video editor?" : "영상 편집을 그만할까요?"}
      />
    </dialog>,
    document.body,
  );
}

const emptyPhotos: TravelVideoDraft["photos"] = [];

type SessionProps = {
  audio: () => AudioContext;
  draft: TravelVideoDraft;
  duration: number;
  images?: ReadonlyMap<string, HTMLImageElement>;
  edit: (changes: Partial<TravelVideoDraft>) => void;
  retry: () => void;
  setBusy: (value: boolean) => void;
  picking: boolean;
  setPicking: (value: boolean) => void;
};

/** 편집을 다시 시작하면 이전 파일은 내려받을 수 없다. */
function VideoSession({
  audio,
  draft,
  duration,
  images,
  retry,
  edit,
  setBusy,
  picking,
  setPicking,
}: SessionProps) {
  // 미리듣기 중에도 저장용 초안과 기존 출력 파일은 적용 전까지 그대로 둔다.
  const [preview, setPreview] = useState<Pick<TravelVideoDraft, "music"> | null>(null);
  const [playback, restart] = useState(0);
  const [playing, setPlaying] = useState(
    () => !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const shown = useMemo(() => preview ? { ...draft, ...preview } : draft, [draft, preview]);
  function audition(music: TravelVideoDraft["music"], replay = false) {
    setPreview({ music });
    if (replay) {
      restart(value => value + 1);
      setPlaying(true);
    }
  }
  const output = useTravelVideoOutput(draft, images, duration);
  const { busy, progress, file, message } = output;
  const en = draft.english;
  const failed = images && draft.photos.some((photo) => !images.has(photo.id));
  const missingTitle = !draft.title.trim();
  function change(changes: Partial<TravelVideoDraft>) {
    output.reset();
    edit(changes);
  }
  function generate() {
    setBusy(true);
    void output.generate().finally(() => setBusy(false));
  }
  function send(mode: "save" | "share") {
    if (picking) return;
    setBusy(true);
    void output.send(mode).finally(() => setBusy(false));
  }
  return (
    <>
      <main className="video-layout">
        <div className="flex min-h-0 min-w-0 flex-col bg-brand-50 pt-2 dark:bg-white/5">
          {images ? (
            <TravelVideoPlayer
              key={draft.style + playback}
              audio={audio}
              draft={shown}
              previewing={!!preview}
              playing={playing}
              setPlaying={setPlaying}
              duration={duration}
              images={images}
              busy={busy}
            />
          ) : (
            <p role="status" className="m-auto text-sm font-semibold">
              {en ? "Loading photos…" : "사진을 불러오는 중이에요."}
            </p>
          )}
        </div>
        <TravelVideoTools
          {...{ audio, duration, images, picking, setPicking, busy, playing, audition }}
          draft={shown}
          cancelPreview={() => setPreview(null)}
          edit={change}
        />
      </main>
      <footer className="shrink-0 px-4 pb-[max(0.75rem,var(--app-safe-area-bottom))] pt-1">
        <div className="mx-auto max-w-lg">
          {failed && (
            <button type="button" className="min-h-11 w-full text-sm font-semibold" onClick={retry}>
              {en ? "Some photos didn’t load. Retry" : "불러오지 못한 사진이 있어요. 다시 시도"}
            </button>
          )}
          {(message || missingTitle) && (
            <p role="status" className="pb-2 text-center text-sm">
              {missingTitle ? (en ? "Enter a title." : "제목을 입력해 주세요.") : message}
            </p>
          )}
          {preview ? (
            <div className="flex gap-2">
              <button disabled={picking} className={secondary} onClick={() => setPreview(null)}>
                {en ? "Cancel" : "취소"}
              </button>
              <button
                disabled={picking}
                className={action}
                onClick={() => {
                  change(preview);
                  setPreview(null);
                }}
              >
                {en ? "Apply music" : "음악 적용"}
              </button>
            </div>
          ) : progress !== undefined ? (
            <div className="flex min-h-12 items-center gap-4">
              <div className="flex-1">
                <p className="mb-1 text-sm font-semibold">
                  {en ? "Creating video" : "영상 만드는 중"} · {progress}%
                </p>
                <div
                  className="h-1.5 overflow-hidden rounded-full bg-brand-100"
                  role="progressbar"
                  aria-valuenow={progress}
                  aria-label={en ? "Video" : "영상"}
                >
                  <div
                    className="h-full origin-left bg-brand-700 motion-safe:transition-transform"
                    style={{ transform: `scaleX(${progress / 100})` }}
                  />
                </div>
              </div>
              <button className="min-h-11 px-2 font-bold" onClick={output.cancel}>
                {en ? "Cancel" : "취소"}
              </button>
            </div>
          ) : file && isNativeRuntime() ? (
            <button disabled={busy || picking} className={action + " w-full"} onClick={() => send("share")}>
              <LuShare2 />
              {en ? "Save or share" : "저장 및 공유"}
            </button>
          ) : file ? (
            <div className="flex gap-2">
              <button disabled={busy || picking} className={secondary} onClick={() => send("save")}>
                <LuDownload />
                {file.type === "video/mp4" ? "MP4" : "WebM"} {en ? "Save" : "저장"}
              </button>
              <button disabled={busy || picking} className={action} onClick={() => send("share")}>
                <LuShare2 />
                {en ? "Share" : "공유하기"}
              </button>
            </div>
          ) : (
            <button
              className={action + " w-full"}
              disabled={!images || failed || missingTitle || picking}
              onClick={generate}
            >
              {en ? "Create video" : "영상 만들기"}
            </button>
          )}
        </div>
      </footer>
    </>
  );
}
