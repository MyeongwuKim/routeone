/** 내 경로를 예정·진행·완료 화면에 맞는 카드 형태로 표시하고 DAY 선택, 여행 시작, DAY 추가와 삭제 요청을 부모에 전달한다. */
import { useState, type ReactNode } from "react";
import {
  MdAdd,
  MdDeleteOutline,
  MdOutlineCalendarToday,
  MdOutlinePlace,
  MdPlayArrow,
  MdRoute,
  MdShare,
  MdTimer,
  MdVerified,
} from "react-icons/md";
import {
  MyRouteDayItem,
  MyRouteDayMiniItem,
  TodayRouteDayCard,
} from "./MyRouteDayItems";
import {
  addDaysToDateKey,
  formatRouteDate,
  getDateKeyDiffInDays,
  getRouteDayState,
  getRouteEndDateKey,
  getRouteTimelineLabel,
  getSelectableRouteDay,
  getRouteSubtitle,
  getRouteTitle,
  getSortedRouteDays,
  getTodayDateKey,
  getTodayRouteDay,
  getRouteSkippedStopCount,
  getRouteProgressPercent,
  getDaySummary,
  getDaySkippedStopCount,
  isVisitedStop,
} from "../routeDisplay";
import type { MyRoute, MyRouteDay, MyRouteStop } from "../types";
import { useUiText, type UiText } from "@/lib/uiText";

type MyRouteCardProps = {

  route: MyRoute;

  variant?: "featured" | "compact" | "upcoming" | "history";

  hideTimelineBadge?: boolean;

  onSelectDay: (route: MyRoute, day: MyRouteDay) => void;

  onRequestStartRoute?: (route: MyRoute) => void;

  onRequestAppendDay?: (route: MyRoute) => void;

  onRequestDeleteRoute?: (route: MyRoute) => void;

  /** 다녀온 루트 카드 하단에만 표시할 화면 전용 액션. 카드가 생성 조건이나 편집 상태를 소유하지 않는다. */
  historyAction?: ReactNode;
};

function isRouteShared(route: MyRoute) {
  return route.visibility === "PUBLIC" || Boolean(route.sharedAt);
}

function canRequestRouteStart(route: MyRoute) {
  return route.status !== "COMPLETED" && !route.startedAt;
}

function getVerifiedRouteStopCount(stops: MyRouteStop[]) {
  return stops.filter(
    (stop) =>
      stop.verificationStatus === "GPS_PHOTO" || Boolean(stop.verifiedAt)
  ).length;
}

function getPhotoRecordRouteStopCount(stops: MyRouteStop[]) {
  return stops.filter(
    (stop) =>
      stop.verificationStatus !== "GPS_PHOTO" &&
      Boolean(stop.verificationPhotoUrl)
  ).length;
}

function getAverageActualStayMinutes(stops: MyRouteStop[]) {
  const actualStayMinutes = stops
    .map((stop) => stop.actualStayMinutes)
    .filter((value): value is number => typeof value === "number" && value > 0);

  if (actualStayMinutes.length === 0) {
    return null;
  }

  const totalMinutes = actualStayMinutes.reduce(
    (total, minutes) => total + minutes,
    0
  );

  return Math.round(totalMinutes / actualStayMinutes.length);
}

function formatStayMinutes(minutes: number | null, text: UiText) {
  if (!minutes) {
    return null;
  }

  if (minutes < 60) {
    return text.myRouteCard.durationMinutes(minutes);
  }

  const hours = Math.floor(minutes / 60);
  const restMinutes = minutes % 60;

  return restMinutes > 0
    ? text.myRouteCard.durationHoursMinutes(hours, restMinutes)
    : text.myRouteCard.durationHours(hours);
}

function SharedRouteStatusBadge() {
  const text = useUiText();

  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-brand-200 bg-brand-50 px-2 py-0.5 text-[11px] font-black text-brand-700 dark:border-brand-400/35 dark:bg-brand-400/15 dark:text-brand-100">
      <MdShare className="text-xs" />
      {text.myRouteCard.shared}
    </span>
  );
}

