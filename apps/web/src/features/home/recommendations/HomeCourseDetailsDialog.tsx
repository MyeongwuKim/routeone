import AppStatusIcon from "@/components/feedback/AppStatusIcon";
import { LuImage } from "react-icons/lu";
import "./homeCourseEntry.css";
import { useId, useState } from "react";
import { createPortal } from "react-dom";
import { IoArrowBack, IoInformationCircleOutline } from "react-icons/io5";
import { MdArrowForward, MdChevronRight } from "react-icons/md";
import { useTourCourseDescription } from "@/hooks/useTourCourseLocalization";
import { getUiText } from "@/lib/uiText";
import type { AppLanguage } from "@/stores/appLanguageStore";
import { useAuthUserStore } from "@/stores/authUserStore";
import { useMapSheetStore, type MapSheetCourseStopDescription } from "@/stores/mapSheetStore";
import { usePlaceCartStore } from "@/stores/placeCartStore";
import { useRouteCheckoutDraftStore } from "@/stores/routeCheckoutDraftStore";
import { useUiModalStore } from "@/stores/uiModalStore";
import type { MapSheetPlace } from "@/types/place";
import CourseDraftSheet from "./CourseDraftSheet";
import { courseStartMode, getCourseSelection, type CourseStartContext, type StartHomeCourse } from "./homeCourseStart";
import HomeCourseRouteMap from "./HomeCourseRouteMap";
import HomeCourseFacts from "./HomeCourseFacts";
import type { HomeRecommendationText } from "./homeRecommendationText";
import { useHomeCourseDialog } from "./useHomeCourseDialog";
import { useHomeCourseStops, type CourseVisit, type useHomeCoursePreview } from "./useHomeRecommendations";

type Props = {
  courseId: string;
  language: AppLanguage;
  text: HomeRecommendationText;
  preview: Pick<ReturnType<typeof useHomeCoursePreview>, "title" | "description" | "image" | "distance" | "duration" | "theme" | "markImageFailed" | "failedImages">;
  onClose: () => void;
  onPlaceSelect: (place: MapSheetPlace, description: MapSheetCourseStopDescription) => void;
  onStartCourse: StartHomeCourse;
};

type CourseStopProps = {
  stop: CourseVisit;
  number: number;
  language: AppLanguage;
  text: HomeRecommendationText;
  onPlaceSelect: (place: MapSheetPlace, description: MapSheetCourseStopDescription, trigger: HTMLButtonElement) => void;
};

/** 공식 방문 순서와 장소별 설명을 보여주고, 열 수 없는 방문지는 해당 순서에 이유를 함께 표시한다. */
function CourseStop({ stop, number, language, text, onPlaceSelect }: CourseStopProps) {
  const description = useTourCourseDescription(stop.description.contentId, stop.description.text, language);
  const place = stop.place;
  const address = place?.address || stop.address;
  const content = (
    <>
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#123f34] text-sm font-bold text-white dark:bg-[#cee8d6] dark:text-[#123f34]">{number}</span>
      <span className="min-w-0 flex-1">
        <span className="block break-words text-sm font-bold leading-6 text-[#123f34] dark:text-slate-100">{stop.title || text.unnamedStop}</span>
        {address ? <span className="mt-0.5 block break-words text-xs leading-5 text-[#576861] dark:text-slate-400">{address}</span> : null}
        {description.text ? <span lang={description.lang} className={`mt-2 text-sm leading-6 text-[#40554e] dark:text-slate-300 ${place ? "line-clamp-3" : "whitespace-pre-line"}`}>{description.text}</span> : null}
      </span>
    </>
  );

  return (
    <li
      style={{ animationDelay: `${Math.min(number - 1, 4) * 48 + 100}ms` }}
      className={place ? "group/stop" : "border-b border-[#123f34]/15 py-4 first:pt-0 last:border-0 last:pb-0 dark:border-slate-800"}
    >
      {place ? (
        <button
          type="button"
          aria-label={`${stop.title} · ${text.placeDetails}`}
          onClick={(event) => onPlaceSelect(place, stop.description, event.currentTarget)}
          onTouchStart={event => { event.currentTarget.dataset.pressed = "true"; }}
          onTouchEnd={event => { delete event.currentTarget.dataset.pressed; }}
          onTouchCancel={event => { delete event.currentTarget.dataset.pressed; }}
          onTouchMove={event => { delete event.currentTarget.dataset.pressed; }}
          className="flex min-h-14 w-full touch-manipulation items-start gap-3 border-b border-[#123f34]/15 py-4 text-left outline-offset-4 group-first/stop:pt-0 group-last/stop:border-0 group-last/stop:pb-0 hover:bg-brand-50/60 focus-visible:outline-2 focus-visible:outline-brand-600 active:bg-brand-100 data-pressed:bg-brand-100 dark:border-slate-800 dark:hover:bg-brand-900/30 dark:active:bg-brand-800 dark:data-pressed:bg-brand-800"
        >
          {content}
          <MdChevronRight aria-hidden="true" className="mt-1.5 shrink-0 text-lg text-slate-400" />
        </button>
      ) : (
        <div className="rounded-xl bg-[#f2f4ee] p-3 dark:bg-white/5">
          <div className="flex items-start gap-3">{content}</div>
          <p className="mt-1 ml-11 flex items-center gap-1 text-xs leading-5 text-[#576861] dark:text-slate-300">
            <IoInformationCircleOutline aria-hidden="true" className="size-4 shrink-0" />
            {text.unavailable[stop.unavailable ?? "details"]}
          </p>
        </div>
      )}
    </li>
  );
}

