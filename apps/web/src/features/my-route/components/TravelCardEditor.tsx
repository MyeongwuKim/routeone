import TopToast from "@/components/feedback/TopToast";
import CardDiscardDialog from "./CardDiscardDialog";
import { useCardEditorDialog } from "../hooks/useCardEditorDialog";
import { useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { LuChevronDown, LuChevronUp, LuDownload, LuImageOff, LuImages, LuLoader, LuShare2, LuX } from "react-icons/lu";
import TravelCardAppearance from "./TravelCardAppearance";
import "./travelCardEditor.css";
import type { useTravelCardEditor } from "../hooks/useTravelCardEditor";
import { getTravelCardPhotoFrames } from "../services/travelCardRenderer";
import { TravelCardPages, TravelCardRange, TravelCardRecords } from "./TravelCardRange";
import TravelCardPhotoEditor from "./TravelCardPhotoEditor";

type Props = { controller: ReturnType<typeof useTravelCardEditor> };

/** 완성 카드와 같은 비율과 사진 배치를 사용해 준비 중에도 미리보기 위치를 유지한다. */
function TravelCardPreviewLoading({ label, photoCount = 4 }: { label: string; photoCount?: number }) {
  return (
    <>
      <div aria-hidden="true" className="absolute inset-0">
        {getTravelCardPhotoFrames(photoCount).map(({ x, y, width, height }, index) => (
          <div
            key={x + ":" + y}
            className={`rounded-[5px] bg-[#e4ebe0] dark:bg-[#304b41] ${index === 0 ? "skeleton-shimmer" : ""}`}
            style={{
              left: `${x / 1080 * 100}%`, top: `${y / 1350 * 100}%`,
              width: `${width / 1080 * 100}%`, height: `${height / 1350 * 100}%`,
              position: "absolute",
            }}
          />
        ))}
      </div>
      <p role="status" className="absolute inset-x-[5%] top-[77%] text-sm font-semibold text-[#315449] dark:text-brand-100">
        {label}
      </p>
    </>
  );
}

/** 다녀온 루트의 대표 카드를 편집·확인하는 전용 화면이다. 세션이 닫히거나 계정이 바뀌면 즉시 제거한다. */
export default function TravelCardEditor(props: Props) {
  if (!props.controller.session) return null;
  return <TravelCardEditorDialog key={props.controller.session.id} {...props} />;
}

const panels = ["photo", "copy", "records", "style", "background"] as const;
type Panel = typeof panels[number];

function TravelCardEditorDialog({ controller }: Props) {
  const { session, draft, image, text, close, edit, setTitle, open, retry, exportImage, renderError, isPicking, isRendering, exporting } = controller;
  const titleId = useId();
  const errorTitleId = useId();
  const errorCaptionId = useId();

  const [panel, setPanel] = useState<Panel>("photo");
  const [expanded, setExpanded] = useState(false);
  const tools = useRef<HTMLDivElement>(null);
  const { dialog, confirm } = useCardEditorDialog(requestClose);

  function requestClose() {
    if (controller.hasChanges) confirm.current?.showModal();
    else close();
  }

  if (!session) return null;
  const titleError = image?.errors.title === "empty" ? text.titleEmpty : image?.errors.title === "long" ? text.titleLong : null;
  const captionError = image?.errors.caption ? text.captionLong : null;
  const canExport = Boolean(image?.dataUrl && !renderError && !isPicking && !exporting);
  const showPreviewLoading = !session.loadError && (!draft || isRendering);
  const buttonClass = "inline-flex min-h-12 min-w-0 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-2xl px-3 text-sm font-bold motion-safe:transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 disabled:opacity-45";

  const panelIndex = panels.indexOf(panel);
  const invalid = titleError || captionError;
  const error = renderError ? text.renderError : image?.errors.photos === "failed" || image?.missingPhotoIds.length ? text.missing : null;

  return createPortal(<dialog ref={dialog} aria-labelledby={titleId} aria-modal="true"
    onCancel={event => { event.preventDefault(); requestClose(); }}
    className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none overflow-hidden bg-paper p-0 text-brand-900 dark:bg-slate-950 dark:text-brand-100 backdrop:bg-slate-950/40">
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex shrink-0 items-center justify-between gap-3 px-5 pb-1 pt-[max(0.25rem,var(--app-safe-area-top))]">
        <h2 id={titleId} className="text-lg font-bold">{text.create}</h2>
        <TravelCardPages controller={controller} />
        <button type="button" onClick={() => requestClose()} aria-label={text.close}
          className="-mr-2 grid size-11 place-items-center rounded-full hover:bg-brand-50"><LuX aria-hidden size={22} /></button>
      </header>
      <TravelCardRange controller={controller} />

      <main className="travel-editor" data-expanded={expanded}>
        <div className="flex min-h-0 min-w-0 flex-col items-center justify-center gap-2 bg-brand-50 px-3 py-3 dark:bg-white/5">
          <div className="travel-card-stage">
            <div className="travel-card-paper" aria-busy={controller.isRendering}>
              {image?.dataUrl ? (
                <img src={image.dataUrl} alt={text.preview} className="size-full object-contain" />
              ) : controller.previousImage && showPreviewLoading ? (
                <img aria-hidden alt="" src={controller.previousImage} className="size-full object-contain" />
              ) : showPreviewLoading ? (
                <TravelCardPreviewLoading label={draft ? text.working : text.preparing} photoCount={draft?.photos.length} />
              ) : session.loadError ? (
                <div className="flex h-full flex-col items-center justify-center gap-1 px-2 text-center">
                  <LuImageOff aria-hidden="true" className="text-3xl text-brand-800 dark:text-brand-200" />
                  <p role="alert" className="text-sm font-bold">{text.loadError}</p>
                  <button type="button" className={`${buttonClass} flex-none bg-brand-800 text-white hover:bg-brand-700`} onClick={() => void open(session.route, session.dayIndex)}>{text.retry}</button>
                </div>
              ) : (
                <div className="flex h-full flex-col items-center justify-center gap-2 px-2 text-center text-[#46625a] dark:text-brand-100">
                  <LuImages aria-hidden="true" className="text-4xl" />
                  <p className="text-sm font-bold">{titleError ?? captionError ?? (renderError ? text.renderError : text.noPhotos)}</p>
                  {draft?.photos.length === 0 ? <p className="text-xs leading-relaxed">{text.noPhotosHint}</p> : null}
                </div>
              )}
            </div>
          </div>
          {error && <div className="flex items-center gap-2 text-xs text-rose-700 dark:text-rose-200" role="alert">
            <p>{error}</p>
            <button type="button" onClick={retry} className="min-h-11 shrink-0 font-bold underline underline-offset-4">{text.retry}</button>
          </div>}
          {invalid && panel !== "copy" && (
            <button className="min-h-11 text-sm font-semibold underline" onClick={() => setPanel("copy")}>{invalid}</button>
          )}
          {draft?.photos.length === 0 && !!draft.stops?.length && !draft.showPlaces && !draft.showRoute && (
            <button type="button" className="min-h-11 text-sm font-bold underline underline-offset-4" onClick={() => {
              edit(current => ({ ...current, showPlaces: true }));
              setPanel("records");
            }}>{text.usePlaces}</button>
          )}
        </div>

        {draft && <div className="travel-editor-tools">
          <div className="flex shrink-0 items-center border-b border-brand-800/10 px-3 dark:border-white/10">
            <div role="group" aria-label={text.title} className="relative grid flex-1 grid-cols-5">
              {panels.map(id => (
                <button key={id} type="button" aria-pressed={panel === id} aria-controls={titleId + "-tools"}
                  aria-label={id === "photo" ? text.editPhotos : text[id]}
                  className="min-h-12 text-xs font-semibold text-slate-500 aria-pressed:text-brand-800 dark:text-slate-400 dark:aria-pressed:text-brand-100"
                  onClick={() => {
                    setPanel(id);
                    if (id !== "photo") setExpanded(false);
                    tools.current?.scrollTo({ top: 0 });
                  }}>
                  {id === "background" ? text.backgroundTab : text[id]}
                </button>
              ))}
              <span aria-hidden className="segment-indicator absolute bottom-0 left-0 h-0.5 w-1/5 bg-brand-800 dark:bg-brand-200"
                style={{ transform: `translateX(${panelIndex * 100}%)` }} />
            </div>
            <button type="button" aria-label={expanded ? text.collapse : text.expand}
              aria-expanded={expanded} className="travel-tools-expand size-11 place-items-center"
              onClick={() => setExpanded(value => !value)}>
              {expanded ? <LuChevronDown /> : <LuChevronUp />}
            </button>
          </div>
          <div key={`${draft.dayIndex}-${draft.pageIndex}`} id={titleId + "-tools"} ref={tools} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-3">
            <div hidden={panel !== "photo"}>
              <TravelCardPhotoEditor controller={controller} />
            </div>
            {panel === "records" && <TravelCardRecords controller={controller} />}
            {panel === "copy" && (
            <div className="space-y-4">
              <label className="block text-sm font-bold" htmlFor={`${titleId}-input`}>{text.titleLabel}</label>
              <input id={`${titleId}-input`} type="text" value={draft.title} disabled={Boolean(exporting)} aria-invalid={Boolean(titleError)} aria-describedby={titleError ? errorTitleId : undefined}
                onChange={event => setTitle(event.target.value)}
                className="-mt-2 min-h-12 w-full min-w-0 rounded-xl border border-brand-200 bg-white px-3.5 text-base caret-brand-700 outline-none selection:bg-brand-100 focus:border-brand-600 focus:ring-2 focus:ring-brand-100 dark:border-brand-400/30 dark:bg-[#102a25] dark:focus:ring-brand-400/20" />
              {titleError ? <p id={errorTitleId} role="alert" className="text-xs font-semibold text-rose-700 dark:text-rose-200">{titleError}</p> : null}
              <label className="block text-sm font-bold" htmlFor={`${titleId}-caption`}>{text.captionLabel} <span className="ml-1 text-xs font-normal text-slate-500 dark:text-slate-300">{text.optional}</span></label>
              <input id={`${titleId}-caption`} type="text" value={draft.caption} placeholder={text.captionPlaceholder} disabled={Boolean(exporting)} aria-invalid={Boolean(captionError)} aria-describedby={captionError ? errorCaptionId : undefined}
                onChange={event => edit(current => ({ ...current, caption: event.target.value }))}
                className="-mt-2 min-h-12 w-full min-w-0 rounded-xl border border-brand-200 bg-white px-3.5 text-base caret-brand-700 outline-none placeholder:text-slate-500 focus:border-brand-600 focus:ring-2 focus:ring-brand-100 dark:border-brand-400/30 dark:bg-[#102a25] dark:placeholder:text-slate-400 dark:focus:ring-brand-400/20" />
              {captionError ? <p id={errorCaptionId} role="alert" className="text-xs font-semibold text-rose-700 dark:text-rose-200">{captionError}</p> : null}
            </div>
            )}
            {(panel === "style" || panel === "background") && (
              <TravelCardAppearance mode={panel} controller={controller} />
            )}
          </div>
        </div>}
      </main>

      <footer className="shrink-0 px-4 pb-[max(0.75rem,var(--app-safe-area-bottom))] pt-2">
        <p className="sr-only" role="status">{isPicking ? text.loadingPhoto : exporting ? text.working : ""}</p>
        <div className="mx-auto flex max-w-lg gap-3">
          <button type="button" disabled={!canExport} onClick={() => void exportImage("save")} className={`${buttonClass} bg-brand-100 text-brand-800 hover:bg-brand-50 dark:bg-slate-800 dark:text-brand-100 dark:hover:bg-white/5`}>
            {exporting === "save" ? <LuLoader aria-hidden="true" className="animate-spin text-xl motion-reduce:animate-none" /> : <LuDownload aria-hidden="true" className="text-xl" />}{text.save}
          </button>
          <button type="button" disabled={!canExport} onClick={() => void exportImage("share")} className={`${buttonClass} bg-brand-800 text-white hover:bg-brand-700 dark:bg-brand-600 dark:hover:bg-brand-700`}>
            {exporting === "share" ? <LuLoader aria-hidden="true" className="animate-spin text-xl motion-reduce:animate-none" /> : <LuShare2 aria-hidden="true" className="text-xl" />}{text.share}
          </button>
        </div>
      </footer>
    </div>
    <TopToast />
    <CardDiscardDialog dialog={confirm} onDiscard={close} />
  </dialog>, document.body);
}
