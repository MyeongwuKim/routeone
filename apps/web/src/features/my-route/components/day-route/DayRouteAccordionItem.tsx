
import { type PointerEvent as ReactPointerEvent } from "react";
import {
  LuClock3,
  LuCircleCheck,
  LuCar,
  LuTrash2,
  LuPencil,
  LuChevronDown,
  LuLocateFixed,
  LuMapPin,
} from "react-icons/lu";
import { AppLoadingCard } from "@/components/feedback/AppLoadingOverlay";
import { useUiText, type UiText } from "@/lib/uiText";
import { isResolvedStop, isSkippedStop, isVisitedStop } from "../../routeDisplay";
import type { MyRoute, MyRouteDay, MyRouteStop } from "../../types";
import type { VerificationPhotoPreviewTarget } from "../../models/dayRouteDialogTypes";
import {
  formatClock,
  formatTravelMinutes,
  getLocalizedDayDateLabel,
  getLocalizedDaySummary,
  getTravelSegmentLabel,
} from "../../utils/dayRouteFormatting";
import RouteStopNode from "./RouteStopNode";
import {
  getStoredTravelSegment,
  getTravelSegmentKey,
  type RouteLatLng,
  type TravelSegmentState,
} from "../../hooks/useDayRouteTravelSegments";

type RouteStopSchedule = {
  startMinutes: number;
  endMinutes: number;
  kind: "actual" | "ongoing" | "estimated";
};

const DEFAULT_ROUTE_DAY_START_MINUTES = 9 * 60;

function getStopStayMinutes(stop: MyRouteStop) {
  return stop.stayMinutes ?? 60;
}

function getDateTimeClockMinutes(
  value: string | null,
  referenceMinutes: number
) {
  if (!value) {
    return null;
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return null;
  }

  let minutes = date.getHours() * 60 + date.getMinutes();

  while (minutes < referenceMinutes - 12 * 60) {
    minutes += 24 * 60;
  }

  return minutes;
}

function getStopTravelMinutes(
  stop: MyRouteStop,
  index: number,
  startLocation: MyRoute["startLocation"],
  firstTravelMinutes: number | null
) {
  if (index === 0 && !startLocation) {
    return 0;
  }

  if (index === 0 && firstTravelMinutes != null) {
    return firstTravelMinutes;
  }

  return Math.max(0, stop.travelMinutesFromPrevious ?? 0);
}

function buildRouteStopSchedules(
  stops: MyRouteStop[],
  startLocation: MyRoute["startLocation"],
  dailyStartMinutes: number,
  firstTravelMinutes: number | null,
  getTravelMinutes: (stop: MyRouteStop, index: number) => number | null
) {
  let currentMinutes = dailyStartMinutes;
  let activeStopIndex = 0;

  return stops.map((stop, index): RouteStopSchedule | null => {
    // 건너뛴 장소에는 가상의 도착·체류 시각을 만들지 않고 다음 방문 시간에도 더하지 않는다.
    if (isSkippedStop(stop)) return null;
    const currentActiveStopIndex = activeStopIndex++;
    const actualEndMinutes = getDateTimeClockMinutes(
      stop.checkedOutAt ?? stop.visitedAt,
      currentMinutes
    );
    const checkedInMinutes = getDateTimeClockMinutes(
      stop.checkedInAt,
      actualEndMinutes ?? currentMinutes
    );

    if (isVisitedStop(stop) && actualEndMinutes != null) {
      const actualStartMinutes =
        checkedInMinutes ??
        (stop.actualStayMinutes
          ? actualEndMinutes - stop.actualStayMinutes
          : null);

      if (actualStartMinutes != null) {
        currentMinutes = actualEndMinutes;

        return {
          startMinutes: actualStartMinutes,
          endMinutes: actualEndMinutes,
          kind: "actual",
        };
      }
    }

    if (!isVisitedStop(stop) && checkedInMinutes != null) {
      const endMinutes = checkedInMinutes + getStopStayMinutes(stop);
      currentMinutes = endMinutes;

      return {
        startMinutes: checkedInMinutes,
        endMinutes,
        kind: "ongoing",
      };
    }

    currentMinutes += getTravelMinutes(stop, index) ?? getStopTravelMinutes(
      stop,
      currentActiveStopIndex,
      startLocation,
      firstTravelMinutes
    );

    const startMinutes = currentMinutes;
    const endMinutes = startMinutes + getStopStayMinutes(stop);
    currentMinutes = endMinutes;

    return {
      startMinutes,
      endMinutes,
      kind: "estimated",
    };
  });
}

