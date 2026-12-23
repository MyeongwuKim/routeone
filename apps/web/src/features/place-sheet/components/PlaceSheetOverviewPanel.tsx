import { lazy, Suspense, useLayoutEffect, useRef, useState } from "react";
import { LuMapPin } from "react-icons/lu";
import { AppLoadingCard } from "@/components/feedback/AppLoadingOverlay";
import PlaceResultCard from "@/components/place/PlaceResultCard";
import { useTourCourseDescription } from "@/hooks/useTourCourseLocalization";
import { localizePlaceCategoryLabel, type UiText } from "@/lib/uiText";
import type { NearbyTouristPlace } from "@/lib/visitKoreaTourApi";
import type { AppLanguage } from "@/stores/appLanguageStore";
import type {
  MapSheetCourseStopDescription,
  MapSheetDirectionOrigin,
} from "@/stores/mapSheetStore";
import type { MapSheetPlace } from "@/types/place";
import type { PlaceSheetData } from "../hooks/usePlaceSheetData";
import {
  formatNearbyDistance,
  getNearbyPlaceCategoryIcon,
  getNearbyPlaceCategoryLabel,
  type PlaceSheetCoordinates,
  type PlaceDirectionMode,
} from "../placeSheetModel";
import PlaceVisitInfo from "./PlaceVisitInfo";
import PlaceDirectionsSection from "./PlaceDirectionsSection";
import {
  NearbyPlacesSkeleton,
  OverviewSkeleton,
  PlaceInfoRow,
  SkeletonBar,
} from "./PlaceSheetPrimitives";

const PlaceTrendChart = lazy(() => import("./PlaceTrendChart"));

type PlaceSheetOverviewPanelProps = {
  appLanguage: AppLanguage;
  visitorPhotos: React.ReactNode;

  /** 추천 코스에서 전달한 방문지 설명. 일반 장소 상세에서는 비어 있다. */
  courseStopDescription: MapSheetCourseStopDescription | null;

  routeMode: PlaceDirectionMode;
  onRouteModeChange: (mode: PlaceDirectionMode) => void;
  onOriginChange: (coordinates: PlaceSheetCoordinates) => void;

  currentLocation: PlaceSheetCoordinates;

  data: PlaceSheetData;

  directionOrigin: MapSheetDirectionOrigin;

  isCurrentLocationLookupPending: boolean;

  isDarkMode: boolean;

  isVisible: boolean;

  onSelectNearbyPlace: (place: NearbyTouristPlace) => void;
  /** 개요 정보와 길찾기 도착지로 표시할 장소 */
  selectedPlace: MapSheetPlace;

  directionsRef: React.RefObject<HTMLDivElement | null>;
  showDirections: boolean;

  text: UiText;
};

/** 실제 네 줄을 넘긴 소개문에만 펼치기를 제공한다. 화면 폭과 글꼴 변경도 반영한다. */
function PlaceDescription({ value, text }: { value: string; text: UiText }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [long, setLong] = useState(false);
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    const measure = () =>
      setLong(node.scrollHeight > 4 * parseFloat(getComputedStyle(node).lineHeight) + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [value]);
  return (
    <>
      <p
        ref={ref}
        className={`whitespace-pre-line break-words text-[15px] leading-7 text-slate-700 dark:text-slate-200 ${expanded ? "" : "line-clamp-4"}`}
      >
        {value}
      </p>
      {long && (
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
          className="min-h-11 text-sm font-bold text-brand-700 dark:text-brand-200"
        >
          {expanded ? text.placeSheet.collapseOverview : text.placeSheet.expandOverview}
        </button>
      )}
    </>
  );
}

function PlaceTrendChartFallback() {
  return (
    <section className="border-t border-brand-100 pt-5 dark:border-brand-400/20">
      <div className="mb-3 flex items-center justify-between gap-3">
        <SkeletonBar className="h-4 w-28" />
        <SkeletonBar className="h-8 w-32" />
      </div>
      <div className="py-2">
        <SkeletonBar className="h-44 w-full" rounded="rounded-xl" />
      </div>
      <SkeletonBar className="mt-3 h-3 w-3/4" />
    </section>
  );
}

