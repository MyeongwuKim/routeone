/**
 * 사용 위치: 내 루트 → DAY 상세 → 장소별 일정 카드
 *
 * 용도:
 * 장소의 방문·건너뜀·인증 상태를 보여주고 방문 처리와 일정 편집을 연결한다.
 * 건너뛴 장소는 계획 순번을 유지하되 시각·체류·인증을 표시하지 않고 허용된 소유자에게 취소를 제공한다.
 * 방문 처리 중에는 버튼을 잠그고, 자세한 진행 상태는 화면 하단에서 안내한다.
 * 상단에는 상태만 표시하고, 사진·지도·GPS 테스트는 카드 하단의 액션 영역에서 제공한다.
 */
import {
  useEffect,
  useRef,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  LuClock3,
  LuArrowLeft,
  LuArrowRight,
  LuCheck,
  LuCircleCheck,
  LuCar,
  LuGripVertical,
  LuTrash2,
  LuPencil,
  LuFlag,
  LuImage,
  LuLocateFixed,
  LuMapPin,
  LuSkipForward,
  LuUndo2,
} from "react-icons/lu";
import {
  getUiText,
  localizePlaceCategoryLabel,
  useUiText,
  type UiText,
} from "@/lib/uiText";
import { isSkippedStop, isVisitedStop } from "../../routeDisplay";
import type { MyRouteStop } from "../../types";
import {
  formatStayMinutes,
  getTravelSegmentLabel,
} from "../../utils/dayRouteFormatting";
import type { TravelSegmentState } from "../../hooks/useDayRouteTravelSegments";

import RouteStopActions, { type RouteStopPhotoAction } from "./RouteStopActions";

const NOTIFICATION_FOCUS_SCROLL_DELAY_MS = 320;

function getRouteStopVerificationBadge(stop: MyRouteStop, text: UiText) {
  if (stop.verificationStatus === "GPS_PHOTO") {
    return {
      kind: "gps-photo" as const,
      label: text.dayRoute.gpsVerification,
      previewLabel: text.dayRoute.gpsVerificationPhoto,
      className: "text-emerald-700 dark:text-emerald-100",
    };
  }

  if (stop.verificationStatus === "GPS") {
    return {
      kind: "gps" as const,
      label: text.dayRoute.gpsVerification,
      previewLabel: text.dayRoute.gpsVerification,
      className: "text-sky-700 dark:text-sky-100",
    };
  }

  if (stop.verificationPhotoUrl) {
    return {
      kind: "photo-record" as const,
      label: text.dayRoute.photoRecord,
      previewLabel: text.dayRoute.photoRecord,
      className: "text-amber-800 dark:text-amber-100",
    };
  }

  if (stop.verificationStatus === "MANUAL") {
    return {
      kind: "manual" as const,
      label: text.dayRoute.manualCompletion,
      previewLabel: text.dayRoute.manualCompletion,
      className: "text-slate-600 dark:text-slate-200",
    };
  }

  return null;
}

type RouteStopNodeProps = {

  stop: MyRouteStop;

  index: number;

  isLast: boolean;

  isOrderEditing: boolean;

  isDragging: boolean;

  isVisitSaving: boolean;
  /** 다른 장소를 포함한 방문·건너뛰기 저장 중에는 추가 상태 변경을 막는다. */
  isVisitActionBusy?: boolean;

  isStaySaving: boolean;

  isReadOnly: boolean;

  isActiveDestination: boolean;

  canToggleVisited: boolean;
  /** 해당 날짜·시작 상태에서 소유자가 건너뛰기 또는 취소를 할 수 있으면 true다. */
  canToggleSkipped?: boolean;

  enableVerificationPhotoPreview: boolean;

  isGpsTestEnabled: boolean;

  isGpsTestLocationActive: boolean;

  isNotificationFocused: boolean;

  travelSegmentToNext: TravelSegmentState | null;

  scheduleLabel: string | null;

  canEditVisitTimes: boolean;

  canEditVerificationPhoto: boolean;
  /** 장소를 이전 DAY로 옮길 수 있을 때 그 DAY의 0 기반 인덱스 */
  previousDayIndex: number | null;
  /** 장소를 다음 DAY로 옮길 수 있을 때 그 DAY의 0 기반 인덱스 */
  nextDayIndex: number | null;

  onStartDrag: (event: ReactPointerEvent<HTMLButtonElement>) => void;

  onMoveToPreviousDay?: () => void;

  onMoveToNextDay?: () => void;

  onRemoveFromRoute: () => void;

  onRequestStayMinutesEdit: (stop: MyRouteStop) => void;

  onRequestVisitTimesEdit: (stop: MyRouteStop) => void;

  onToggleVisited: (stop: MyRouteStop) => void;
  onToggleSkipped?: (stop: MyRouteStop) => void;

  onOpenPlace: (stop: MyRouteStop) => void;

  onOpenDirections: (stop: MyRouteStop) => void;

  onEditVerificationPhoto: (stop: MyRouteStop) => void;

  onOpenGpsTest: (stop: MyRouteStop) => void;

  onOpenVerificationPhoto: (stop: MyRouteStop) => void;
};

