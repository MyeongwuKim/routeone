import TravelMusicPanel from "./TravelMusicPanel";
import { useEffect, useRef, useState } from "react";
import SettingsSwitch from "@/components/settings/SettingsSwitch";
import { togglePlacePhotos, type TravelVideoDraft, type TravelVideoStyle } from "../models/travelVideo";
import { drawTravelVideo } from "../services/travelVideoRenderer";
import CardSelectionCheck from "./CardSelectionCheck";
import TravelVideoPhotos from "./TravelVideoPhotos";

const styles = { replay: "Replay", magazine: "Magazine", cinematic: "Cinematic", diary: "Film Diary" };
const frames = { replay: 2.3, magazine: 2.36, cinematic: 2.1, diary: 2.6 };
const tabs = ["style", "photo", "text", "music", "scenes"] as const;

type Props = {
  audio: () => AudioContext;
  duration: number;
  draft: TravelVideoDraft;
  images?: ReadonlyMap<string, HTMLImageElement>;
  edit: (changes: Partial<TravelVideoDraft>) => void;
  picking: boolean;
  setPicking: (value: boolean) => void;
  busy: boolean;
  playing: boolean;
  audition: (music: TravelVideoDraft["music"], replay?: boolean) => void;
  cancelPreview: () => void;
};

/** 썸네일은 실제 여행의 첫 장면을 한 번만 그린다. 선택한 스타일만 위에서 재생한다. */
function StyleSample({
  draft,
  style,
  images,
}: Pick<Props, "draft" | "images"> & { style: TravelVideoStyle }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx || !images) return;
    drawTravelVideo(ctx, { ...draft, style }, images, frames[style], 25);
  }, [draft, images, style]);
  return <canvas ref={canvas} width="180" height="320" className="size-full object-cover" aria-hidden />;
}

export default function TravelVideoTools({
  audio,
  duration,
  draft,
  edit,
  images,
  picking,
  setPicking,
  playing,
  audition,
  cancelPreview,
  busy,
}: Props) {
  const { english } = draft;
  const filled = draft.photos.some((photo) => photo.representative);
  const [tab, setTab] = useState<(typeof tabs)[number]>("style");
  const labels = english
    ? ["Style", "Photos", "Text", "Music", "Scenes"]
    : ["스타일", "사진", "문구", "음악", "장면"];
  const switches = [
    ["showMap", english ? "Map" : "지도"],
    ["showPlaces", english ? "Place names" : "방문 장소"],
    ["showStats", english ? "Trip statistics" : "여행 통계"],
  ] as const;
  return (
    <fieldset
      disabled={busy}
      className="video-tools min-h-0 min-w-0"
      data-place-photos={draft.placePhotos.length > 0 || undefined}
    >
      <div className="relative grid shrink-0 grid-cols-5">
        {tabs.map((id, i) => (
          <button
            key={id}
            disabled={picking}
            aria-pressed={id === tab}
            onClick={() => {
              if (tab === "music" && id !== tab) cancelPreview();
              setTab(id);
            }}
            className="min-h-11 text-sm font-bold text-slate-500 aria-pressed:text-brand-800 dark:text-slate-400 dark:aria-pressed:text-brand-100"
          >
            {labels[i]}
          </button>
        ))}
        <span
          className="segment-indicator absolute bottom-0 left-0 h-0.5 w-1/5 bg-brand-800 dark:bg-brand-200"
          style={{ transform: `translateX(${tabs.indexOf(tab) * 100}%)` }}
        />
      </div>
      <div key={tab} className="min-h-0 flex-1 overflow-auto overscroll-contain px-4 py-3">
        {tab === "music" && <TravelMusicPanel {...{ audio, duration, draft, audition, playing, setPicking }} />}
        {tab === "style" && (
          <div className="grid grid-cols-4 gap-2">
            {(Object.keys(styles) as TravelVideoStyle[]).map((style) => (
              <button
                key={style}
                aria-pressed={draft.style === style}
                className="video-sample min-w-0 text-xs font-semibold text-slate-600 aria-pressed:text-brand-800 dark:text-slate-300 dark:aria-pressed:text-brand-100"
                onClick={() => {
                  if (draft.style !== style) edit({ style });
                }}
              >
                <span className="relative mb-2 block overflow-hidden rounded-xl bg-brand-50 dark:bg-white/10">
                  <StyleSample draft={draft} style={style} images={images} />
                  {draft.style === style && <CardSelectionCheck />}
                </span>
                {styles[style]}
              </button>
            ))}
          </div>
        )}
        {tab === "photo" && (
          <>
            {draft.placePhotos.length > 0 &&
              (filled || togglePlacePhotos(draft).length > draft.photos.length) && (
                <button
                  type="button"
                  role="switch"
                  aria-checked={filled}
                  className="flex min-h-12 w-full items-center justify-between text-sm font-bold"
                  onClick={() => edit({ photos: togglePlacePhotos(draft) })}
                >
                  {english ? "Fill gaps with place photos" : "장소 대표 사진으로 채우기"}
                  <SettingsSwitch checked={filled} />
                </button>
              )}
            <TravelVideoPhotos
              draft={draft}
              picking={picking}
              setPicking={setPicking}
              change={(photos) => edit({ photos })}
            />
          </>
        )}
        {tab === "text" &&
          (["title", "caption"] as const).map((key) => (
            <label key={key} className="mb-3 block text-sm font-bold">
              {key === "title"
                ? english
                  ? "Title"
                  : "영상 제목"
                : english
                  ? "Caption (optional)"
                  : "한 줄 기록 (선택)"}
              <input
                maxLength={key === "title" ? 38 : 64}
                value={draft[key]}
                required={key === "title"}
                onChange={(e) => edit({ [key]: e.target.value })}
                className="mt-1 block min-h-11 w-full rounded-xl bg-brand-50 px-3 text-base font-normal dark:bg-white/10"
              />
            </label>
          ))}
        {tab === "scenes" &&
          switches.map(([key, label]) => (
            <button
              key={key}
              role="switch"
              aria-checked={draft[key]}
              className="flex min-h-12 w-full items-center justify-between text-sm font-bold"
              onClick={() => edit({ [key]: !draft[key] })}
            >
              {label}
              <SettingsSwitch checked={draft[key]} />
            </button>
          ))}
      </div>
    </fieldset>
  );
}