function MyRouteHistoryCard({
  route,
  todayKey,
  onSelectDay,
  onRequestDeleteRoute,
  historyAction,
}: {
  route: MyRoute;
  todayKey: string;
  onSelectDay: (route: MyRoute, day: MyRouteDay) => void;
  onRequestDeleteRoute?: (route: MyRoute) => void;
  historyAction?: ReactNode;
}) {
  const text = useUiText();
  const [isStopExpanded, setIsStopExpanded] = useState(false);
  const sortedDays = getSortedRouteDays(route);
  const selectableDay = getSelectableRouteDay(route, todayKey);
  const visitedStops = route.stops.filter(isVisitedStop);
  const skippedStopCount = getRouteSkippedStopCount(route);
  const previewStopLimit = visitedStops.length > 3 ? 2 : 3;
  const visibleStops = isStopExpanded
    ? visitedStops
    : visitedStops.slice(0, previewStopLimit);
  const hiddenStopCount = Math.max(0, visitedStops.length - visibleStops.length);
  const canToggleStops = visitedStops.length > previewStopLimit;
  const verifiedStopCount = getVerifiedRouteStopCount(visitedStops);
  const photoRecordStopCount = getPhotoRecordRouteStopCount(visitedStops);
  const verificationSummaryText =
    photoRecordStopCount > 0
      ? `GPS ${verifiedStopCount} · ${text.myRouteCard.photoRecord} ${photoRecordStopCount}`
      : text.myRouteCard.placeCount(verifiedStopCount);
  const averageStayLabel = formatStayMinutes(
    getAverageActualStayMinutes(visitedStops),
    text
  );
  const visibleDays = sortedDays.slice(0, 3);
  const hiddenDayCount = Math.max(0, sortedDays.length - visibleDays.length);
  const completionText = skippedStopCount > 0
    ? text.myRouteCard.visitedSkippedCount(visitedStops.length, skippedStopCount)
    : text.myRouteCard.visitedCount(visitedStops.length, route.totalStopCount);
  const endDateKey = getRouteEndDateKey(route);
  const daysSinceEnd = endDateKey
    ? getDateKeyDiffInDays(todayKey, endDateKey)
    : null;
  const canCorrectRecords =
    daysSinceEnd != null &&
    daysSinceEnd >= 0 &&
    daysSinceEnd <= 7;
  const correctionDeadlineLabel =
    canCorrectRecords && endDateKey
      ? formatRouteDate(addDaysToDateKey(endDateKey, 7))
      : null;
  const statusLabel =
    route.status === "COMPLETED"
      ? text.myRouteCard.routeCompleted
      : canCorrectRecords
        ? text.myRouteCard.recordReviewNeeded
        : text.myRouteCard.recordIncomplete;
  const statusClassName =
    route.status === "COMPLETED"
      ? "bg-brand-50 text-brand-700 dark:bg-brand-400/15 dark:text-brand-100"
      : canCorrectRecords
        ? "bg-amber-50 text-amber-700 dark:bg-amber-400/15 dark:text-amber-100"
        : "bg-slate-100 text-slate-600 dark:bg-slate-900/80 dark:text-slate-100";
  const canMarkNotVisited =
    visitedStops.length === 0 && Boolean(onRequestDeleteRoute);

  return (
    <article className="w-full overflow-hidden rounded-2xl bg-white text-left dark:bg-[#071f1d]">
      <button
        type="button"
        onClick={() => {
          if (selectableDay) {
            onSelectDay(route, selectableDay);
          }
        }}
        disabled={!selectableDay}
        className="block w-full px-4 py-3 text-left transition active:scale-[0.99] disabled:cursor-default disabled:opacity-70"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`rounded-full px-2.5 py-1 text-[11px] font-black ${statusClassName}`}
              >
                {statusLabel}
              </span>
              {correctionDeadlineLabel ? (
                <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-black text-amber-700 dark:bg-amber-400/15 dark:text-amber-100">
                  {text.myRouteCard.correctionUntil(
                    correctionDeadlineLabel
                  )}
                </span>
              ) : null}
              {isRouteShared(route) ? <SharedRouteStatusBadge /> : null}
            </div>
            <p className="mt-2 truncate text-lg font-bold tracking-tight text-brand-900 dark:text-brand-100">
              {getRouteTitle(route, text)}
            </p>
            <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-slate-500 dark:text-slate-200/80">
              <MdOutlineCalendarToday className="shrink-0 text-sm dark:text-brand-200" />
              {getRouteSubtitle(route, text)}
            </p>
          </div>
          <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-brand-700 text-xl text-white shadow-sm dark:bg-brand-500 dark:shadow-[0_10px_24px_rgba(20,184,166,0.18)]">
            <MdRoute />
          </span>
        </div>

        <div className="mt-3 grid grid-cols-3 gap-2">
          <div className="min-w-0 rounded-xl bg-brand-50 px-3 py-2 dark:bg-brand-400/15">
            <p className="text-[10px] font-black text-brand-700 dark:text-brand-100">
              {text.myRouteCard.completed}
            </p>
            <p className="mt-0.5 text-xs font-black leading-5 text-slate-900 dark:text-white">
              {completionText}
            </p>
          </div>
          <div className="min-w-0 rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-950/50">
            <p className="flex items-center gap-1 whitespace-nowrap text-[10px] font-black text-slate-500 dark:text-slate-200/80">
              <MdVerified className="text-xs text-brand-600 dark:text-brand-200" />
              {text.myRouteCard.proof}
            </p>
            <p className="mt-0.5 truncate text-xs font-black text-slate-900 dark:text-white">
              {verificationSummaryText}
            </p>
          </div>
          <div className="min-w-0 rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-950/50">
            <p className="flex items-center gap-1 text-[10px] font-black text-slate-500 dark:text-slate-200/80">
              <MdTimer className="text-xs text-brand-600 dark:text-brand-200" />
              {text.myRouteCard.average}
            </p>
            <p className="mt-0.5 truncate text-xs font-black text-slate-900 dark:text-white">
              {averageStayLabel ?? "-"}
            </p>
          </div>
        </div>
      </button>

      {canMarkNotVisited ? (
        <div className="relative flex justify-start px-4 pb-3">
          <button
            type="button"
            onClick={() => onRequestDeleteRoute?.(route)}
            className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-black text-rose-600 transition hover:bg-rose-50 active:scale-95 dark:text-rose-200 dark:hover:bg-rose-400/10"
          >
            <MdDeleteOutline className="text-base" />
            {text.routeHistory.notVisited}
          </button>
        </div>
      ) : null}

      {visibleStops.length > 0 ? (
        <div className="relative px-4 py-3">
          <div
            className={
              isStopExpanded
                ? "flex min-w-0 flex-wrap items-center gap-1.5"
                : "grid min-w-0 grid-cols-3 gap-1.5"
            }
          >
            {visibleStops.map((stop, index) => (
              <button
                key={stop.id}
                type="button"
                onClick={() => {
                  const targetDay = sortedDays.find(
                    (day) => day.id === stop.dayId
                  );

                  if (targetDay) {
                    onSelectDay(route, targetDay);
                  }
                }}
                className={`inline-flex min-w-0 items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[11px] font-black text-slate-700 transition hover:text-brand-700 active:scale-95 dark:bg-slate-950/35 dark:text-slate-100 dark:ring-brand-200/45 dark:hover:text-brand-100 ${
                  isStopExpanded ? "max-w-[180px]" : "w-full"
                }`}
              >
                <MdOutlinePlace className="shrink-0 text-xs text-brand-600 dark:text-brand-200" />
                <span className="shrink-0 text-slate-400 dark:text-slate-300">
                  {index + 1}
                </span>
                <span className="min-w-0 truncate">{stop.place.title}</span>
              </button>
            ))}
            {hiddenStopCount > 0 ? (
              <button
                type="button"
                aria-expanded={isStopExpanded}
                onClick={() => setIsStopExpanded(true)}
                className="inline-flex min-w-0 items-center justify-center rounded-full bg-brand-50 px-2.5 py-1 text-[11px] font-black text-brand-700 ring-1 ring-brand-100 transition active:scale-95 dark:bg-brand-400/15 dark:text-brand-100 dark:ring-brand-300/30"
              >
                +{text.myRouteCard.placeCount(hiddenStopCount)}
              </button>
            ) : null}
            {canToggleStops && isStopExpanded ? (
              <button
                type="button"
                aria-expanded={isStopExpanded}
                onClick={() => setIsStopExpanded(false)}
                className="inline-flex min-w-0 items-center justify-center rounded-full bg-white px-2.5 py-1 text-[11px] font-black text-slate-500 transition active:scale-95 dark:bg-[#061b19] dark:text-slate-200 dark:ring-brand-200/45"
              >
                {text.myRouteCard.folded}
              </button>
            ) : null}
          </div>
        </div>
      ) : null}

      {historyAction ? <div className="px-4 py-2">{historyAction}</div> : null}

      {visibleDays.length > 0 ? (
        <div className="relative flex flex-wrap gap-1.5 bg-brand-50/60 px-4 py-3">
          {visibleDays.map((day) => {
            const completedStopCount = day.stops.filter(isVisitedStop).length;
            const skippedCount = getDaySkippedStopCount(day);

            return (
              <button
                key={day.id}
                type="button"
                onClick={() => onSelectDay(route, day)}
                className="inline-flex min-w-0 max-w-full items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[11px] font-black text-slate-600 transition hover:text-brand-700 active:scale-95 dark:bg-[#061b19] dark:text-slate-100 dark:ring-brand-200/45 dark:hover:text-brand-100"
              >
                <span className="shrink-0 text-brand-700 dark:text-brand-100">
                  DAY {day.dayIndex}
                </span>
                <span className="h-1 w-1 shrink-0 rounded-full bg-slate-300 dark:bg-slate-500" />
                <span className="truncate">
                  {skippedCount > 0
                    ? text.myRouteCard.visitedSkippedCount(completedStopCount, skippedCount)
                    : `${text.myRouteCard.placeCount(completedStopCount)}/${text.myRouteCard.placeCount(day.stops.length)}`}
                </span>
              </button>
            );
          })}
          {hiddenDayCount > 0 ? (
            <span className="inline-flex items-center rounded-full bg-white px-2.5 py-1 text-[11px] font-black text-slate-500 ring-1 ring-slate-200 dark:bg-[#061b19] dark:text-slate-200 dark:ring-brand-200/45">
              +{text.myRouteCard.dayCount(hiddenDayCount)}
            </span>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}

function MyRouteUpcomingCard({
  route,
  todayKey,
  onSelectDay,
  onRequestStartRoute,
  onRequestDeleteRoute,
}: {
  route: MyRoute;
  todayKey: string;
  onSelectDay: (route: MyRoute, day: MyRouteDay) => void;
  onRequestStartRoute?: (route: MyRoute) => void;
  onRequestDeleteRoute?: (route: MyRoute) => void;
}) {
  const text = useUiText();
  const selectableDay = getSelectableRouteDay(route, todayKey);
  const startDateLabel =
    formatRouteDate(route.travelStartDate) ?? text.myRoute.unknownDate;
  const shouldShowStartAction =
    onRequestStartRoute && canRequestRouteStart(route);

  return (
    <article className="w-full overflow-hidden rounded-2xl bg-white text-left dark:bg-[#071f1d]">
      <div className="flex items-center gap-3 px-4 py-3">
        <button
          type="button"
          onClick={() => {
            if (selectableDay) {
              onSelectDay(route, selectableDay);
            }
          }}
          disabled={!selectableDay}
          className="flex min-w-0 flex-1 items-center gap-3 text-left transition active:scale-[0.99] disabled:cursor-default"
        >
          <span className="flex min-h-14 min-w-14 shrink-0 flex-col items-center justify-center rounded-xl bg-brand-50 px-1 text-brand-800 dark:bg-brand-900 dark:text-brand-100">
            <MdOutlineCalendarToday aria-hidden className="text-sm" />
            <span className="mt-1 text-sm font-bold tabular-nums">{startDateLabel}</span>
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-xs font-semibold text-brand-700 dark:text-brand-200">
              {getRouteTimelineLabel(route, todayKey, text)}
            </span>
            <span className="my-1 block truncate text-base font-bold text-brand-900 dark:text-brand-100">
              {selectableDay?.stops.length ? getDaySummary(selectableDay, text) : getRouteTitle(route, text)}
            </span>
            <span className="block text-xs text-slate-600 dark:text-slate-300">
              {getRouteSubtitle(route, text)}
            </span>
          </span>
        </button>
        {onRequestDeleteRoute ? (
          <button
            type="button"
            aria-label={`${getRouteTitle(route, text)} ${text.myRoute.delete}`}
            onClick={() => onRequestDeleteRoute(route)}
            className="flex size-11 shrink-0 items-center justify-center rounded-full text-lg text-slate-500 dark:text-slate-300 transition hover:bg-rose-50 active:scale-95"
          >
            <MdDeleteOutline />
          </button>
        ) : null}
      </div>

      {shouldShowStartAction ? (
        <button
          type="button"
          onClick={() => onRequestStartRoute(route)}
          className="flex min-h-11 w-full items-center justify-center gap-1 bg-brand-50 text-sm font-bold text-brand-800 transition active:opacity-75 dark:bg-brand-900 dark:text-brand-100"
        >
          <MdPlayArrow aria-hidden />
          {text.myRouteCard.startTravel}
        </button>
      ) : null}
    </article>
  );
}

function MyRouteCompactCard({
  route,
  todayKey,
  hideTimelineBadge,
  onSelectDay,
  onRequestStartRoute,
  onRequestDeleteRoute,
}: {
  route: MyRoute;
  todayKey: string;
  hideTimelineBadge?: boolean;
  onSelectDay: (route: MyRoute, day: MyRouteDay) => void;
  onRequestStartRoute?: (route: MyRoute) => void;
  onRequestDeleteRoute?: (route: MyRoute) => void;
}) {
  const text = useUiText();
  const selectableDay = getSelectableRouteDay(route, todayKey);
  const shouldShowStartAction =
    onRequestStartRoute && canRequestRouteStart(route);
  const progressPercent = getRouteProgressPercent(route);
  const skippedStopCount = getRouteSkippedStopCount(route);

  return (
    <article className="w-full rounded-2xl bg-white dark:bg-[#071f1d] px-4 py-3 text-left transition hover:border-brand-200 hover:bg-brand-50/40">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => {
            if (selectableDay) {
              onSelectDay(route, selectableDay);
            }
          }}
          disabled={!selectableDay}
          className="flex min-w-0 flex-1 items-center gap-3 text-left transition active:scale-[0.99] disabled:cursor-default disabled:opacity-70"
        >
          <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-brand-50 text-xl text-brand-700">
            <MdRoute />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              {hideTimelineBadge ? null : (
                <span className={`rounded-full px-2 py-1 text-xs font-bold ${route.startedAt ? "bg-brand-700 text-white" : "bg-amber-100 text-amber-900"}`}>
                  {getRouteTimelineLabel(route, todayKey, text)}
                </span>
              )}
              {isRouteShared(route) ? <SharedRouteStatusBadge /> : null}
            </div>
            <p className="mt-1.5 text-base font-bold text-brand-900 dark:text-brand-100">
              {getRouteTitle(route, text)}
            </p>
            <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-slate-500">
              <MdOutlineCalendarToday className="shrink-0 text-sm" />
              {getRouteSubtitle(route, text)}
            </p>
          </div>
        </button>
        {shouldShowStartAction ? (
          <button
            type="button"
            onClick={() => onRequestStartRoute?.(route)}
            className="inline-flex h-11 shrink-0 items-center gap-1 rounded-full bg-brand-700 px-3 text-xs font-black text-white shadow-sm transition active:scale-95"
          >
            <MdPlayArrow className="text-base" />
            {text.myRouteCard.start}
          </button>
        ) : null}
        {onRequestDeleteRoute ? (
          <button
            type="button"
            aria-label={`${getRouteTitle(route, text)} ${text.myRoute.delete}`}
            onClick={() => onRequestDeleteRoute(route)}
            className="flex size-11 shrink-0 items-center justify-center rounded-full text-lg text-slate-500 dark:text-slate-300 transition hover:bg-rose-50 active:scale-95"
          >
            <MdDeleteOutline />
          </button>
        ) : null}
      </div>

      {skippedStopCount > 0 ? (
        <p className="mt-2 text-xs font-bold text-slate-500">
          {text.myRouteCard.visitedSkippedCount(route.completedStopCount, skippedStopCount)}
        </p>
      ) : null}
      <div className="mt-3 masil-progress">
        <div
          style={{ width: `${progressPercent}%` }}
        />
      </div>
    </article>
  );
}

function MyRouteCard({
  route,
  variant = "featured",
  hideTimelineBadge = false,
  onSelectDay,
  onRequestStartRoute,
  onRequestAppendDay,
  onRequestDeleteRoute,
  historyAction,
}: MyRouteCardProps) {
  const text = useUiText();
  const todayKey = getTodayDateKey();

  if (variant === "upcoming") {
    return (
      <MyRouteUpcomingCard
        route={route}
        todayKey={todayKey}
        onSelectDay={onSelectDay}
        onRequestStartRoute={onRequestStartRoute}
        onRequestDeleteRoute={onRequestDeleteRoute}
      />
    );
  }

  if (variant === "compact") {
    return (
      <MyRouteCompactCard
        route={route}
        todayKey={todayKey}
        hideTimelineBadge={hideTimelineBadge}
        onSelectDay={onSelectDay}
        onRequestStartRoute={onRequestStartRoute}
        onRequestDeleteRoute={onRequestDeleteRoute}
      />
    );
  }

  if (variant === "history") {
    return (
      <MyRouteHistoryCard
        route={route}
        todayKey={todayKey}
        onSelectDay={onSelectDay}
        onRequestDeleteRoute={onRequestDeleteRoute}
        historyAction={historyAction}
      />
    );
  }

  const todayRouteDay = getTodayRouteDay(route, todayKey);
  const sortedDays = getSortedRouteDays(route);
  const visibleDays = todayRouteDay
    ? sortedDays.filter((day) => day.id !== todayRouteDay.id).slice(0, 3)
    : sortedDays.slice(0, 4);
  const visibleDayCount = visibleDays.length + (todayRouteDay ? 1 : 0);
  const extraDayCount = Math.max(0, route.tripDays - visibleDayCount);
  const statusLabel = getRouteTimelineLabel(route, todayKey, text);
  const shouldShowStartAction =
    onRequestStartRoute && canRequestRouteStart(route);

  return (
    <article className="rounded-2xl bg-white p-4 dark:bg-[#071f1d]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            {hideTimelineBadge ? null : (
              <span
                className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                  route.startedAt
                    ? "bg-brand-700 text-white"
                    : "bg-amber-100 text-amber-900"
                }`}
              >
                {statusLabel}
              </span>
            )}
            {isRouteShared(route) ? <SharedRouteStatusBadge /> : null}
          </div>
          <h2 className="mt-2 truncate text-lg font-bold tracking-tight text-brand-900 dark:text-brand-100">
            {getRouteTitle(route, text)}
          </h2>
          <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-slate-500">
            <MdOutlineCalendarToday className="shrink-0 text-sm" />
            {getRouteSubtitle(route, text)}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {shouldShowStartAction ? (
            <button
              type="button"
              onClick={() => onRequestStartRoute?.(route)}
              className="inline-flex h-11 items-center gap-1 whitespace-nowrap rounded-full bg-brand-700 px-3 text-xs font-black text-white shadow-sm transition active:scale-95"
            >
              <MdPlayArrow className="text-base" />
              {text.myRouteCard.startTravel}
            </button>
          ) : null}
          {onRequestDeleteRoute ? (
            <button
              type="button"
              aria-label={`${getRouteTitle(route, text)} ${text.myRoute.delete}`}
              onClick={() => onRequestDeleteRoute(route)}
              className="flex size-11 items-center justify-center rounded-full text-lg text-slate-500 dark:text-slate-300 transition hover:bg-rose-50 active:scale-95"
            >
              <MdDeleteOutline />
            </button>
          ) : null}
        </div>
      </div>

      <div className="mt-4 space-y-2">
        {todayRouteDay ? (
          <TodayRouteDayCard
            day={todayRouteDay}
            onSelect={() => onSelectDay(route, todayRouteDay)}
          />
        ) : null}

        {todayRouteDay && (visibleDays.length > 0 || onRequestAppendDay) ? (
          <div className="space-y-2">
            <div className="flex items-center justify-between px-1 pt-1">
              <p className="text-xs font-black text-slate-500">
                {text.myRouteCard.remainingDays}
              </p>
            </div>
            <div className="scrollbar-hide -mx-1 overflow-x-auto px-1">
              <div className="flex w-max gap-2 pr-1">
                {visibleDays.map((day) => (
                  <MyRouteDayMiniItem
                    key={day.id}
                    day={day}
                    dayState={getRouteDayState(day, todayKey)}
                    onSelect={() => onSelectDay(route, day)}
                  />
                ))}
                {onRequestAppendDay ? (
                  <button
                    type="button"
                    onClick={() => onRequestAppendDay(route)}
                    className="flex w-36 shrink-0 flex-col items-center justify-center rounded-2xl border border-dashed border-brand-300 bg-brand-50 px-3 py-3 text-xs font-black text-brand-700 transition hover:bg-brand-100 active:scale-[0.99]"
                  >
                    <MdAdd className="text-xl" />
                    {text.myRouteCard.addDay}
                  </button>
                ) : null}
              </div>
            </div>
          </div>
        ) : visibleDays.length > 0 ? (
          <div className="space-y-2">
            {visibleDays.map((day) => (
              <MyRouteDayItem
                key={day.id}
                day={day}
                dayState={getRouteDayState(day, todayKey)}
                onSelect={() => onSelectDay(route, day)}
              />
            ))}
          </div>
        ) : null}
        {extraDayCount > 0 ? (
          <div className="flex h-10 items-center gap-2 rounded-xl bg-brand-50 px-3 text-xs font-bold text-brand-700">
            <MdOutlinePlace className="text-base" />
            {text.myRouteCard.moreDays(extraDayCount)}
          </div>
        ) : null}
        {!todayRouteDay && onRequestAppendDay ? (
          <button
            type="button"
            onClick={() => onRequestAppendDay(route)}
            className="flex h-11 w-full items-center justify-center gap-1.5 rounded-2xl border border-dashed border-brand-300 bg-brand-50 text-xs font-black text-brand-700 transition hover:bg-brand-100 active:scale-[0.99]"
          >
            <MdAdd className="text-lg" />
            {text.myRouteCard.addDay}
          </button>
        ) : null}
      </div>
    </article>
  );
}

export default MyRouteCard;