function formatRouteStopSchedule(schedule: RouteStopSchedule, text: UiText) {
  const start = formatClock(schedule.startMinutes, text);
  const end = formatClock(schedule.endMinutes, text);

  if (schedule.kind === "actual") {
    return text.dayRoute.actualTimeRange(start, end);
  }

  if (schedule.kind === "ongoing") {
    return text.dayRoute.ongoingTimeRange(start);
  }

  return text.dayRoute.estimatedTimeRange(start, end);
}

type DayRouteAccordionItemProps = {

  routeDay: MyRouteDay;

  isExpanded: boolean;

  orderedStops: MyRouteStop[];

  startLocation: MyRoute["startLocation"];

  dailyStartMinutes: MyRoute["dailyStartMinutes"];

  isOrderEditing: boolean;
  /** 드래그 중 삽입 위치를 표시할 orderedStops 기준 인덱스 */
  activeDropIndex: number | null;

  draggedStopId: string | null;

  visitSavingStopId: string | null;

  staySavingStopId: string | null;

  isReadOnly: boolean;

  canEditVisitTimes: boolean;

  canEditDayStartTime: boolean;

  canEditStartLocation: boolean;

  canRecordDayStart: boolean;

  canEditVerificationPhoto: boolean;

  canToggleVisited: boolean;
  /** 소유자에게 허용된 건너뛰기 동작이며 실제 날짜·시작 허용은 아래에서 함께 확인한다. */
  canToggleSkipStatus: boolean;

  isVisitDateAllowed: boolean;

  showActiveDestination: boolean;

  enableVerificationPhotoPreview: boolean;

  isGpsTestEnabled: boolean;

  gpsTestLocationStopId: string | null;

  focusedStopId: string | null;

  travelSegmentByKey: Record<string, TravelSegmentState>;

  canDeleteDay: boolean;

  previousDay: MyRouteDay | null;

  nextDay: MyRouteDay | null;

  onSelect: (day: MyRouteDay) => void;

  onRequestDeleteDay: (day: MyRouteDay) => void;

  onRequestPlannedStartEdit: (day: MyRouteDay) => void;

  onRequestActualStartEdit: (day: MyRouteDay) => void;

  onRequestStartLocationEdit: (day: MyRouteDay) => void;

  onRegisterDropZone: (index: number, node: HTMLDivElement | null) => void;

  onStartDrag: (
    stop: MyRouteStop,
    fromIndex: number,
    event: ReactPointerEvent<HTMLButtonElement>
  ) => void;

  onMoveStopToDay: (stopId: string, targetDayId: string) => void;

  onRemoveStop: (stopId: string) => void;

  onRequestStayMinutesEdit: (stop: MyRouteStop) => void;

  onRequestVisitTimesEdit: (stop: MyRouteStop) => void;

  onToggleVisited: (stop: MyRouteStop) => void;
  onToggleSkipped: (stop: MyRouteStop) => void;

  onOpenPlace: (stop: MyRouteStop) => void;

  onOpenDirections: (stop: MyRouteStop) => void;

  onEditVerificationPhoto: (stop: MyRouteStop) => void;

  onOpenGpsTest: (stop: MyRouteStop) => void;

  onOpenVerificationPhoto: (target: VerificationPhotoPreviewTarget) => void;
};