function RouteStopNode({
  stop,
  index,
  isLast,
  isOrderEditing,
  isDragging,
  isVisitSaving,
  isVisitActionBusy = false,
  isStaySaving,
  isReadOnly,
  isActiveDestination,
  canToggleVisited,
  canToggleSkipped = false,
  enableVerificationPhotoPreview,
  isGpsTestEnabled,
  isGpsTestLocationActive,
  isNotificationFocused,
  travelSegmentToNext,
  scheduleLabel,
  canEditVisitTimes,
  canEditVerificationPhoto,
  previousDayIndex,
  nextDayIndex,
  onStartDrag,
  onMoveToPreviousDay,
  onMoveToNextDay,
  onRemoveFromRoute,
  onRequestStayMinutesEdit,
  onRequestVisitTimesEdit,
  onToggleVisited,
  onToggleSkipped,
  onOpenPlace,
  onOpenDirections,
  onEditVerificationPhoto,
  onOpenGpsTest,
  onOpenVerificationPhoto,
}: RouteStopNodeProps) {
  const text = useUiText();
  const isKorean = text === getUiText("ko");
  const cardRef = useRef<HTMLDivElement>(null);
  const isVisited = isVisitedStop(stop);
  const isSkipped = isSkippedStop(stop);
  const isCheckedIn = !isVisited && !isSkipped && Boolean(stop.checkedInAt);
  const stayMinutes = stop.stayMinutes ?? 60;
  const hasActualStayMinutes =
    isVisited && Boolean(stop.actualStayMinutes && stop.actualStayMinutes > 0);
  const displayedStayMinutes = hasActualStayMinutes
    ? (stop.actualStayMinutes ?? stayMinutes)
    : stayMinutes;
  const stayDurationLabel = hasActualStayMinutes
    ? text.dayRoute.actualStay(
        formatStayMinutes(displayedStayMinutes, text)
      )
    : text.dayRoute.plannedStay(
        formatStayMinutes(displayedStayMinutes, text)
      );
  const statusLabel = isSkipped
    ? text.dayRoute.skippedBadge
    : isVisited
      ? text.dayRoute.visited
    : isCheckedIn
      ? text.dayRoute.visiting
      : text.dayRoute.notVisited;
  const verificationBadge = isVisited || isCheckedIn
    ? getRouteStopVerificationBadge(stop, text)
    : null;
  const canOpenVerificationPhoto =
    !isSkipped && enableVerificationPhotoPreview && Boolean(stop.verificationPhotoUrl);
  const canAddVerificationPhoto =
    canEditVerificationPhoto && isVisited && !stop.verificationPhotoUrl;
  const photoAction: RouteStopPhotoAction | null =
    canOpenVerificationPhoto || canAddVerificationPhoto
      ? {
          label: canOpenVerificationPhoto
            ? text.dayRoute.viewVisitPhoto
            : text.dayRoute.addVisitPhoto,
          ariaLabel: canOpenVerificationPhoto
            ? text.dayRoute.viewVerificationPhotoAria(
                stop.place.title,
                verificationBadge?.previewLabel ?? text.dayRoute.photoRecord
              )
            : `${stop.place.title} ${text.dayRoute.addVisitPhoto}`,
          photoUrl: canOpenVerificationPhoto
            ? stop.verificationPhotoUrl ?? null
            : null,
          publicationStatus:
            stop.verificationPhotoPublicationStatus === "ACTIVE"
              ? "public"
              : stop.verificationPhotoPublicationStatus === "PENDING"
                ? "pending"
              : stop.verificationPhotoPublicationConsent === false
                ? "private"
                : null,
          onClick: canOpenVerificationPhoto
            ? () => onOpenVerificationPhoto(stop)
            : () => onEditVerificationPhoto(stop),
        }
      : null;
  const stayTimeClass =
    "inline-flex max-w-full items-center gap-1 py-1 text-sm font-medium tabular-nums text-brand-700 disabled:opacity-45 dark:text-brand-100";

  useEffect(() => {
    if (!isNotificationFocused) {
      return;
    }

    const scrollToCard = (behavior: ScrollBehavior) => {
      cardRef.current?.scrollIntoView({
        behavior,
        block: "center",
      });
    };
    const frameId = window.requestAnimationFrame(() => {
      scrollToCard("auto");
    });
    const timerId = window.setTimeout(() => {
      scrollToCard(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");
      cardRef.current?.focus({ preventScroll: true });
    }, NOTIFICATION_FOCUS_SCROLL_DELAY_MS);

    return () => {
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(timerId);
    };
  }, [isNotificationFocused]);

  return (
    <div className={`relative flex gap-2 ${isDragging ? "opacity-35" : ""}`}>
      {!isLast ? (
        <div
          className={`absolute left-4 top-8 h-full w-px rounded-full ${
            isVisited || isCheckedIn
              ? "bg-brand-500"
              : "bg-slate-200 dark:bg-slate-700"
          }`}
        />
      ) : null}
      <div
        className={`relative z-10 flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
          isVisited
            ? "bg-brand-800 text-white"
            : isCheckedIn
              ? "bg-brand-100 text-brand-700 ring-2 ring-brand-400 dark:bg-brand-400/15 dark:text-brand-100"
              : isActiveDestination
                ? "bg-brand-800 text-white ring-4 ring-brand-100 dark:ring-brand-400/30"
                : "bg-brand-100 text-brand-800 dark:bg-[#123530] dark:text-slate-300"
        }`}
      >
        {isVisited ? (
          <LuCircleCheck className="text-lg" />
        ) : isCheckedIn ? (
          <LuLocateFixed className="text-lg" />
        ) : (
          index + 1
        )}
      </div>
      <div className="min-w-0 flex-1 pb-5">
        <div
          ref={cardRef}
          role={isOrderEditing ? undefined : "button"}
          tabIndex={isOrderEditing ? undefined : 0}
          onClick={() => {
            if (!isOrderEditing) {
              onOpenPlace(stop);
            }
          }}
          onKeyDown={(event) => {
            if (
              event.target !== event.currentTarget ||
              isOrderEditing ||
              (event.key !== "Enter" && event.key !== " ")
            ) {
              return;
            }

            event.preventDefault();
            onOpenPlace(stop);
          }}
          className={`scroll-m-24 rounded-2xl px-2 py-2 motion-safe:transition-colors ${isOrderEditing ? "" : "cursor-pointer active:bg-brand-100/50 dark:active:bg-white/10"} ${
            isActiveDestination || isCheckedIn
              ? "bg-brand-100/50 dark:bg-brand-400/10"
              : ""
          } ${
            isNotificationFocused
              ? "outline-4 outline-offset-2 outline-sky-300 dark:outline-sky-400"
              : ""
          }`}
          aria-current={isActiveDestination ? "step" : undefined}
        >
          <div className="flex items-start gap-3">
            <div
              className="relative size-14 shrink-0 overflow-hidden rounded-2xl bg-brand-100 dark:bg-brand-400/15"
            >
              {stop.place.imageUrl ? (
                <img
                  src={stop.place.imageUrl}
                  alt=""
                  className={`h-full w-full object-cover ${
                    isVisited || isCheckedIn ? "brightness-95" : ""
                  }`}
                  loading="lazy"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-brand-600">
                  <LuMapPin />
                </div>
              )}
              {isVisited ? (
                <span className="absolute right-1 top-1 flex size-5 items-center justify-center rounded-full bg-brand-700 text-xs text-white shadow-sm">
                  <LuCheck />
                </span>
              ) : isCheckedIn ? (
                <span className="absolute right-1 top-1 flex size-5 items-center justify-center rounded-full bg-white text-xs text-brand-700 shadow-sm">
                  <LuLocateFixed />
                </span>
              ) : null}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  {isActiveDestination ? (
                    <span className="mb-1 inline-flex max-w-full items-center gap-1 text-xs font-bold text-brand-800 dark:text-brand-100">
                      <LuFlag className="shrink-0 text-xs" />
                      {text.dayRoute.currentDestination}
                    </span>
                  ) : null}
                  <p className={`[overflow-wrap:anywhere] text-base leading-snug font-bold ${isSkipped ? "line-through text-slate-500 dark:text-slate-400" : "text-slate-900 dark:text-white"}`}>
                    {stop.place.title}
                  </p>
                </div>
                {isOrderEditing ? (
                  <div className="ml-auto flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      aria-label={`${stop.place.title} ${text.myRoute.delete}`}
                      onClick={(event) => {
                        event.stopPropagation();
                        onRemoveFromRoute();
                      }}
                      className="flex size-10 shrink-0 items-center justify-center rounded-full text-lg text-rose-700 dark:text-rose-300"
                    >
                      <LuTrash2 />
                    </button>
                    <button
                      type="button"
                      aria-label={text.dayRoute.moveOrderAria(stop.place.title)}
                      onPointerDown={(event) => {
                        event.stopPropagation();
                        onStartDrag(event);
                      }}
                      onClick={(event) => event.stopPropagation()}
                      className="flex size-10 shrink-0 touch-none items-center justify-center rounded-full text-xl text-brand-700 active:cursor-grabbing"
                    >
                      <LuGripVertical />
                    </button>
                  </div>
                ) : canToggleVisited && !isSkipped ? (
                  <button
                    type="button"
                    aria-label={
                      isVisited
                        ? text.dayRoute.cancelVisitAria(stop.place.title)
                        : isCheckedIn
                          ? text.dayRoute.finishVisitAria(stop.place.title)
                          : text.dayRoute.checkInAria(stop.place.title)
                    }
                    onClick={(event) => {
                      event.stopPropagation();
                      onToggleVisited(stop);
                    }}
                    disabled={isVisitSaving || isVisitActionBusy}
                    title={
                      isVisited
                        ? text.dayRoute.cancelVisitTitle
                        : isCheckedIn
                          ? text.dayRoute.finishVisitTitle
                          : text.dayRoute.checkInTitle
                    }
                    className={`flex size-11 shrink-0 items-center justify-center rounded-full border text-lg motion-safe:transition motion-safe:active:scale-95 disabled:opacity-40 ${
                      isVisited
                        ? "border-slate-200 bg-white text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                        : isCheckedIn
                          ? "border-brand-800 bg-brand-800 text-white"
                          : "border-brand-300 bg-brand-50 text-brand-700"
                    }`}
                  >
                    {isVisitSaving ? (
                      <span className="size-3.5 motion-safe:animate-spin rounded-full border-2 border-current border-t-transparent" />
                    ) : isVisited ? (
                      <LuUndo2 />
                    ) : isCheckedIn ? (
                      <LuCheck />
                    ) : (
                      <LuLocateFixed />
                    )}
                  </button>
                ) : null}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                <span
                  className={`inline-flex items-center gap-1 text-[13px] font-semibold ${
                    isVisited
                      ? "text-brand-800 dark:text-brand-100"
                      : isCheckedIn
                        ? "text-brand-700 dark:text-brand-200"
                        : "text-slate-600 dark:text-slate-300"
                  }`}
                >
                  {isVisited ? (
                    <LuCircleCheck className="text-sm" />
                  ) : isSkipped ? (
                    <LuSkipForward className="text-sm" />
                  ) : isCheckedIn ? (
                    <LuLocateFixed className="text-sm" />
                  ) : (
                    <span className="size-1.5 rounded-full bg-slate-400" />
                  )}
                  {statusLabel}
                </span>
                {verificationBadge ? (
                  <span
                    className={`inline-flex items-center gap-1 text-xs font-semibold ${verificationBadge.className}`}
                  >
                    {verificationBadge.kind === "manual" ? (
                      <LuCircleCheck className="text-sm" />
                    ) : verificationBadge.kind === "photo-record" ? (
                      <LuImage className="text-sm" />
                    ) : (
                      <LuLocateFixed className="text-sm" />
                    )}
                    {verificationBadge.label}
                  </span>
                ) : null}
              </div>
              <p className="mt-1 truncate text-[13px] font-medium text-slate-600 dark:text-slate-300">
                {localizePlaceCategoryLabel(
                  stop.place.categoryLabel ?? stop.place.categoryName,
                  text
                )}
              </p>
            </div>
          </div>
          {!isSkipped ? <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 [&_button]:min-h-10">
            {scheduleLabel ? (
              canEditVisitTimes && (stop.checkedInAt || isVisited) ? (
                <>
                  <button
                    type="button"
                    aria-label={text.dayRoute.editVisitTimesAria(
                      stop.place.title
                    )}
                    onClick={(event) => {
                      event.stopPropagation();
                      onRequestVisitTimesEdit(stop);
                    }}
                    disabled={isVisitSaving}
                    className={stayTimeClass}
                  >
                    {isVisitSaving ? (
                      <span className="size-3 motion-safe:animate-spin rounded-full border-2 border-current border-t-transparent" />
                    ) : (
                      <LuPencil className="text-sm" />
                    )}
                    <span className="break-words">
                      {scheduleLabel}
                    </span>
                  </button>
                  {stop.visitTimeEditedAt ? (
                    <span className="inline-flex shrink-0 items-center py-1 text-xs font-semibold text-brand-700 dark:text-brand-100">
                      {text.dayRoute.visitTimeEdited}
                    </span>
                  ) : null}
                </>
              ) : (
                <>
                  <span className={stayTimeClass}>
                    <LuClock3 className="text-sm" />
                    <span className="break-words">
                      {scheduleLabel}
                    </span>
                  </span>
                  {stop.visitTimeEditedAt ? (
                    <span className="inline-flex shrink-0 items-center py-1 text-xs font-semibold text-brand-700 dark:text-brand-100">
                      {text.dayRoute.visitTimeEdited}
                    </span>
                  ) : null}
                </>
              )
            ) : null}
            {isReadOnly || isVisited ? (
              <span className={stayTimeClass}>
                <LuClock3 className="text-sm" />
                <span className="break-words">
                  {stayDurationLabel}
                </span>
              </span>
            ) : (
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  onRequestStayMinutesEdit(stop);
                }}
                disabled={isStaySaving}
                className={stayTimeClass}
              >
                {isStaySaving ? (
                  <span className="size-3 motion-safe:animate-spin rounded-full border-2 border-current border-t-transparent" />
                ) : (
                  <LuClock3 className="text-sm" />
                )}
                <span className="break-words">
                  {stayDurationLabel}
                </span>
              </button>
            )}
          </div> : null}
          <p className="mt-1 line-clamp-2 text-[13px] leading-5 text-slate-600 [overflow-wrap:anywhere] dark:text-slate-300">
            {stop.place.address}
          </p>
          {isOrderEditing ? (
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  onMoveToPreviousDay?.();
                }}
                disabled={!onMoveToPreviousDay}
                className="inline-flex items-center justify-center min-h-11 gap-1 rounded-xl bg-brand-100/60 dark:bg-brand-400/15 px-2 py-2 text-sm font-bold text-brand-700 disabled:opacity-35"
              >
                <LuArrowLeft />
                {previousDayIndex ? `DAY ${previousDayIndex}` : isKorean ? "이전 DAY" : "Previous day"}
              </button>
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  onMoveToNextDay?.();
                }}
                disabled={!onMoveToNextDay}
                className="inline-flex items-center justify-center min-h-11 gap-1 rounded-xl bg-brand-100/60 dark:bg-brand-400/15 px-2 py-2 text-sm font-bold text-brand-700 disabled:opacity-35"
              >
                {nextDayIndex ? `DAY ${nextDayIndex}` : isKorean ? "다음 DAY" : "Next day"}
                <LuArrowRight />
              </button>
            </div>
          ) : null}
          {!isOrderEditing ? (
            <RouteStopActions
              placeTitle={stop.place.title}
              photoAction={photoAction}
              isPhotoSaving={isVisitSaving}
              isActiveDestination={isActiveDestination}
              isGpsTestLocationActive={isGpsTestLocationActive}
              onOpenDirections={() => onOpenDirections(stop)}
              onOpenGpsTest={
                isGpsTestEnabled && !isSkipped ? () => onOpenGpsTest(stop) : undefined
              }
            />
          ) : null}
          {!isOrderEditing && !isVisited && canToggleSkipped && onToggleSkipped ? (
            <button
              type="button"
              aria-label={`${stop.place.title} ${isSkipped ? text.dayRoute.undoSkipStop : text.dayRoute.skipStop}`}
              onClick={(event) => {
                event.stopPropagation();
                onToggleSkipped(stop);
              }}
              disabled={isVisitSaving || isVisitActionBusy}
              className="mt-1 inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl text-sm font-semibold text-slate-600 hover:bg-brand-100/50 disabled:cursor-wait disabled:opacity-50 dark:text-slate-300 dark:hover:bg-white/10"
            >
              {isVisitSaving ? <span className="size-3.5 motion-safe:animate-spin rounded-full border-2 border-current border-t-transparent" /> : isSkipped ? <LuUndo2 className="shrink-0 text-base" /> : <LuSkipForward className="shrink-0 text-base" />}
              {isSkipped ? text.dayRoute.undoSkipStop : text.dayRoute.skipStop}
            </button>
          ) : null}
        </div>
        {!isLast && !isSkipped && travelSegmentToNext ? (
          <div className="ml-2 mt-2 inline-flex items-center gap-1.5 py-1 text-[13px] font-medium text-slate-600 dark:text-slate-300">
            <LuCar className="text-sm" />
            {text.dayRoute.nextPlaceTravel(
              getTravelSegmentLabel(travelSegmentToNext, text)
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export default RouteStopNode;
