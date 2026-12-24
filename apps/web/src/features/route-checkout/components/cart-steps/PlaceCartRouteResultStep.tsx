/**
 * 사용 위치: 일정 만들기 → 추천 경로 결과
 *
 * 담은 장소와 일정 조건으로 만든 DAY별 경로를 표시하고 출발지·장소 순서·체류시간·DAY 구성을 draft로 편집한다.
 * 이동시간 조회와 재계산은 편집 Hook에, 새 경로 저장 또는 기존 경로 DAY 추가는 저장 Hook에 맡기며 중복 장소와 날짜 충돌을 안내한다.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { LuArrowUpDown, LuUndo2 } from "react-icons/lu";
import { routeApi } from "@/api/routeApi";
import { createPlaceDuplicateKeySet } from "@/lib/placeDuplicate";
import {
  getMapSheetPlaceStaySummaryKey,
  mapSheetPlaceToPlaceSnapshotInput,
  resolvePlaceStaySummaryForDisplay,
  type PlaceStaySummaryPreview,
} from "@/lib/routePlaceSnapshot";
import { useUiToastStore } from "@/stores/uiToastStore";
import { useAppLanguageStore } from "@/stores/appLanguageStore";
import { formatRouteDistance } from "../../models/routeMapModel";
import { useUiText } from "@/lib/uiText";
import { useRouteCheckout } from "../../hooks/useRouteCheckout";
import { useRouteCheckoutSave } from "../../hooks/useRouteCheckoutSave";
import PlaceCartRouteDayCard from "./PlaceCartRouteDayCard";
import { moveRouteVisit, type RouteEditSnapshot } from "../../models/routeResultEditorState";
import StartLocationPickerPopup from "./StartLocationPickerPopup";
import { useRouteResultEditor } from "../../hooks/useRouteResultEditor";
import { formatRouteClock } from "../../models/routeDayCardModel";
import type { SavedPlaceItem } from "@/stores/placeCartStore";
import type { MapSheetPlace } from "@/types/place";
import type {
  PlannedRouteDay,
  RoutePlaceSearch,
  RouteStartLocation,
} from "../../models/routePlanTypes";

type PlaceCartRouteResultStepProps = {

  savedPlaces: SavedPlaceItem[];

  candidatePlaces: MapSheetPlace[];
  /** 새 추천 계산 전 결과 편집기에 먼저 적용할 기존 일정 */
  initialRoutePlan?: PlannedRouteDay[] | null;

  currentLocation: RouteStartLocation | null;

  onClose: () => void;

  onClearPlaces: () => void;

  onRequestSearchPlace: (search: RoutePlaceSearch) => void;
};

function isSameRouteDay(left: PlannedRouteDay, right: PlannedRouteDay) {
  if (
    left.startLocation?.lat !== right.startLocation?.lat ||
    left.startLocation?.lng !== right.startLocation?.lng ||
    left.items.length !== right.items.length
  ) {
    return false;
  }

  return left.items.every(
    (item, index) => item.place.id === right.items[index]?.place.id
  );
}

