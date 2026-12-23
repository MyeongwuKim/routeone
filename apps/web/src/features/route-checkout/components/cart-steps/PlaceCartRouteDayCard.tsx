/**
 * 사용 위치: 추천 루트 결과 화면 → DAY별 일정 카드
 * 용도: 해당 날짜의 출발 위치와 장소 순서, 체류시간을 보여주고 편집한다.
 * 계산 중 로딩 표시는 결과 화면에서 한 번만 담당한다.
 */
import { useMemo, useState } from "react";
import { LuList, LuMap, LuMapPin } from "react-icons/lu";
import { useAppLanguageStore } from "@/stores/appLanguageStore";
import { useRouteCheckout } from "../../hooks/useRouteCheckout";
import { recalculateRouteDay } from "../../utils/routePlanBuilder";
import { RouteOrderEditor } from "./RouteOrderEditor";
import { RouteInlineMap } from "./RouteInlineMap";
import { RouteDayHeading } from "./RouteDayHeading";
import { AppLoadingCard } from "@/components/feedback/AppLoadingOverlay";
import { useUiText } from "@/lib/uiText";
import type { MapSheetPlace } from "@/types/place";
import { PlaceCartRouteItemSheet, StayMinutesPopup } from "./RouteDayDialogs";
import { RouteBreakPanel } from "./RouteBreakPanel";
import { RouteDayTimeline } from "./RouteDayTimeline";
import PlaceCartRouteInsertSheet from "./PlaceCartRouteInsertSheet";
import PlaceCartRouteMapPopup from "./PlaceCartRouteMapPopup";
import {
  getRouteDurationText,
  type PlaceStaySummaryPreview,
} from "../../models/routeDayCardModel";
import type {
  PlannedRouteDay,
  PlannedRouteItem,
  RouteInsertRequest,
} from "../../models/routePlanTypes";

type PlaceCartRouteDayCardProps = {

  day: PlannedRouteDay;

  routePlan: PlannedRouteDay[];

  isOrderEditing: boolean;

  isTravelTimeEstimated: boolean;

  isTravelTimeLoading: boolean;

  comparisonDay?: PlannedRouteDay | null;

  candidatePlaces: MapSheetPlace[];

  excludedPlaceKeys: string[];

  placeStaySummaryByPlaceId: Map<string, PlaceStaySummaryPreview>;

  onChangeStayMinutes: (placeId: string, minutes: number) => void;

  onChangeStartLocation: (dayNumber: number) => void;

  onInsertPlace: (request: RouteInsertRequest, place: MapSheetPlace) => void;

  onRemovePlace: (placeId: string) => void;

  onReorderDayItems: (dayNumber: number, nextItems: PlannedRouteItem[]) => void;

  onMovePlaceToDay: (
    sourceDay: number,
    placeId: string,
    targetDayNumber: number,
    position: "first" | "last"
  ) => void;

  onRequestSearchPlace: (request: RouteInsertRequest) => void;
};

