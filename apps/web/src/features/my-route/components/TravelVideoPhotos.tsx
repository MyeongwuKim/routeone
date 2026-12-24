import { useLayoutEffect, useRef, useState } from "react";
import { LuArrowLeft, LuArrowRight, LuImages, LuPlus, LuTrash2 } from "react-icons/lu";
import { nativeBridge } from "@/native-bridge";
import type { TravelVideoDraft, TravelVideoPhoto } from "../models/travelVideo";
import { prepareTravelCardAlbumPhoto } from "../services/travelCardRenderer";
import { resolveRoutePosterPhotoSource } from "../routeCompletionPoster";
import { useTravelCardPhotoDrag } from "../hooks/useTravelCardPhotoDrag";
import { moveTravelCardPhoto } from "../utils/travelCardPhotoOrder";
import CardSelectionCheck from "./CardSelectionCheck";

type Props = {
  draft: TravelVideoDraft;
  change: (photos: TravelVideoPhoto[]) => void;
  picking: boolean;
  setPicking: (value: boolean) => void;
};

/** 방문 사진과 앨범 사진을 같은 순서로 편집한다. 원본 인증 사진과 공개 설정은 변경하지 않는다. */
export default function TravelVideoPhotos({ draft, change, picking, setPicking }: Props) {
  const { photos, candidates, english } = draft;
  const [selected, setSelected] = useState("");
  const [error, setError] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const replacement = useRef<TravelVideoPhoto | undefined>(undefined);
  const mounted = useRef(false);
  useLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const active = photos.find((photo) => photo.id === selected) ?? photos[0];
  const index = photos.indexOf(active);
  function move(id: string, to: number) {
    setSelected(id);
    change(moveTravelCardPhoto(photos, id, to));
  }
  const drag = useTravelCardPhotoDrag(photos.length, picking, move, setSelected);

  function include(photo: TravelVideoPhoto, replace?: TravelVideoPhoto) {
    setSelected(photo.id);
    change(replace ? photos.map((item) => (item.id === replace.id ? photo : item)) : [...photos, photo]);
  }

  async function consume(request: Promise<string | undefined | null>) {
    setPicking(true);
    setError(false);
    try {
      const data = await request;
      if (!mounted.current || !data) return;
      const src = await prepareTravelCardAlbumPhoto(data);
      if (!mounted.current) return;
      const original = replacement.current;
      const place = original ?? (draft.scope === "day" ? draft.stops[0] : undefined);
      include(
        {
          id: crypto.randomUUID(),
          stopId: original?.stopId,
          label: original?.label ?? (english ? "Album photo" : "앨범 사진"),
          region: place?.region ?? "",
          date: place?.date ?? "",
          src,
        },
        original,
      );
    } catch (reason) {
      if (mounted.current && !(reason instanceof DOMException && reason.name === "AbortError")) setError(true);
    } finally {
      if (mounted.current) setPicking(false);
    }
  }

  function pick(photo?: TravelVideoPhoto) {
    replacement.current = photo;
    const request = nativeBridge.media.takeVisitPhoto("library");
    if (request) void consume(request.then((result) => result.dataUrl));
    else file.current?.click();
  }

  const action =
    "inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-xl text-sm font-bold disabled:opacity-30";
  const ids = new Set(photos.map((photo) => photo.id));
  return (
    <fieldset disabled={picking} className="min-w-0 space-y-2">
      <input
        hidden
        ref={file}
        type="file"
        accept="image/*"
        onChange={(e) => {
          const item = e.target.files?.[0];
          e.target.value = "";
          if (!item) return;
          void consume(
            new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(String(reader.result));
              reader.onerror = () => reject(reader.error);
              reader.readAsDataURL(item);
            }),
          );
        }}
      />
      <div className="flex items-center justify-between text-sm font-semibold">
        <span>
          {english ? "Selected" : "선택한 사진"} {photos.length}/8
        </span>
        {photos.length < 8 && (
          <button className={action} onClick={() => pick()}>
            <LuPlus />
            {english ? "Add photo" : "사진 추가"}
          </button>
        )}
      </div>
      <div className="flex gap-1">
        {photos.map((photo, i) => (
          <button
            key={photo.id}
            {...drag(photo.id, i)}
            aria-pressed={active === photo}
            aria-label={`${english ? "Photo" : "사진"} ${i + 1} · ${photo.label}`}
            className="relative h-14 min-w-0 max-w-20 flex-1 touch-pan-y overflow-hidden rounded-lg motion-safe:data-[shifting]:transition-transform"
          >
            <img
              alt=""
              draggable={false}
              className="size-full object-cover"
              src={resolveRoutePosterPhotoSource(photo.src)}
            />
            {active === photo && <CardSelectionCheck />}
          </button>
        ))}
      </div>
      {active && (
        <div className="flex gap-1">
          <button
            className={action}
            disabled={index === 0}
            aria-label={english ? "Move earlier" : "앞으로 이동"}
            onClick={() => move(active.id, index - 1)}
          >
            <LuArrowLeft />
          </button>
          <button
            className={action}
            disabled={index === photos.length - 1}
            aria-label={english ? "Move later" : "뒤로 이동"}
            onClick={() => move(active.id, index + 1)}
          >
            <LuArrowRight />
          </button>
          <button className={action + " flex-1 bg-brand-50 dark:bg-white/10"} onClick={() => pick(active)}>
            <LuImages />
            {english ? "Replace" : "앨범에서 교체"}
          </button>
          <button
            className={action}
            aria-label={english ? "Remove" : "사진 빼기"}
            onClick={() => change(photos.filter((p) => p !== active))}
          >
            <LuTrash2 />
          </button>
        </div>
      )}
      {error && <p role="alert">{english ? "Couldn’t read the photo." : "사진을 불러오지 못했어요."}</p>}
      {!!candidates.length && (
        <>
          <p className="text-sm font-semibold">
            {photos.length === 8
              ? english
                ? "Replace the selected photo"
                : "선택한 사진 교체"
              : english
                ? "Trip photos"
                : "여행 사진"}
          </p>
          <div className="grid grid-cols-4 gap-2">
            {candidates.map((photo) => (
              <button
                key={photo.id}
                disabled={ids.has(photo.id)}
                aria-label={photo.label}
                className="relative aspect-square overflow-hidden rounded-xl"
                onClick={() => include(photo, photos.length === 8 ? active : undefined)}
              >
                <img
                  loading="lazy"
                  className="size-full object-cover"
                  alt=""
                  src={resolveRoutePosterPhotoSource(photo.src)}
                />
                {ids.has(photo.id) && <CardSelectionCheck />}
              </button>
            ))}
          </div>
        </>
      )}
    </fieldset>
  );
}