/** 소개와 방문 순서를 전체화면에서 읽고, 고정된 시작 버튼으로 기존 일정 만들기 흐름에 연결한다. */
export default function HomeCourseDetailsDialog({ courseId, language, text, preview, onClose, onPlaceSelect, onStartCourse }: Props) {
  const titleId = useId();
  const itineraryId = useId();
  const isPlaceOpen = useMapSheetStore(state => state.isOpen);
  const isNoticeOpen = useUiModalStore(state => state.isOpen);
  const { dialogRef, scrollRef, titleRef, suspendForOverlay, trapFocus } = useHomeCourseDialog(isPlaceOpen || isNoticeOpen);
  const query = useHomeCourseStops(courseId, language, true);
  const stops = query.data ?? [];
  // 대표 사진이 없으면 이미 받은 방문지 사진을 사용한다.
  const image = preview.image || stops.find(stop => stop.image && !preview.failedImages.includes(stop.image))?.image;
  const selection = getCourseSelection(stops, text);
  // 일부만 남은 캐시를 갱신하는 동안에는 조회 오류를 장소 누락으로 처리하지 않는다.
  const incomplete = selection.places.length < stops.length;
  const loading = query.isPending || (incomplete && query.isFetching);
  const canStartCourse = selection.places.length > 0 && !loading && !(incomplete && query.isError);
  const draft = useRouteCheckoutDraftStore(state => state.draft);
  const userId = useAuthUserStore(state => state.user?.id ?? null);
  const savedPlaceIds = usePlaceCartStore(state => state.savedPlaceIds);
  const mode = courseStartMode(draft, userId, savedPlaceIds.length);
  const needsChoice = mode === "draft" || mode === "cart";
  const [pending, setPending] = useState<CourseStartContext | null>(null);

  /** 코스 상세를 보존한 채 기존 전체 화면 장소 상세를 연다. */
  const handlePlaceSelect: CourseStopProps["onPlaceSelect"] = (place, description, trigger) => {
    suspendForOverlay(trigger);
    onPlaceSelect(place, description);
  };

  /** 기존 장소와 작성 중인 일정은 사용자가 추가 또는 교체를 선택하기 전까지 유지한다. */
  const handleStartCourse = () => {
    if (!canStartCourse || mode === "locked") return;
    if (needsChoice) setPending({ draft, savedPlaceIds });
    else onStartCourse(selection);
  };

  return createPortal(
    <dialog ref={dialogRef} aria-labelledby={titleId} aria-modal="true" onKeyDown={trapFocus} onCancel={(event) => { event.preventDefault(); onClose(); }} className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none overflow-hidden border-0 bg-paper p-0 text-[#123f34] outline-none dark:bg-[#0b211f] dark:text-[#faf8f0]">
      <div className="flex h-full flex-col">
        <header className="shrink-0 border-b border-current/10 pt-[var(--app-safe-area-top)]">
          <div className="mx-auto flex min-h-14 max-w-2xl items-center gap-2 px-3">
            <button type="button" aria-label={getUiText(language).common.back} onClick={onClose} className="grid size-11 place-items-center rounded-full text-xl hover:bg-current/5 focus-visible:outline-2">
              <IoArrowBack aria-hidden="true" />
            </button>
            <span className="font-bold">{language === "ko" ? "추천 코스" : "Recommended course"}</span>
          </div>
        </header>
        <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain [-webkit-overflow-scrolling:touch]">
          <article className="mx-auto max-w-2xl">
            <div className="course-photo overflow-clip h-[clamp(11rem,60vw,22rem)] bg-[#e5ecdf] dark:bg-brand-900/40">
              {image ? <img key={image} src={image} alt="" onError={() => preview.markImageFailed(image)} className="h-full w-full object-cover" /> : <div className="flex h-full items-center justify-center text-brand-700/35 dark:text-brand-200/40"><LuImage aria-hidden="true" className="text-4xl" /></div>}
            </div>
            <div className="course-copy px-5 pb-6 pt-5 sm:px-6">
              <h1 ref={titleRef} id={titleId} tabIndex={-1} lang={preview.title.lang} className="mb-3 break-keep text-[1.75rem] font-bold leading-snug tracking-tight outline-none [overflow-wrap:anywhere] sm:text-4xl">
                {preview.title.text}
              </h1>
              <HomeCourseFacts language={language} text={text} facts={preview} />
              {preview.description.text ? <section className="mt-4">
                <h2 className="sr-only">{text.courseOverview}</h2>
                <p lang={preview.description.lang} className="mt-2 whitespace-pre-line break-words text-[15px] leading-7 text-[#40554e] dark:text-slate-300">{preview.description.text}</p>
              </section> : null}
              {query.data ? (
                <HomeCourseRouteMap
                  stops={stops}
                  label={language === "ko" ? "여행 동선 · 위치 개략도" : "Course route · Approximate locations"}
                  placeDetails={text.placeDetails}
                  onPlaceSelect={handlePlaceSelect}
                />
              ) : null}
              <section className="mt-7" aria-labelledby={itineraryId} aria-busy={query.isPending}>
                <div className="mb-4 flex items-baseline justify-between gap-3">
                  <h2 id={itineraryId} className="text-xl font-bold">{text.courseItinerary}</h2>
                  {stops.length > 0 ? <span className="text-xs text-[#576861] dark:text-slate-400">{text.courseStopCount(stops.length)}</span> : null}
                </div>
                {query.isPending ? <div aria-hidden="true" className="space-y-5 py-1 motion-safe:animate-pulse">
                  {[0, 1, 2].map(index => <div key={index} className="flex gap-3">
                    <span className="size-8 shrink-0 rounded-full bg-brand-50 dark:bg-brand-900/40" />
                    <div className="flex-1 space-y-2 pt-1"><div className="h-3 w-2/3 rounded bg-slate-100 dark:bg-slate-800" /><div className="h-2.5 w-full rounded bg-slate-100 dark:bg-slate-800" /><div className="h-2.5 w-4/5 rounded bg-slate-100 dark:bg-slate-800" /></div>
                  </div>)}
                </div> : null}
                {query.isError ? <div className="space-y-3 py-3">
                  <p role="status" className="text-sm text-[#576861] dark:text-slate-400">{query.data ? text.cached : text.stopsError}</p>
                  <button type="button" disabled={query.isFetching} onClick={() => void query.refetch()} className="min-h-11 rounded-xl border border-brand-200 px-4 text-sm font-semibold text-brand-700 hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 dark:border-brand-400/25 dark:text-brand-100 dark:hover:bg-brand-900/30">{text.retry}</button>
                </div> : null}
                {query.data ? stops.length > 0 ? <ol>{stops.map((stop, index) => <CourseStop key={index} stop={stop} number={index + 1} language={language} text={text} onPlaceSelect={handlePlaceSelect} />)}</ol> : <p className="py-3 text-sm text-[#576861] dark:text-slate-400">{text.stopsEmpty}</p> : null}
              </section>
            </div>
          </article>
        </div>
        <footer className="app-safe-area-footer shrink-0 border-t border-current/10 pt-3">
          <div className="mx-auto max-w-2xl px-5 sm:px-6">
            {canStartCourse && mode === "locked" && <p className="mb-3 text-sm">{text.draftLocked}</p>}
            {loading ? (
              <div role="status" className="flex min-h-12 items-center justify-center gap-2 rounded-[10px] bg-brand-50 text-sm font-semibold text-brand-800 dark:bg-brand-900/50 dark:text-brand-100">
                <AppStatusIcon compact />{text.stopsLoading}
              </div>
            ) : (
              <button type="button" disabled={!canStartCourse || mode === "locked"} aria-haspopup={needsChoice ? "dialog" : undefined} onClick={handleStartCourse} className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-[10px] bg-[#123f34] px-4 py-3 font-bold text-white transition enabled:hover:brightness-110 dark:bg-[#cee8d6] dark:text-[#123f34] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 disabled:opacity-50">{selection.label}<MdArrowForward aria-hidden="true" className="text-lg" /></button>
            )}
          </div>
        </footer>
      </div>
      {canStartCourse && needsChoice && pending && pending.draft === draft && pending.savedPlaceIds === savedPlaceIds && (
        <CourseDraftSheet
          draft={mode === "draft" ? draft : null}
          savedCount={savedPlaceIds.length}
          language={language}
          text={text}
          onClose={() => setPending(null)}
          onChoose={action => {
            setPending(null);
            onStartCourse(selection, { ...pending, action });
          }}
        />
      )}
    </dialog>,
    document.body,
  );
}