function PlaceCartRouteDayCard({
  day,
  routePlan,
  isOrderEditing,
  isTravelTimeEstimated,
  isTravelTimeLoading,
  comparisonDay,
  candidatePlaces,
  excludedPlaceKeys,
  placeStaySummaryByPlaceId,
  onChangeStayMinutes,
  onChangeStartLocation,
  onInsertPlace,
  onRemovePlace,
  onReorderDayItems,
  onMovePlaceToDay,
  onRequestSearchPlace,
}: PlaceCartRouteDayCardProps) {
  const text = useUiText();
  const [isRouteMapOpen, setIsRouteMapOpen] = useState(false);
  const [insertRequest, setInsertRequest] =
    useState<RouteInsertRequest | null>(null);
  const [selectedItem, setSelectedItem] = useState<PlannedRouteItem | null>(
    null
  );
  const [stayMinutesItem, setStayMinutesItem] =
    useState<PlannedRouteItem | null>(null);
  const english = useAppLanguageStore(state => state.language === "en");
  const { dailyStartMinutes, scheduleEndMinutes, tempo, startLocation, startLocationSource } = useRouteCheckout();
  const sameStart = day.startLocation && day.startLocation.lat === startLocation?.lat &&
    day.startLocation.lng === startLocation.lng;
  const origin = sameStart && startLocationSource ? startLocationSource : "map";
  const [showMap, setShowMap] = useState(false);
  const [previewItems, setPreviewItems] = useState<PlannedRouteItem[] | null>(null);
  const index = routePlan.findIndex(other => other.day === day.day);
  const previousDay = routePlan[index - 1] ?? null;
  const nextDay = routePlan[index + 1] ?? null;
  // 손을 놓기 전에는 새 도로 조회 없이 이미 계산한 체류 시간과 거리 추정치만 사용한다.
  const previewDay = useMemo(() => {
    if (!previewItems || !tempo || !isOrderEditing) return day;
    return recalculateRouteDay({
      day: { ...day, items: previewItems }, dailyStartMinutes,
      dailyEndMinutes: scheduleEndMinutes, tempo, currentLocation: day.startLocation,
      stayOverrides: {},
    });
  }, [day, previewItems, tempo, dailyStartMinutes, scheduleEndMinutes, isOrderEditing]);
  const firstTravel = day.items[0]?.travelMinutesFromPrevious ?? 0;
  const moveFromDay = (placeId: string, target: number, position: "first" | "last") =>
    onMovePlaceToDay(day.day, placeId, target, position);
  const sectionTitle = isOrderEditing ? (english ? "Edit order" : "순서 바꾸기")
    : (english ? "Itinerary" : "방문 순서");
  const tab = "inline-flex min-h-12 items-center gap-1 border-b-2 text-[13px] font-semibold";
  const selected = "border-brand-700 text-brand-700 dark:border-brand-300";
  const inactive = "border-transparent text-slate-500 dark:text-slate-300";

  return (
    <section data-itinerary-day={day.day} className="scroll-mt-12 text-brand-900">
      <RouteDayHeading day={previewDay} start={dailyStartMinutes} multiple={routePlan.length > 1} preview={previewDay !== day} />
      {day.items.length > 0 ? (
        <>
          <div className="flex items-center gap-3 border-b border-brand-100 px-4 min-[370px]:px-5 dark:border-slate-700">
            <h4 className="mr-auto text-base font-bold">{sectionTitle}</h4>
            <button type="button" className={`${tab} ${!showMap ? selected : inactive}`}
              aria-pressed={!showMap} onClick={() => setShowMap(false)}>
              <LuList size={17} />{english ? "List" : "목록"}
            </button>
            <button type="button" className={`${tab} ${showMap ? selected : inactive}`}
              aria-expanded={showMap} onClick={() => setShowMap(!showMap)}>
              <LuMap size={16} />{english ? "Map" : "지도"}
            </button>
          </div>
          {showMap && <RouteInlineMap day={previewDay} onSelect={setSelectedItem}
            onExpand={() => setIsRouteMapOpen(true)} comparison={Boolean(comparisonDay)} />}
          <div className="px-3 pt-3 pb-4 min-[370px]:px-5">
            {(day.startLocation || isOrderEditing) && (
              <div className="flex min-h-8 items-center justify-between gap-2 text-[13px] text-brand-700">
                <span className="inline-flex items-center gap-1 pl-[46px] max-[360px]:pl-0">
                  <LuMapPin size={22} />{day.startLocation ? text.cart.startLocationSource[origin] : text.cart.startLocationLabel}
                </span>
                <button type="button" disabled={isTravelTimeLoading} aria-label={text.cart.dayStartLocationTitle(day.day)}
                  className="min-h-11 shrink-0 font-semibold" onClick={() => onChangeStartLocation(day.day)}>{text.cart.changeOnMap}</button>
              </div>
            )}
            {firstTravel >= 60 && <p className="my-2 text-xs leading-5 text-amber-800 dark:text-amber-300">
              {text.cart.firstPlaceTravelWarning(getRouteDurationText(firstTravel, text))}
            </p>}
            <RouteBreakPanel day={day} hidden={isOrderEditing || isTravelTimeLoading}
              candidates={candidatePlaces} excluded={excludedPlaceKeys} onInsert={onInsertPlace} onSearch={onRequestSearchPlace}>
              {suggestion => isOrderEditing ? (
                <RouteOrderEditor day={day} previewDay={previewDay} previousDay={previousDay} nextDay={nextDay}
                  onReorderDayItems={onReorderDayItems} onMovePlaceToDay={moveFromDay}
                  onSelectItem={setSelectedItem} onPreview={setPreviewItems} />
              ) : (
                <RouteDayTimeline day={day} suggestion={suggestion}
                  placeStaySummaryByPlaceId={placeStaySummaryByPlaceId}
                  onRequestStayMinutesEdit={setStayMinutesItem} onSelectItem={setSelectedItem}
                  onRequestInsertPlace={setInsertRequest} />
              )}
            </RouteBreakPanel>
            <div className="mt-2 flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-300">
              <span>{isTravelTimeLoading ? text.dayRoute.travelLoading :
                isTravelTimeEstimated || previewDay !== day ? text.cart.carTravelEstimate : text.cart.carTravelDirections}</span>
              <button type="button" className="inline-flex min-h-11 shrink-0 items-center gap-1 font-bold text-brand-700"
                onClick={() => setIsRouteMapOpen(true)}>
                <LuMap size={15} />{comparisonDay ? text.cart.routeCompare : text.cart.routeView}
              </button>
            </div>
          </div>
        </>
      ) : (
        <div className="m-4">
          <AppLoadingCard title={text.cart.noPlacedPlaces} animation="empty" emptyIcon={LuMapPin} compact />
        </div>
      )}
      {isRouteMapOpen ? (
        <PlaceCartRouteMapPopup
          day={day}
          comparisonDay={comparisonDay ?? null}
          onClose={() => setIsRouteMapOpen(false)}
        />
      ) : null}
      {insertRequest ? (
        <PlaceCartRouteInsertSheet
          request={insertRequest}
          candidatePlaces={candidatePlaces}
          excludedPlaceKeys={excludedPlaceKeys}
          onClose={() => setInsertRequest(null)}
          onSelectPlace={(place, request) => {
            onInsertPlace(request, place);
            setInsertRequest(null);
          }}
          onRequestSearchPlace={() => {
            setInsertRequest(null);
            onRequestSearchPlace(insertRequest);
          }}
        />
      ) : null}
      {selectedItem ? (
        <PlaceCartRouteItemSheet
          item={selectedItem}
          currentDay={day.day}
          routePlan={routePlan}
          averageStaySummary={placeStaySummaryByPlaceId.get(
            selectedItem.place.id
          )}
          onClose={() => setSelectedItem(null)}
          onRemove={onRemovePlace}
          onMovePlaceToDay={moveFromDay}
        />
      ) : null}
      {stayMinutesItem ? (
        <StayMinutesPopup
          item={stayMinutesItem}
          onClose={() => setStayMinutesItem(null)}
          onApply={onChangeStayMinutes}
        />
      ) : null}
    </section>
  );
}

export default PlaceCartRouteDayCard;
