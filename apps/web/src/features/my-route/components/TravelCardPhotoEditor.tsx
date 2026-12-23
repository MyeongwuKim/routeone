import CardSelectionCheck from "./CardSelectionCheck";
import { useRef, useState } from "react";
import { LuArrowLeft, LuArrowRight, LuImagePlus, LuImages, LuMoveHorizontal, LuTrash2 } from "react-icons/lu";
import { useAppLanguageStore } from "@/stores/appLanguageStore";
import { useTravelCardPhotoDrag } from "../hooks/useTravelCardPhotoDrag";
import { moveTravelCardPhoto } from "../utils/travelCardPhotoOrder";
import type { useTravelCardEditor } from "../hooks/useTravelCardEditor";
import { getTravelCardPhotoFrames, getTravelCardRecordOptions } from "../services/travelCardRenderer";
import { resolveRoutePosterPhotoSource } from "../routeCompletionPoster";
import TravelCardPhotoCrop from "./TravelCardPhotoCrop";

type PhotoController = Pick<ReturnType<typeof useTravelCardEditor>, "session" | "draft" | "image" | "text" | "edit" | "selectPhoto" | "pickAlbum" | "readAlbum" | "isPicking" | "exporting" | "retry">;
const actionClass = "inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-bold text-brand-800 motion-safe:transition-[background-color,color,scale] hover:bg-brand-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 disabled:opacity-40 dark:text-brand-100 dark:hover:bg-white/10";