function PlaceCartRouteResultStep({
  savedPlaces,
  candidatePlaces,
  initialRoutePlan,
  currentLocation,
  onClose,
  onClearPlaces,
  onRequestSearchPlace,
}: PlaceCartRouteResultStepProps) {
  const text = useUiText();
  const english = useAppLanguageStore(state => state.language === "en");
  const [beforeOrder, setBeforeOrder] = useState<RouteEditSnapshot | null>(null);
  const isOrderEditing = beforeOrder !== null;
  const {
    appendTarget,
    editorState,
    setEditorState,
    isSavingRoute,
    isRouteSaveInFlight,
    travelStartDate,
    tripDays,
    setStep,
    dailyStartMinutes,
    scheduleEndMinutes,
    tempo,
    isScheduleValid,
  } = useRouteCheckout();
  const {
    routePlan,
    comparisonRoutePlan,
    delta,
    canUndo,
    undoRouteEdits,
    draft,
    restoreOrderDraft,
    isRouteEditDirty,
    isRouteTravelLoading,
    hasRouteTravelFallback,
    routeTravelLoadingDays,
    routeTravelFallbackDays,
    handleChangeStayMinutes,
    handleChangeDayStartLocation,
    handleInsertPlace,
    handleRemoveRoutePlace,
    handleReorderRoutePlan,
    handleApplyRouteEdits,
    handleCancelRouteEdits,
  } = useRouteResultEditor({
    applyImmediately: !isOrderEditing,
    initialEditorState: editorState,
    onEditorStateChange: setEditorState,
    savedPlaces,
    initialRoutePlan,
    travelStartDate,
    tripDays,
    dailyStartMinutes,
    dailyEndMinutes: scheduleEndMinutes,
    tempo,
    isScheduleValid,
    currentLocation,
    isRouteSaveInFlight,
  });
  // 마지막 장소가 이동하면 출발 DAY의 편집기가 사라지므로 결과 화면에서 안내한다.
  const [dayMove, setDayMove] = useState<{ title: string; day: number; first: boolean } | null>(null);
  useEffect(() => {
    if (!dayMove) return;
    const timer = window.setTimeout(() => setDayMove(null), 2200);
    return () => window.clearTimeout(timer);
  }, [dayMove]);

  const scrollRef = useRef<HTMLDivElement>(null);
  const [startLocationDayNumber, setStartLocationDayNumber] =
    useState<number | null>(null);
  const startLocationDay =
    routePlan.find((day) => day.day === startLocationDayNumber) ?? null;
  const pickerStartLocation =
    startLocationDay?.startLocation ??
    currentLocation ??
    startLocationDay?.items[0]?.place ??
    null;
  const hasOverSchedule = routePlan.some((day) =>
    day.items.some((item) => item.isOverSchedule)
  );
  const savedDayCount = routePlan.filter(day => day.items.length > 0).length;
  const hasEditableRoute = savedDayCount > 0;
  const { handleSaveRoute } = useRouteCheckoutSave({
    input: {
      routePlan,
      travelStartDate,
      tripDays,
      dailyStartMinutes,
      scheduleEndMinutes,
      startLocation: currentLocation,
    },
    canSave: !isRouteTravelLoading && !isOrderEditing && !isRouteEditDirty,
    onClose,
    onClearPlaces,
    onChooseDate: () => {
      setDayMove(null);
      setBeforeOrder(null);
      setStep("schedule");
    },
  });
  const routePlanPlaces = useMemo(() => {
    const usedKeys = new Set<string>();

    return routePlan
      .flatMap((day) => day.items.map((item) => item.place))
      .filter((place) => {
        const key = getMapSheetPlaceStaySummaryKey(place);

        if (usedKeys.has(key)) {
          return false;
        }

        usedKeys.add(key);
        return true;
      });
  }, [routePlan]);
  const routePlanPlaceSummaryKey = routePlanPlaces
    .map(getMapSheetPlaceStaySummaryKey)
    .join("::");
  const placeStaySummariesQuery = useQuery({
    queryKey: ["checkout-place-stay-summaries", routePlanPlaceSummaryKey],
    enabled: routePlanPlaces.length > 0,
    queryFn: async () => {
      const result = await routeApi.placeStaySummaries(
        routePlanPlaces.map(mapSheetPlaceToPlaceSnapshotInput)
      );
      return result.placeStaySummaries;
    },
    staleTime: 1000 * 60 * 30,
    gcTime: 1000 * 60 * 60,
  });
  const placeStaySummaryByPlaceId = useMemo(() => {
    const summaryMap = new Map<string, PlaceStaySummaryPreview>();

    routePlanPlaces.forEach((place, index) => {
      const summary = resolvePlaceStaySummaryForDisplay(
        place,
        placeStaySummariesQuery.data?.[index]
      );

      if (summary) {
        summaryMap.set(place.id, summary);
      }
    });

    return summaryMap;
  }, [placeStaySummariesQuery.data, routePlanPlaces]);
  const excludedPlaceKeys = [
    ...createPlaceDuplicateKeySet(
      routePlan.flatMap((day) => day.items.map((item) => item.place))
    ),
  ];
  const getBaselineDay = (dayNumber: number) =>
    comparisonRoutePlan.find((day) => day.day === dayNumber) ?? null;
  const startOrderEditing = () => {
    if (
      isRouteSaveInFlight() ||
      !hasEditableRoute ||
      isRouteTravelLoading ||
      isOrderEditing
    ) {
      return;
    }

    setBeforeOrder(draft);
  };
  const finishOrderEditing = () => {
    if (isRouteSaveInFlight() || isRouteTravelLoading || (!isOrderEditing && !isRouteEditDirty)) {
      return;
    }

    handleApplyRouteEdits();
    setDayMove(null);
    setBeforeOrder(null);
  };
  const getComparisonDay = (day: PlannedRouteDay) => {
    const baselineDay = getBaselineDay(day.day);

    if (!baselineDay || isSameRouteDay(day, baselineDay)) {
      return null;
    }

    return baselineDay;
  };
  const handleReorderDayItems = (
    dayNumber: number,
    nextItems: PlannedRouteDay["items"]
  ) => {
    handleReorderRoutePlan(
      routePlan.map((day) =>
        day.day === dayNumber
          ? {
              ...day,
              items: nextItems,
            }
          : day
      )
    );
  };
  const handleMovePlaceToDay = (
    sourceDay: number,
    placeId: string,
    targetDayNumber: number,
    position: "first" | "last"
  ) => {
    const result = moveRouteVisit(routePlan, sourceDay, placeId, targetDayNumber, position);
    if (!result) return;
    if (result === "duplicate") {
      useUiToastStore.getState().showToast(
        english ? `Already on Day ${targetDayNumber}.` : `DAY ${targetDayNumber}에 이미 있는 장소예요.`
      );
      return;
    }
    const { movedItem, nextRoutePlan } = result;
    handleReorderRoutePlan(nextRoutePlan);
    if (!isRouteSaveInFlight()) {
      setDayMove({ title: movedItem.place.title, day: targetDayNumber, first: position === "first" });
    }
  };

  if (!tempo) {
    return null;
  }

  // 이전 버전이나 편집 도중 복원한 미적용 초안도 완료·취소로 정리한다.
  const cancelEditing = () => {
    if (isRouteSaveInFlight()) return;
    if (beforeOrder) restoreOrderDraft(beforeOrder);
    else handleCancelRouteEdits();
    setDayMove(null);
    setBeforeOrder(null);
  };
  const showUndo = !isOrderEditing && canUndo;
  const showChanges = (isRouteEditDirty || showUndo) && (delta?.minutes || delta?.meters);
  const handleOpenDayStartLocation = (dayNumber: number) => {
    if (isRouteSaveInFlight() || isRouteTravelLoading) {
      return;
    }
    setStartLocationDayNumber(dayNumber);
  };
  return (
    <div className="flex min-h-0 flex-1 flex-col bg-paper dark:bg-slate-950">
      <div ref={scrollRef} className="scrollbar-hide min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {routePlan.length > 1 && (
          <nav className="scrollbar-hide sticky top-0 z-10 flex gap-2 overflow-x-auto border-b border-brand-100 bg-paper px-4 dark:border-slate-800 dark:bg-slate-950">
            {routePlan.map(d => (
              <button key={d.day} type="button" className="min-h-11 shrink-0 px-2 active:bg-brand-100 dark:active:bg-slate-800 text-sm font-semibold text-brand-700"
                onClick={() => scrollRef.current?.querySelector(`[data-itinerary-day="${d.day}"]`)?.scrollIntoView({ block: "start" })}>
                DAY {d.day}
              </button>
            ))}
          </nav>
        )}
        <div className="route-checkout-step-enter">
          {appendTarget && <p className="mx-5 mt-3 text-sm text-brand-700">{text.cart.appendResultDescription(appendTarget.routeTitle)}</p>}
          {!isRouteTravelLoading && hasOverSchedule ? (
            <div className="bg-amber-50 px-5 py-2 text-xs leading-5 text-amber-800 dark:bg-amber-950 dark:text-amber-200">
              {text.cart.overScheduleWarning(formatRouteClock(scheduleEndMinutes))}
            </div>
          ) : null}

          {!isRouteTravelLoading && hasRouteTravelFallback ? (
            <div className="bg-amber-50 px-5 py-2 text-xs leading-5 text-amber-800 dark:bg-amber-950 dark:text-amber-200">
              {text.cart.routeTravelFallbackWarning}
            </div>
          ) : null}

          <div
            className="divide-y divide-brand-200 dark:divide-slate-700"
            aria-busy={isRouteTravelLoading}
            inert={isRouteTravelLoading}
          >
            {routePlan.map((day) => (
              <PlaceCartRouteDayCard
                key={day.day}
                day={day}
                routePlan={routePlan}
                isOrderEditing={isOrderEditing}
                isTravelTimeEstimated={routeTravelFallbackDays.includes(day.day)}
                isTravelTimeLoading={routeTravelLoadingDays.includes(day.day)}
                comparisonDay={getComparisonDay(day)}
                candidatePlaces={candidatePlaces}
                excludedPlaceKeys={excludedPlaceKeys}
                placeStaySummaryByPlaceId={placeStaySummaryByPlaceId}
                onChangeStayMinutes={handleChangeStayMinutes}
                onChangeStartLocation={handleOpenDayStartLocation}
                onInsertPlace={handleInsertPlace}
                onRemovePlace={handleRemoveRoutePlace}
                onReorderDayItems={handleReorderDayItems}
                onMovePlaceToDay={handleMovePlaceToDay}
                onRequestSearchPlace={(request) =>
                  onRequestSearchPlace({
                    places: routePlan.flatMap((day) => day.items.map((item) => item.place)),
                    insert: (place) => handleInsertPlace(request, place),
                  })
                }
              />
            ))}
          </div>
        </div>
      </div>

      <footer className="relative app-safe-area-footer shrink-0 border-t border-brand-100 px-4 py-3 dark:border-slate-700">
        <div role="status" aria-atomic="true" className="pointer-events-none absolute inset-x-4 bottom-full z-20 mb-2 flex justify-center">
          {dayMove && (
            <div data-route-move-notice key={dayMove.day}
              className="flex min-w-0 items-center gap-2 rounded-2xl bg-brand-800 px-4 py-3 text-xs text-white shadow-lg dark:ring-1 dark:ring-emerald-300">
              <span className="truncate">{dayMove.title}</span>
              <strong className="shrink-0">
                {english
                  ? `Moved to ${dayMove.first ? "start" : "end"} of DAY ${dayMove.day}`
                  : `DAY ${dayMove.day} 맨 ${dayMove.first ? "앞으로" : "뒤로"} 옮겼어요`}
              </strong>
            </div>
          )}
        </div>
        {hasEditableRoute && savedDayCount < routePlan.length && (
          <p role="status" className="mb-2 text-center text-[13px] font-medium text-brand-800 dark:text-brand-100">
            {english
              ? `Empty days are skipped. The trip will be saved as ${text.cart.dayCount(savedDayCount)}.`
              : `빈 날짜를 빼고 첫날부터 ${savedDayCount}일 일정으로 저장돼요.`}
          </p>
        )}
        {isRouteTravelLoading && (
          <div role="status" className="mb-2 text-center text-[13px] font-medium text-brand-700">
            {text.cart.routeTravelCalculatingDescription}
            <div aria-hidden="true" className="masil-progress is-pending mx-auto mt-1 max-w-48"><span /></div>
          </div>
        )}
        {!isRouteTravelLoading && (showUndo || Boolean(showChanges)) && (
          <div className="mb-1 flex min-h-9 flex-wrap items-center justify-between gap-x-2 text-xs font-semibold text-brand-700">
            <div role="status" className="flex flex-wrap gap-x-3 tabular-nums">
              {delta && delta.minutes !== 0 && (
                <span>{text.dayRoute.totalDuration} {delta.minutes > 0 ? "+" : "−"}{text.dayRoute.minutes(Math.abs(delta.minutes))}</span>
              )}
              {delta && delta.meters !== 0 && (
                <span>{english ? "Straight line" : "직선거리"} {delta.meters > 0 ? "+" : "−"}{formatRouteDistance(Math.abs(delta.meters))}</span>
              )}
            </div>
            {showUndo && (
              <button type="button" onClick={() => { setDayMove(null); undoRouteEdits(); }} disabled={isSavingRoute}
                className="ml-auto inline-flex min-h-11 items-center gap-1 whitespace-nowrap disabled:opacity-40">
                <LuUndo2 size={16} aria-hidden />
                {text.cart.cancelChanges}
              </button>
            )}
          </div>
        )}
        {isOrderEditing || isRouteEditDirty ? (
          <div className="grid grid-cols-[1fr_1.45fr] gap-3">
            <button type="button" disabled={isSavingRoute || isRouteTravelLoading}
              className="min-h-12 rounded-2xl bg-brand-100 font-bold text-brand-800 dark:bg-slate-800"
              onClick={cancelEditing}>
              {text.common.cancel}
            </button>
            <button type="button" disabled={isSavingRoute || isRouteTravelLoading}
              onClick={finishOrderEditing} className="min-h-12 rounded-2xl bg-brand-800 font-bold text-white disabled:opacity-50">
              {text.cart.finishOrderEditing}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-[1fr_1.45fr] gap-3">
            <button
              type="button"
              onClick={startOrderEditing}
              disabled={isSavingRoute || isRouteTravelLoading || !hasEditableRoute}
              className="inline-flex items-center justify-center gap-1.5 min-h-12 whitespace-nowrap rounded-2xl bg-brand-100 dark:bg-slate-800 px-1 py-3 text-sm font-bold text-brand-700 disabled:opacity-40"
            >
              <LuArrowUpDown className="shrink-0 text-lg" />
              {text.cart.editOrder}
            </button>
            <button
              type="button"
              onClick={handleSaveRoute}
              disabled={
                isSavingRoute || isRouteTravelLoading || !hasEditableRoute
              }
              className="min-h-12 rounded-2xl bg-brand-800 px-2 py-3 text-[15px] font-bold text-white disabled:opacity-40"
            >
              {isSavingRoute
                ? text.cart.saving
                : isRouteTravelLoading
                  ? text.dayRoute.routeCalculating
                  : appendTarget
                    ? text.cart.addDay
                    : text.cart.saveToMyRoutes}
            </button>
          </div>
        )}
      </footer>


      {startLocationDay && pickerStartLocation ? (
        <StartLocationPickerPopup
          key={startLocationDay.day}
          title={text.cart.dayStartLocationTitle(startLocationDay.day)}
          routePlan={[startLocationDay]}
          initialLocation={pickerStartLocation}
          onClose={() => {
            if (!isRouteSaveInFlight()) setStartLocationDayNumber(null);
          }}
          onApply={(location) => {
            if (isRouteSaveInFlight()) return false;
            handleChangeDayStartLocation(startLocationDay.day, location);
          }}
        />
      ) : null}
    </div>
  );
}

export default PlaceCartRouteResultStep;