function PlaceSheetOverviewPanel({
  appLanguage,
  visitorPhotos,
  courseStopDescription,
  routeMode,
  onRouteModeChange,
  onOriginChange,
  currentLocation,
  data,
  directionOrigin,
  isCurrentLocationLookupPending,
  isDarkMode,
  isVisible,
  onSelectNearbyPlace,
  selectedPlace,
  directionsRef,
  showDirections,
  text,
}: PlaceSheetOverviewPanelProps) {
  const courseDescription = useTourCourseDescription(
    courseStopDescription?.contentId ?? "",
    courseStopDescription?.text ?? "",
    appLanguage,
    isVisible,
  );
  const {
    concentrationTrendError,
    concentrationTrendPoints,
    detailInfoCenter,
    detailOverview,
    isConcentrationTrendLoading,
    isNearbyTouristLoading,
    isRouteLoading,
    isSelectedPlaceDetailReady,
    isTouristAttraction,
    nearbyTouristError,
    nearbyTouristPlaces,
    routeDistanceText,
    routeDurationText,
    routeError,
    routePathPoints,
  } = data;
  return (
    <div
      className={`px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-5 motion-safe:transition-opacity motion-safe:duration-200 ${
        isVisible ? "min-h-0 opacity-100" : "pointer-events-none h-0 overflow-hidden opacity-0"
      }`}
    >
      <div className="space-y-6">
        <PlaceVisitInfo key={selectedPlace.id} data={data} text={text} />
        {detailInfoCenter && <PlaceInfoRow label={text.placeSheet.contact} value={detailInfoCenter} icon="call" />}
        {courseDescription.text ? (
          <section className="border-t border-brand-100 pt-5 dark:border-brand-400/20">
            <h2 className="text-sm font-bold text-brand-700 dark:text-brand-200">
              {text.placeSheet.courseStopHeading}
            </h2>
            <p
              lang={courseDescription.lang}
              className="mt-2 break-words text-sm leading-6 text-slate-700 dark:text-slate-200"
            >
              {courseDescription.text}
            </p>
          </section>
        ) : null}
        {!isSelectedPlaceDetailReady ? (
          <OverviewSkeleton />
        ) : detailOverview ? (
          <div>
            <h2 className="mb-2 text-lg font-bold text-brand-900 dark:text-brand-100">
              {text.placeSheet.detailTitle}
            </h2>
            <PlaceDescription key={selectedPlace.id} value={detailOverview} text={text} />
          </div>
        ) : null}

        {visitorPhotos}

        {showDirections ? (
          <div ref={directionsRef} tabIndex={-1} className="outline-none">
          <PlaceDirectionsSection
            appLanguage={appLanguage}
            routeMode={routeMode}
            onRouteModeChange={onRouteModeChange}
            onOriginChange={onOriginChange}
            walkingRoute={data.walkingRoute}
            currentLocation={currentLocation}
            directionOrigin={directionOrigin}
            isCurrentLocationLookupPending={isCurrentLocationLookupPending}
            isDarkMode={isDarkMode}
            isRouteLoading={isRouteLoading}
            routeDistanceText={routeDistanceText}
            routeDurationText={routeDurationText}
            routeError={routeError}
            routePathPoints={routePathPoints}
            selectedPlace={selectedPlace}
            text={text}
          />
          </div>
        ) : null}

        <Suspense fallback={<PlaceTrendChartFallback />}>
          <PlaceTrendChart
            isDarkMode={isDarkMode}
            points={concentrationTrendPoints}
            isLoading={isConcentrationTrendLoading}
            errorMessage={concentrationTrendError}
            isTouristAttraction={isTouristAttraction}
          />
        </Suspense>

        <section className="border-t border-brand-100 pt-5 dark:border-brand-400/20">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="text-lg font-bold text-brand-900 dark:text-brand-100">
              {text.placeSheet.nearbyTitle}
            </p>
            <span className="rounded-full bg-brand-100 px-2 py-0.5 text-xs font-semibold text-brand-700 dark:bg-brand-400/15 dark:text-brand-200">
              {text.placeSheet.nearbyBadge}
            </span>
          </div>

          {isNearbyTouristLoading ? (
            <NearbyPlacesSkeleton />
          ) : nearbyTouristPlaces.length > 0 ? (
            <div className="space-y-2">
              {nearbyTouristPlaces.map((place) => {
                const thumbnailUrl = place.firstImage || place.secondImage;
                const distanceLabel = formatNearbyDistance(place.distanceM);
                const categoryLabel = localizePlaceCategoryLabel(
                  getNearbyPlaceCategoryLabel(place),
                  text,
                );
                const categoryIcon = getNearbyPlaceCategoryIcon(place);

                return (
                  <PlaceResultCard
                    key={`${place.id}-${place.contentTypeId}`}
                    title={place.title}
                    address={place.address}
                    categoryLabel={categoryLabel}
                    thumbnailUrl={thumbnailUrl}
                    fallbackIcon={categoryIcon}
                    distanceLabel={distanceLabel}
                    surface="tinted"
                    onClick={() => onSelectNearbyPlace(place)}
                  />
                );
              })}
            </div>
          ) : nearbyTouristError ? (
            <div className="rounded-2xl border border-dashed border-brand-200 bg-brand-50 px-3 py-4 text-center text-sm text-slate-500 dark:border-brand-400/30 dark:bg-slate-950/35 dark:text-slate-300">
              {nearbyTouristError}
            </div>
          ) : (
            <AppLoadingCard
              title={text.placeSheet.nearbyEmpty}
              animation="empty"
              emptyIcon={LuMapPin}
              compact
            />
          )}
          <p className="mt-3 text-xs leading-5 text-slate-500 dark:text-slate-400">{text.placeSheet.nearbyFootnote}</p>
        </section>
      </div>
    </div>
  );
}

export default PlaceSheetOverviewPanel;
