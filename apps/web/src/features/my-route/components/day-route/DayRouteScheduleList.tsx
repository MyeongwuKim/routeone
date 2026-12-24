/** DAY 일정 팝업에서 선택한 날짜의 동선을 보여주고 편집 중에는 여러 날짜를 펼쳐 controller의 순서·방문·시간 편집 동작을 각 행에 연결한다. */
import { useEffect, useRef } from "react";
import { LuFootprints } from "react-icons/lu";
import { useUiText } from "@/lib/uiText";
import { RouteInlineMap } from "@/features/route-checkout/components/cart-steps/RouteInlineMap";
import { getLocalizedDayDateLabel } from "../../utils/dayRouteFormatting";
import DayRouteAccordionItem from "./DayRouteAccordionItem";
import type { DayRoutePopupController } from "../../hooks/useDayRoutePopupController";
import { getRouteDateKey, getTodayDateKey, isSkippedStop } from "../../routeDisplay";
import { getDayRouteStartLocation } from "../../utils/dayRouteStartLocation";

type DayRouteScheduleListProps = {

  controller: DayRoutePopupController["schedule"];
  openAtCurrentDestination?: boolean;
};

function DayRouteScheduleList({
  controller,
  openAtCurrentDestination,
}: DayRouteScheduleListProps) {
  const text = useUiText();
  const scheduleRef = useRef<HTMLDivElement>(null);
  const todayKey = getTodayDateKey();
  const {
    sortedDays,
    activeDay,
    routeMapDayOptions,
    handleOpenMapForDay,
    focusedStopId,
    expandedDayIds,
    stopsByDayId,
    routeStartLocation,
    dailyStartMinutes,
    isOrderEditing,
    activeDropTarget,
    draggedStopId,
    visitSavingStopId,
    staySavingStopId,
    isReadOnly,
    canEditVisitTimes,
    canEditDayStartTime,
    canEditStartLocation,
    isRetrospectiveCompletion,
    isVerificationBypassEnabled,
    canEditVerificationPhoto,
    canToggleVisitStatus,
    canToggleSkipStatus,
    visitEnabledDayIds,
    enableVerificationPhotoPreview,
    isGpsTestEnabled,
    indoorTestTarget,
    gpsTestLocationStopId,
    travelSegmentByKey,
    registerDropZone,
    startDragStop,
    handleMoveStopToDay,
    handleRemoveStopFromLayout,
    handleSelectDay,
    handleRequestDeleteDay,
    setDayStartTimeTarget,
    openStartLocationPicker,
    setStayMinutesEditTarget,
    setVisitTimesEditTarget,
    handleToggleStopVisited,
    handleToggleStopSkipped,
    handleOpenPlaceDetail,
    handleOpenStopDirections,
    handleReplaceVerificationPhoto,
    openIndoorTest,
    setGpsTestTarget,
    setVerificationPhotoPreviewTarget,
  } = controller;

  const selectedRef = useRef<HTMLButtonElement>(null);
  const mapDay = routeMapDayOptions.find(option => option.id === activeDay.id)?.day;
  const selectedStops = stopsByDayId[activeDay.id] ?? [];

  // 긴 일정의 뒤쪽 날짜로 진입해도 선택 버튼이 보이게 한다.
  useEffect(() => {
    selectedRef.current?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [activeDay.id, isOrderEditing]);

  // 펼침 애니메이션이 끝나기 전에는 뒤쪽 장소가 잘릴 수 있어 이동을 기다린다.
  useEffect(() => {
    if (!openAtCurrentDestination) {
      return;
    }

    const destination = scheduleRef.current?.querySelector<HTMLElement>(
      '[aria-current="step"]'
    );
    if (!destination) {
      return;
    }

    const animations =
      destination.closest(".route-day-accordion-enter")?.getAnimations?.() ??
      [];
    let didClose = false;
    void Promise.allSettled(animations.map((animation) => animation.finished))
      .then(() => {
        if (!didClose && destination.isConnected) {
          destination.scrollIntoView({ block: "center" });
          destination.focus({ preventScroll: true });
        }
      });

    return () => {
      didClose = true;
    };
  }, [openAtCurrentDestination]);

  return (
    <>
      {!isOrderEditing && (
        <div className="scrollbar-hide flex shrink-0 gap-1 bg-paper dark:bg-[#061b19] overflow-x-auto px-4 pb-2">
          {sortedDays.map(day => {
            const selected = day.id === activeDay.id;
            return (
              <button
                key={day.id}
                ref={selected ? selectedRef : undefined}
                type="button"
                aria-pressed={selected}
                onClick={() => {
                  if (selected) scheduleRef.current?.scrollTo({ top: 0 });
                  else handleSelectDay(day);
                }}
                className={`flex min-h-11 shrink-0 items-center gap-2 rounded-full px-3.5 text-sm font-bold tabular-nums motion-safe:transition-colors ${selected
                  ? "bg-brand-800 text-white"
                  : "text-slate-600 hover:bg-brand-100/50 dark:text-slate-300 dark:hover:bg-white/10"}`}
              >
                DAY {day.dayIndex}
                <span className="text-[13px] font-medium">{getLocalizedDayDateLabel(day, text)}</span>
              </button>
            );
          })}
        </div>
      )}
      <div key={isOrderEditing ? "edit" : activeDay.id} ref={scheduleRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-paper px-4 py-2 dark:bg-[#061b19]">
        <div className={isOrderEditing ? "divide-y divide-brand-900/10 dark:divide-white/15" : "space-y-4 motion-safe:animate-[routeCheckoutStepEnter_180ms_ease-out]"}>
          {isGpsTestEnabled && indoorTestTarget ? (
            <section className="py-2">
              <div className="flex items-start gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-800 text-xl text-white">
                  <LuFootprints />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-brand-800 dark:text-brand-100">
                    {text.dayRoute.indoorTestTitle}
                  </p>
                  <p className="mt-1 text-[13px] font-medium leading-5 text-slate-600 dark:text-slate-300">
                    {text.dayRoute.indoorTestDescription(
                      indoorTestTarget.stop.place.title
                    )}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={openIndoorTest}
                className="mt-3 min-h-12 w-full rounded-2xl bg-brand-800 px-3 py-3 text-sm font-bold text-white motion-safe:transition motion-safe:active:scale-[0.99]"
              >
                {text.dayRoute.indoorTestAction}
              </button>
            </section>
          ) : null}
          {/* 건너뛴 경유지를 잇는 직선은 실제 이동과 달라 전체 지도만 제공한다. */}
          {!isOrderEditing && mapDay && !selectedStops.some(isSkippedStop) && (
            <RouteInlineMap
              day={mapDay}
              comparison={false}
              onExpand={() => handleOpenMapForDay(activeDay)}
              onSelect={item => {
                const stop = selectedStops.find(candidate => candidate.id === item.id);
                if (stop) handleOpenPlaceDetail(stop);
              }}
            />
          )}
          {sortedDays.map((routeDay, dayPosition) => {
            if (!isOrderEditing && routeDay.id !== activeDay.id) return null;
            const routeDayStops = stopsByDayId[routeDay.id] ?? [];
            const previousDay = sortedDays[dayPosition - 1] ?? null;
            const nextDay = sortedDays[dayPosition + 1] ?? null;

            return (
              <DayRouteAccordionItem
                key={routeDay.id}
                routeDay={routeDay}
                isExpanded={!isOrderEditing || expandedDayIds.has(routeDay.id)}
                orderedStops={routeDayStops}
                startLocation={getDayRouteStartLocation(routeDay, routeStartLocation)}
                dailyStartMinutes={dailyStartMinutes}
                isOrderEditing={isOrderEditing}
                activeDropIndex={
                  activeDropTarget?.dayId === routeDay.id
                    ? activeDropTarget.index
                    : null
                }
                draggedStopId={draggedStopId}
                visitSavingStopId={visitSavingStopId}
                staySavingStopId={staySavingStopId}
                isReadOnly={isReadOnly}
                canEditVisitTimes={canEditVisitTimes}
                canEditDayStartTime={canEditDayStartTime}
                canEditStartLocation={canEditStartLocation}
                canRecordDayStart={
                  canEditDayStartTime &&
                  !routeDay.startedAt &&
                  (isRetrospectiveCompletion ||
                    (getRouteDateKey(routeDay.date) ?? todayKey) < todayKey)
                }
                canEditVerificationPhoto={canEditVerificationPhoto}
                canToggleVisited={
                  canToggleVisitStatus &&
                  (isRetrospectiveCompletion ||
                    isVerificationBypassEnabled ||
                    Boolean(routeDay.startedAt))
                }
                canToggleSkipStatus={canToggleSkipStatus}
                isVisitDateAllowed={visitEnabledDayIds.has(routeDay.id)}
                showActiveDestination={
                  !isReadOnly &&
                  !isRetrospectiveCompletion &&
                  Boolean(routeDay.startedAt) &&
                  visitEnabledDayIds.has(routeDay.id)
                }
                enableVerificationPhotoPreview={
                  enableVerificationPhotoPreview
                }
                isGpsTestEnabled={isGpsTestEnabled}
                gpsTestLocationStopId={gpsTestLocationStopId}
                focusedStopId={focusedStopId}
                travelSegmentByKey={travelSegmentByKey}
                canDeleteDay={isOrderEditing && sortedDays.length > 1}
                previousDay={previousDay}
                nextDay={nextDay}
                onSelect={handleSelectDay}
                onRequestDeleteDay={handleRequestDeleteDay}
                onRequestPlannedStartEdit={(selectedDay) =>
                  setDayStartTimeTarget({
                    routeDay: selectedDay,
                    mode: "planned",
                  })
                }
                onRequestActualStartEdit={(selectedDay) =>
                  setDayStartTimeTarget({
                    routeDay: selectedDay,
                    mode: "actual",
                  })
                }
                onRequestStartLocationEdit={openStartLocationPicker}
                onRegisterDropZone={(index, node) =>
                  registerDropZone(routeDay.id, index, node)
                }
                onStartDrag={(stop, fromIndex, event) => {
                  startDragStop({
                    dayId: routeDay.id,
                    stop,
                    fromIndex,
                    event,
                  });
                }}
                onMoveStopToDay={(stopId, targetDayId) =>
                  handleMoveStopToDay(stopId, routeDay.id, targetDayId)
                }
                onRemoveStop={(stopId) =>
                  handleRemoveStopFromLayout(routeDay.id, stopId)
                }
                onRequestStayMinutesEdit={(stop) => {
                  if (!isReadOnly) {
                    setStayMinutesEditTarget({ routeDay, stop });
                  }
                }}
                onRequestVisitTimesEdit={(stop) => {
                  setVisitTimesEditTarget({ routeDay, stop });
                }}
                onToggleVisited={(stop) =>
                  handleToggleStopVisited(routeDay, stop)
                }
                onToggleSkipped={(stop) => handleToggleStopSkipped(routeDay, stop)}
                onOpenPlace={handleOpenPlaceDetail}
                onOpenDirections={(stop) =>
                  handleOpenStopDirections(routeDay, stop)
                }
                onEditVerificationPhoto={(stop) =>
                  handleReplaceVerificationPhoto({ routeDay, stop })
                }
                onOpenGpsTest={(stop) =>
                  setGpsTestTarget({ routeDay, stop })
                }
                onOpenVerificationPhoto={setVerificationPhotoPreviewTarget}
              />
            );
          })}
        </div>
      </div>
    </>
  );
}

export default DayRouteScheduleList;