function DayRouteAccordionItem({
  routeDay,
  isExpanded,
  orderedStops,
  startLocation,
  dailyStartMinutes,
  isOrderEditing,
  activeDropIndex,
  draggedStopId,
  visitSavingStopId,
  staySavingStopId,
  isReadOnly,
  canEditVisitTimes,
  canEditDayStartTime,
  canEditStartLocation,
  canRecordDayStart,
  canEditVerificationPhoto,
  canToggleVisited,
  canToggleSkipStatus,
  isVisitDateAllowed,
  showActiveDestination,
  enableVerificationPhotoPreview,
  isGpsTestEnabled,
  gpsTestLocationStopId,
  focusedStopId,
  travelSegmentByKey,
  canDeleteDay,
  previousDay,
  nextDay,
  onSelect,
  onRequestDeleteDay,
  onRequestPlannedStartEdit,
  onRequestActualStartEdit,
  onRequestStartLocationEdit,
  onRegisterDropZone,
  onStartDrag,
  onMoveStopToDay,
  onRemoveStop,
  onRequestStayMinutesEdit,
  onRequestVisitTimesEdit,
  onToggleVisited,
  onToggleSkipped,
  onOpenPlace,
  onOpenDirections,
  onEditVerificationPhoto,
  onOpenGpsTest,
  onOpenVerificationPhoto,
}: DayRouteAccordionItemProps) {
  const text = useUiText();
  const dayStops = orderedStops;
  const activeStops = dayStops.filter((stop) => !isSkippedStop(stop));
  const hasDayStops = dayStops.length > 0;
  const firstStop = activeStops[0] ?? null;
  const getFallbackTravelSegment = (
    from: RouteLatLng | null | undefined,
    to: RouteLatLng | null | undefined
  ) => {
    const key = getTravelSegmentKey(from, to);

    return key ? (travelSegmentByKey[key] ?? { status: "loading" }) : null;
  };
  const firstTravelSegment = startLocation
    ? getFallbackTravelSegment(startLocation, firstStop?.place)
    : getStoredTravelSegment(firstStop);
  const firstTravelMinutes =
    firstTravelSegment?.status === "success" ||
    firstTravelSegment?.status === "fallback"
      ? firstTravelSegment.minutes
      : null;
  const plannedDayStartMinutes =
    typeof routeDay.plannedStartMinutes === "number"
      ? routeDay.plannedStartMinutes
      : typeof dailyStartMinutes === "number"
        ? dailyStartMinutes
        : DEFAULT_ROUTE_DAY_START_MINUTES;
  const actualDayStartMinutes = getDateTimeClockMinutes(
    routeDay.startedAt,
    plannedDayStartMinutes
  );
  const routeDayStartMinutes =
    actualDayStartMinutes ?? plannedDayStartMinutes;
  const stopSchedules = buildRouteStopSchedules(
    dayStops,
    startLocation,
    routeDayStartMinutes,
    firstTravelMinutes,
    (stop, index) => {
      const previousStop = dayStops.slice(0, index).findLast((item) => !isSkippedStop(item));
      const crossesSkippedStop = index > 0 && isSkippedStop(dayStops[index - 1]);
      if (!crossesSkippedStop) return null;
      const segment = getFallbackTravelSegment(previousStop?.place ?? startLocation, stop.place);
      if (segment?.status === "success" || segment?.status === "fallback") return segment.minutes;
      // 이전 계획 구간은 건너뛴 장소를 경유한 값이므로 직접 구간 조회가 끝나기 전에는 합산하지 않는다.
      return 0;
    }
  );
  const activeSchedules = stopSchedules.filter((schedule) => schedule !== null);
  const firstStopSchedule = activeSchedules[0] ?? null;
  const lastStopSchedule = activeSchedules.at(-1) ?? null;
  const scheduleStartMinutes =
    firstStopSchedule?.kind === "actual" ||
    firstStopSchedule?.kind === "ongoing"
      ? firstStopSchedule.startMinutes
      : routeDayStartMinutes;
  const totalScheduleMinutes = lastStopSchedule
    ? Math.max(0, lastStopSchedule.endMinutes - scheduleStartMinutes)
    : 0;
  const dayStartTitle = firstStop?.place.title ?? text.dayRoute.noStartPlace;
  const firstTravelLabel = firstTravelSegment
    ? getTravelSegmentLabel(firstTravelSegment, text)
    : null;
  const firstTravelSummary =
    firstTravelLabel &&
    firstTravelSegment?.status !== "loading" &&
    firstTravelSegment?.status !== "error"
      ? text.dayRoute.firstPlaceTravel(firstTravelLabel)
      : firstTravelLabel;
  const completedStopCount = dayStops.filter(isVisitedStop).length;
  const skippedStopCount = dayStops.filter(isSkippedStop).length;
  const resolvedStopCount = dayStops.filter(isResolvedStop).length;
  const startTitlePrefix = startLocation ? "START" : text.dayRoute.firstPlace;
  const progressPercent = hasDayStops
    ? Math.round((resolvedStopCount / dayStops.length) * 100)
    : 0;
  const isDayCleared = hasDayStops && resolvedStopCount === dayStops.length;
  const activeDestinationStopId = showActiveDestination
    ? (dayStops.find((stop) => !isResolvedStop(stop))?.id ?? null)
    : null;
  const hasActualStart = actualDayStartMinutes != null;
  const hasActualEnd =
    isDayCleared && lastStopSchedule?.kind === "actual";
  const startRouteCard = (
    <div className="mb-4 border-t border-brand-900/10 pt-4 dark:border-white/15">
      <div className="flex items-center gap-3">
        <span className="flex size-8 shrink-0 items-center justify-center text-lg text-brand-700">
          <LuLocateFixed />
        </span>
        <div className="min-w-0 flex-1">
          <p className="break-words text-[15px] font-bold text-brand-800 dark:text-brand-100">
            {startTitlePrefix}
            {startLocation && firstStop
              ? ` → ${dayStartTitle}`
              : ` · ${dayStartTitle}`}
          </p>
          {firstTravelSummary ? (
            <p className="mt-1 inline-flex items-center gap-1 py-1 text-[13px] font-semibold text-brand-700 dark:text-brand-200">
              <LuCar className="text-sm" />
              {firstTravelSummary}
            </p>
          ) : startLocation || !hasDayStops ? null : (
            <p className="mt-1 inline-flex items-center gap-1 py-1 text-[13px] font-medium text-slate-600 dark:text-slate-300">
              <LuCar className="text-sm" />
              {text.dayRoute.noStartGps}
            </p>
          )}
        </div>
        {canEditStartLocation ? (
          <button
            type="button"
            aria-label={`DAY ${routeDay.dayIndex} ${text.dayRoute.editStartLocationAria}`}
            onClick={() => onRequestStartLocationEdit(routeDay)}
            className="inline-flex min-h-11 shrink-0 items-center gap-1 text-sm font-bold text-brand-700"
          >
            <LuPencil className="text-sm" />
            {startLocation ? text.common.edit : text.dayRoute.setStartLocation}
          </button>
        ) : null}
      </div>
    </div>
  );

  return (
    <section>
      {isOrderEditing && <div className="flex items-center gap-2 py-3">
        <button
          type="button"
          aria-expanded={isExpanded}
          onClick={() => onSelect(routeDay)}
          className="flex min-w-0 flex-1 items-center justify-between gap-3 text-left"
        >
          <div className="flex min-w-0 items-center gap-3">
            <div
              className={`flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                isDayCleared
                  ? "bg-brand-800 text-white"
                  : isExpanded
                    ? "bg-brand-100 text-brand-800 dark:bg-brand-400/15 dark:text-brand-100"
                    : "text-slate-600 dark:text-slate-300"
              }`}
            >
              {isDayCleared ? (
                <LuCircleCheck className="text-xl" />
              ) : (
                routeDay.dayIndex
              )}
            </div>
            <div className="min-w-0">
              <p className="text-base font-bold text-brand-900 dark:text-brand-100">
                DAY {routeDay.dayIndex}
              </p>
              <p className="mt-0.5 truncate text-[13px] font-medium text-slate-600 dark:text-slate-300">
                {getLocalizedDayDateLabel(routeDay, text)} ·{" "}
                {getLocalizedDaySummary(
                  { ...routeDay, stops: dayStops },
                  text
                )}
              </p>
              <p className="mt-1 flex items-center gap-1 truncate text-xs font-bold text-brand-700">
                <LuLocateFixed className="shrink-0 text-sm" />
                <span className="truncate">
                  {startLocation
                    ? `START → ${dayStartTitle}${firstTravelSummary ? ` · ${firstTravelSummary}` : ""}`
                    : `${text.dayRoute.firstPlace}: ${dayStartTitle}`}
                </span>
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <span
              aria-label={skippedStopCount > 0 ? text.dayRoute.visitSkippedSummary(completedStopCount, skippedStopCount) : undefined}
              className={`rounded-full px-2.5 py-1 text-xs font-bold ${
                isDayCleared
                  ? "bg-brand-800 text-white"
                  : "text-brand-800 dark:text-brand-100"
              }`}
            >
              {resolvedStopCount}/{dayStops.length}
            </span>
            <LuChevronDown
              className={`text-xl text-brand-700 motion-safe:transition-transform ${
                isExpanded ? "rotate-180" : ""
              }`}
            />
          </div>
        </button>
        {canDeleteDay ? (
          <button
            type="button"
            aria-label={`DAY ${routeDay.dayIndex} ${text.myRoute.delete}`}
            onClick={() => onRequestDeleteDay(routeDay)}
            className="flex size-11 shrink-0 items-center justify-center rounded-full text-rose-700 dark:text-rose-300 motion-safe:transition motion-safe:active:scale-95"
          >
            <LuTrash2 />
          </button>
        ) : null}
      </div>}

      {isExpanded ? (
        <div className={isOrderEditing ? "route-day-accordion-enter -mx-1 px-1 py-1" : "py-1"}>
          {hasDayStops ? (
            <>
              <div className="mb-2 text-brand-800 dark:text-brand-100">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[15px] font-bold">
                      {skippedStopCount > 0
                        ? text.dayRoute.visitSkippedSummary(completedStopCount, skippedStopCount)
                        : isDayCleared
                        ? text.dayRoute.allPlacesCompleted
                        : text.dayRoute.remainingPlaces(
                            dayStops.length - resolvedStopCount
                          )}
                    </p>
                  </div>
                  <span className="shrink-0 text-sm font-bold tabular-nums text-brand-700 dark:text-brand-200">
                    {resolvedStopCount}/{dayStops.length}
                  </span>
                </div>
                <div
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={dayStops.length}
                  aria-valuenow={resolvedStopCount}
                  aria-valuetext={skippedStopCount > 0 ? text.dayRoute.visitSkippedSummary(completedStopCount, skippedStopCount) : text.dayRoute.fullRouteProgress(completedStopCount, dayStops.length)}
                  className="mt-2 masil-progress"
                >
                  <div
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 [&_button]:min-h-11">
                  {canEditDayStartTime && !hasActualStart ? (
                    <button
                      type="button"
                      aria-label={text.dayRoute.editPlannedStartAria(
                        routeDay.dayIndex
                      )}
                      onClick={() => onRequestPlannedStartEdit(routeDay)}
                      className="inline-flex items-center gap-1 py-1 text-[13px] font-semibold text-brand-700 dark:text-brand-200"
                    >
                      <LuClock3 className="text-sm" />
                      {text.dayRoute.plannedDeparture}{" "}
                      {formatClock(plannedDayStartMinutes, text)}
                      <LuPencil className="text-xs" />
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1 py-1 text-[13px] font-semibold text-brand-700 dark:text-brand-200">
                      <LuClock3 className="text-sm" />
                      {text.dayRoute.plannedDeparture}{" "}
                      {formatClock(plannedDayStartMinutes, text)}
                    </span>
                  )}
                  {hasActualStart ? (
                    canEditDayStartTime ? (
                      <button
                        type="button"
                        aria-label={text.dayRoute.editActualStartAria(
                          routeDay.dayIndex
                        )}
                        onClick={() => onRequestActualStartEdit(routeDay)}
                        className="inline-flex items-center gap-1 py-1 text-[13px] font-semibold text-brand-700 dark:text-brand-200"
                      >
                        <LuLocateFixed className="text-sm" />
                        {text.dayRoute.actualStart}{" "}
                        {formatClock(actualDayStartMinutes, text)}
                        <LuPencil className="text-xs" />
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1 py-1 text-[13px] font-semibold text-brand-700 dark:text-brand-200">
                        <LuLocateFixed className="text-sm" />
                        {text.dayRoute.actualStart}{" "}
                        {formatClock(actualDayStartMinutes, text)}
                      </span>
                    )
                  ) : canRecordDayStart ? (
                    <button
                      type="button"
                      onClick={() => onRequestActualStartEdit(routeDay)}
                      className="inline-flex items-center gap-1 py-1 text-[13px] font-semibold text-brand-700 dark:text-brand-200"
                    >
                      <LuPencil className="text-xs" />
                      {text.dayRoute.recordActualStart}
                    </button>
                  ) : null}
                </div>
              </div>

              {isOrderEditing ? (
                <div className="mb-3 py-2 text-sm font-semibold text-brand-700">
                  {text.dayRoute.dragGuide}
                </div>
              ) : null}
              {firstStopSchedule && lastStopSchedule ? (
                <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] font-medium tabular-nums text-slate-600 dark:text-slate-200">
                  <span>{text.dayRoute.expectedEnd} {formatClock(lastStopSchedule.endMinutes, text)}</span>
                  <span>
                    {hasActualEnd ? text.dayRoute.actualTotalDuration : text.dayRoute.totalDuration}{" "}
                    {formatTravelMinutes(totalScheduleMinutes, text)}
                  </span>
                </div>
              ) : null}
              {activeStops.length > 0 ? startRouteCard : null}
              {dayStops.map((stop, index) => {
                const nextStop = dayStops.slice(index + 1).find((item) => !isSkippedStop(item));
                const directlyFollows = nextStop === dayStops[index + 1];
                return (
                <div
                  key={stop.id}
                  ref={(node) => onRegisterDropZone(index, node)}
                  className="relative"
                >
                  {isOrderEditing && activeDropIndex === index ? (
                    <div className="mb-2 rounded-2xl border border-dashed border-brand-500 bg-brand-50 px-3 py-2 text-center text-xs font-bold text-brand-700">
                      {text.dayRoute.dropHere}
                    </div>
                  ) : null}
                  <RouteStopNode
                    stop={stop}
                    index={index}
                    isLast={index === dayStops.length - 1}
                    isOrderEditing={isOrderEditing}
                    isDragging={draggedStopId === stop.id}
                    isVisitSaving={visitSavingStopId === stop.id}
                    isVisitActionBusy={Boolean(visitSavingStopId)}
                    isStaySaving={staySavingStopId === stop.id}
                    isReadOnly={isReadOnly}
                    isActiveDestination={activeDestinationStopId === stop.id}
                    canToggleVisited={
                      canToggleVisited &&
                      (isVisitDateAllowed ||
                        (isGpsTestEnabled &&
                          gpsTestLocationStopId === stop.id))
                    }
                    canToggleSkipped={canToggleSkipStatus && canToggleVisited && isVisitDateAllowed}
                    enableVerificationPhotoPreview={
                      enableVerificationPhotoPreview
                    }
                    isGpsTestEnabled={isGpsTestEnabled}
                    isGpsTestLocationActive={
                      gpsTestLocationStopId === stop.id
                    }
                    isNotificationFocused={focusedStopId === stop.id}
                    travelSegmentToNext={
                      (directlyFollows ? getStoredTravelSegment(nextStop) : null) ??
                      (nextStop
                        ? getFallbackTravelSegment(
                            stop.place,
                            nextStop.place
                          )
                        : null)
                    }
                    scheduleLabel={
                      stopSchedules[index]
                        ? formatRouteStopSchedule(stopSchedules[index], text)
                        : null
                    }
                    canEditVisitTimes={canEditVisitTimes}
                    canEditVerificationPhoto={canEditVerificationPhoto}
                    previousDayIndex={previousDay?.dayIndex ?? null}
                    nextDayIndex={nextDay?.dayIndex ?? null}
                    onStartDrag={(event) => onStartDrag(stop, index, event)}
                    onMoveToPreviousDay={
                      previousDay
                        ? () => onMoveStopToDay(stop.id, previousDay.id)
                        : undefined
                    }
                    onMoveToNextDay={
                      nextDay
                        ? () => onMoveStopToDay(stop.id, nextDay.id)
                        : undefined
                    }
                    onRemoveFromRoute={() => onRemoveStop(stop.id)}
                    onRequestStayMinutesEdit={onRequestStayMinutesEdit}
                    onRequestVisitTimesEdit={onRequestVisitTimesEdit}
                    onToggleVisited={onToggleVisited}
                    onToggleSkipped={onToggleSkipped}
                    onOpenPlace={onOpenPlace}
                    onOpenDirections={onOpenDirections}
                    onEditVerificationPhoto={onEditVerificationPhoto}
                    onOpenGpsTest={onOpenGpsTest}
                    onOpenVerificationPhoto={(selectedStop) =>
                      onOpenVerificationPhoto({
                        routeDay,
                        stop: selectedStop,
                      })
                    }
                  />
                </div>
              ); })}
              {isOrderEditing ? (
                <div
                  ref={(node) => onRegisterDropZone(dayStops.length, node)}
                  className="min-h-8"
                >
                  {activeDropIndex === dayStops.length ? (
                    <div className="rounded-2xl border border-dashed border-brand-500 bg-brand-50 px-3 py-2 text-center text-xs font-bold text-brand-700">
                      {text.dayRoute.dropToEnd}
                    </div>
                  ) : null}
                </div>
              ) : null}
            </>
          ) : (
            <>
              {startRouteCard}
              <AppLoadingCard
                title={text.dayRoute.emptyDayTitle}
                description={text.dayRoute.emptyDayDescription}
                animation="empty"
                emptyIcon={LuMapPin}
                compact
              />
              {isOrderEditing ? (
                <div
                  ref={(node) => onRegisterDropZone(0, node)}
                  className={`mt-3 rounded-2xl border border-dashed px-3 py-3 text-center text-xs font-bold ${
                    activeDropIndex === 0
                      ? "border-brand-500 bg-brand-50 text-brand-700"
                      : "border-brand-200 bg-white text-brand-500"
                  }`}
                >
                  {text.dayRoute.dropHere}
                </div>
              ) : null}
            </>
          )}
        </div>
      ) : null}
    </section>
  );
}

export default DayRouteAccordionItem;