/** 선택 사진의 순서·대표·앨범 선택을 담당하고 구도 조작은 사진별 편집기에 맡긴다. 실제 편집본은 상위 세션에만 둔다. */
export default function TravelCardPhotoEditor({ controller }: { controller: PhotoController }) {
  const { session, draft, image, text, edit, selectPhoto, pickAlbum, readAlbum, isPicking, exporting, retry } = controller;
  // 사진이 교체돼 ID가 바뀌어도 선택한 칸에서 바로 구도를 조정한다.
  const [slot, setSlot] = useState(0);
  const fileInput = useRef<HTMLInputElement>(null);
  const replacementId = useRef<string | undefined>(undefined);
  const busy = isPicking || Boolean(exporting);
  const language = useAppLanguageStore(state => state.language);
  const thumbnailProps = useTravelCardPhotoDrag(draft?.photos.length ?? 0, busy, movePhoto, id => {
    setSlot(Math.max(0, draft?.photos.findIndex(photo => photo.id === id) ?? 0));
  });
  if (!draft) return null;
  const activeIndex = Math.max(0, Math.min(slot, draft.photos.length - 1));
  const active = draft.photos[activeIndex];
  const selectedIds = new Set(draft.photos.map(photo => photo.id));
  const failedIds = new Set([...(session?.initialMissingPhotoIds ?? []), ...(image?.missingPhotoIds ?? [])]);
  // 최근 생성에 성공한 사진은 초기 조회 실패 목록에 있어도 정상적으로 선택·표시한다.
  image?.photoIds.forEach(id => failedIds.delete(id));
  const renderedHeroId = image?.photoIds[0] ?? draft.photos[0]?.id;
  const frameIds = image?.photoIds.length ? image.photoIds : draft.photos.map(photo => photo.id);
  const { showPlaces, showRoute } = getTravelCardRecordOptions(draft);
  const frame = getTravelCardPhotoFrames(frameIds.length, draft.style, showPlaces, showRoute)[Math.max(0, frameIds.indexOf(active?.id))];

  function chooseAlbum(replaceId?: string) {
    replacementId.current = replaceId;
    if (!pickAlbum(replaceId)) fileInput.current?.click();
  }

  /** 순서 버튼과 드롭 모두 이동한 사진을 계속 편집한다. */
  function movePhoto(id: string, target: number) {
    setSlot(target);
    edit(current => ({ ...current, photos: moveTravelCardPhoto(current.photos, id, target) }));
  }

  return <section className="space-y-2 bg-paper dark:bg-transparent" aria-labelledby="travel-card-photos-label">
    <div className="flex flex-wrap items-center justify-between gap-x-2">
      <h3 id="travel-card-photos-label" tabIndex={-1} className="text-sm font-bold">{text.photos} <span className="ml-1 text-xs font-semibold text-brand-800 dark:text-brand-200">{draft.photos.length}/4</span></h3>
      {draft.photos.length > 1 && <span className="inline-flex items-center gap-1 text-xs text-slate-600 dark:text-slate-300">
        <LuMoveHorizontal aria-hidden="true" />{language === "en" ? "Drag to reorder" : "끌어서 순서 변경"}
      </span>}
      <p className="sr-only" id="travel-card-photos-hint">{text.photosHint}</p>
    </div>

    <div className="grid grid-cols-4 gap-2 py-1">
      {draft.photos.map((photo, index) => <button key={photo.id} type="button" {...thumbnailProps(photo.id, index)} disabled={busy}
        aria-describedby="travel-card-photos-hint"
        aria-label={`${failedIds.has(photo.id) ? text.unavailable : photo.id === renderedHeroId ? text.hero : `${text.photo} ${index + 1}`}: ${photo.label}`} aria-pressed={active?.id === photo.id}
        className={`relative h-14 min-w-0 touch-pan-y select-none overflow-hidden rounded-xl bg-brand-50 enabled:cursor-grab motion-safe:data-[shifting]:transition-transform data-[dragging]:cursor-grabbing data-[dragging]:shadow-lg dark:bg-white/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 ${active?.id === photo.id ? "bg-brand-100 dark:bg-brand-800" : "opacity-90 data-[dragging]:opacity-100"}`}>
        {failedIds.has(photo.id) ? <LuImages aria-hidden="true" className="mx-auto text-2xl text-brand-700" /> : <img src={resolveRoutePosterPhotoSource(photo.url)} alt="" draggable={false} className="pointer-events-none size-full object-cover" style={{ objectPosition: `${photo.focal.x * 100}% ${photo.focal.y * 100}%` }} />}
        {active?.id === photo.id && <CardSelectionCheck />}
        <span className="pointer-events-none absolute bottom-1 left-1 rounded-md bg-brand-800 px-1.5 py-0.5 text-[10px] font-bold text-white">{failedIds.has(photo.id) ? text.unavailable : photo.id === renderedHeroId ? text.hero : index + 1}</span>
      </button>)}
      {draft.photos.length < 4 ? <button type="button" onClick={() => chooseAlbum()} disabled={busy}
        className="flex h-14 min-w-0 flex-col items-center justify-center gap-1 rounded-xl bg-brand-50 px-1 text-xs font-bold text-brand-800 focus-visible:outline-2 focus-visible:outline-brand-600 disabled:opacity-40 dark:bg-white/5 dark:text-brand-100" aria-label={text.album}>
        <LuImagePlus aria-hidden="true" className="text-xl" /><span className="sr-only">{text.album}</span>
      </button> : null}
    </div>

    {active ? <div className="space-y-1">
      <div className="flex items-center justify-between gap-1 text-lg">
        <button type="button" className={actionClass} disabled={busy || activeIndex === 0} onClick={() => movePhoto(active.id, activeIndex - 1)} aria-label={text.previous} title={text.previous}><LuArrowLeft size={18} aria-hidden="true" /></button>
        <button type="button" className={actionClass} disabled={busy || activeIndex === draft.photos.length - 1} onClick={() => movePhoto(active.id, activeIndex + 1)} aria-label={text.next} title={text.next}><LuArrowRight size={18} aria-hidden="true" /></button>
        <button type="button" disabled={busy} className={`${actionClass} flex-1 bg-brand-50 dark:bg-white/5`} onClick={() => chooseAlbum(active.id)}><LuImages size={16} aria-hidden="true" />{text.replace}</button>
        <button type="button" className={actionClass} disabled={busy} onClick={() => edit(current => ({ ...current, photos: current.photos.filter(photo => photo.id !== active.id) }))} aria-label={text.remove} title={text.remove}><LuTrash2 size={18} aria-hidden="true" /></button>
      </div>
      {frame && !failedIds.has(active.id) ? <TravelCardPhotoCrop key={active.id} photo={active} frame={frame} disabled={busy} text={text}
        onChange={crop => edit(current => ({ ...current, photos: current.photos.map(photo => photo.id === active.id ? { ...photo, ...crop } : photo) }))} /> : null}
    </div> : null}

    {draft.candidates.length ? <div className="border-t border-brand-100 pt-3 dark:border-white/10">
      <h4 className="mb-3 text-sm font-bold">{text.existing}</h4>
      {session?.initialMissingPhotoIds.some(id => failedIds.has(id)) ? <p className="mb-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">{text.initialMissing}</p> : null}
      <div className="grid grid-cols-4 gap-2">
        {draft.candidates.map(photo => <button key={photo.id} type="button" disabled={busy || (selectedIds.has(photo.id) && !failedIds.has(photo.id))}
          onClick={() => selectedIds.has(photo.id) ? retry() : selectPhoto({ ...photo, focal: { x: 0.5, y: 0.5 } }, draft.photos.length >= 4 ? active?.id : undefined)}
          aria-label={`${photo.label}${failedIds.has(photo.id) ? ` · ${text.unavailable} · ${text.retry}` : selectedIds.has(photo.id) ? ` · ${text.selected}` : ""}`} aria-pressed={selectedIds.has(photo.id)}
          className="relative aspect-square overflow-hidden rounded-xl bg-brand-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 disabled:opacity-45">
          {failedIds.has(photo.id) ? <LuImages aria-hidden="true" className="mx-auto text-2xl text-brand-700" /> : <img src={resolveRoutePosterPhotoSource(photo.url)} alt="" loading="lazy" className="size-full object-cover" />}
          {selectedIds.has(photo.id) || failedIds.has(photo.id) ? <span className="absolute inset-x-0 bottom-0 bg-brand-800 py-1 text-[10px] font-bold text-white">{failedIds.has(photo.id) ? text.unavailable : text.selected}</span> : null}
        </button>)}
      </div>
    </div> : null}
    <input ref={fileInput} type="file" accept="image/*" className="hidden" onChange={event => {
      const file = event.currentTarget.files?.[0]; event.currentTarget.value = "";
      if (file) readAlbum(file, replacementId.current);
    }} />
  </section>;
}
