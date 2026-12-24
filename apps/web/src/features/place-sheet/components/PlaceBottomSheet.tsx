/**
 * 사용 위치: 홈·여행 화면 → 장소 상세 및 길찾기
 *
 * 용도:
 * 선택한 장소의 정보, 사진, 길찾기를 시트 또는 팝업으로 보여준다.
 *
 * 구조:
 * 출발 위치와 데이터 조회는 전용 훅에 맡기고 상세 영역과 팝업을 조합한다.
 */
import { useEffect, useRef, useState } from "react";
import {
  LuCheck,
  LuMapPin,
  LuNavigation,
  LuShoppingBag,
  LuArrowLeft,
  LuX,
  LuFootprints,
  LuInfo,
  LuSearch,
} from "react-icons/lu";
import { usePlaceSheetLayout } from "../hooks/usePlaceSheetLayout";
import { usePlaceDirectionOrigin } from "../hooks/usePlaceDirectionOrigin";
import { usePlaceSheetData } from "../hooks/usePlaceSheetData";
import {
  buildGoogleImageSearchUrl,
  createMapSheetPlaceFromNearbyPlace,
  getTopRankBadgeStyle,
  type PlaceImageViewerTarget,
  type PlaceDirectionMode,
  type PlaceSheetCoordinates,
} from "../placeSheetModel";
import PlaceImageViewer from "./PlaceImageViewer";
import PlaceDirectionsSection from "./PlaceDirectionsSection";
import PlaceSheetMediaSection, { VisitorPhotos } from "./PlaceSheetMediaSection";
import PlaceSheetOverviewPanel from "./PlaceSheetOverviewPanel";
import { CompactHoursBadge, SkeletonBar } from "./PlaceSheetPrimitives";
import { localizePlaceCategoryLabel, useUiText } from "@/lib/uiText";
import { UI_LAYER_CLASS } from "@/lib/uiLayers";
import { formatFestivalPeriod } from "@/lib/festivalDate";
import type { NearbyTouristPlace } from "@/lib/visitKoreaTourApi";
import { useMapSheetStore, type MapSheetMode } from "@/stores/mapSheetStore";
import { getWalkingRouteText } from "@/features/walking/walkingRouteText";
import { WALKING_DIRECTIONS_ENABLED } from "@/features/walking/walkingCoverage";
import { getHomePlaceListText } from "@/features/home/homePlaceListText";
import { isSamePlaceDuplicate } from "@/lib/placeDuplicate";
import { useAppLanguageStore } from "@/stores/appLanguageStore";
import { usePlaceCartStore } from "@/stores/placeCartStore";
import { useUiThemeStore } from "@/stores/uiThemeStore";
import { useUiToastStore } from "@/stores/uiToastStore";

const SHEET_HEADER_HEIGHT_PX = 64;
const SHEET_HEADLINE_MIN_HEIGHT_PX = 108;

function PlaceBottomSheet() {
  const appLanguage = useAppLanguageStore((state) => state.language);
  const text = useUiText();
  const walkingText = getWalkingRouteText(appLanguage);
  const isDarkMode = useUiThemeStore((state) => state.mode === "dark");
  const {
    isOpen,
    sheetMode,
    sheetResetVersion,
    directionOrigin,
    fallbackDirectionOrigin,
    contextAction,
    courseStopDescription,
    selectedPlace,
    openSheet,
    setSheetMode,
    updateSelectedPlace,
    resetSheet,
  } = useMapSheetStore();
  const cartText = getHomePlaceListText(appLanguage);
  const { savedPlaces, toggleSavedPlace } = usePlaceCartStore();
  const showToast = useUiToastStore((state) => state.showToast);
  const [isTopRankInfoOpen, setIsTopRankInfoOpen] = useState(false);
  // 상세 길찾기의 선택 기준만 보관한다. 여행 일정 생성·저장의 자동차 기준은 변경하지 않는다.
  const [selectedRouteMode, setRouteMode] = useState<PlaceDirectionMode>("driving");
  // 도보 노출 중지 중에는 이전 선택이 남아 있어도 조회·표시·외부 길찾기를 자동차 기준으로 맞춘다.
  const routeMode = WALKING_DIRECTIONS_ENABLED ? selectedRouteMode : "driving";
  const previousInfoModeRef = useRef<Exclude<MapSheetMode, "directions-popup">>("full-popup");
  const [cartAddAnimationPlaceId, setCartAddAnimationPlaceId] = useState<
    string | null
  >(null);
  const cartAddAnimationTimeoutRef = useRef<number | null>(null);
  const [imageViewerTarget, setImageViewerTarget] =
    useState<PlaceImageViewerTarget | null>(null);
  const directionsRef = useRef<HTMLDivElement>(null);
  const contentScrollRef = useRef<HTMLDivElement | null>(null);
  const festivalPeriod = selectedPlace
    ? formatFestivalPeriod(
        selectedPlace.eventStartDate,
        selectedPlace.eventEndDate,
        appLanguage
      )
    : null;

  const {
    currentLocation,
    resolvedDirectionOrigin,
    isCurrentLocationLookupPending,
    isLocationPermissionDenied,
  } = usePlaceDirectionOrigin({
    isOpen,
    sheetResetVersion,
    directionOrigin,
    fallbackDirectionOrigin,
    selectedPlace,
    text,
  });

  const isFullPopupMode = sheetMode === "full-popup";
  const isDirectionsPopupMode = sheetMode === "directions-popup";
  const isCurrentPlaceSaved = selectedPlace
    ? savedPlaces.some(({ place }) => isSamePlaceDuplicate(place, selectedPlace))
    : false;
  const isCartAddAnimating =
    selectedPlace?.id === cartAddAnimationPlaceId;

  useEffect(
    () => () => {
      if (cartAddAnimationTimeoutRef.current !== null) {
        window.clearTimeout(cartAddAnimationTimeoutRef.current);
      }
    },
    []
  );

  const {
    isSheetExpanded,
    isDraggingSheet,
    sheetTop,
    showOverviewPanel,
    handleSheetPointerDown,
    handleSheetPointerMove,
    handleSheetPointerUp,
  } = usePlaceSheetLayout({
    isSheetOpen: isOpen && !isFullPopupMode && !isDirectionsPopupMode,
    onRequestClose: resetSheet,
    resetVersion: sheetResetVersion,
  });
  const shouldShowOverviewPanel =
    !isDirectionsPopupMode && (isFullPopupMode || showOverviewPanel);
  const shouldShowExpandedSection =
    isDirectionsPopupMode || isFullPopupMode || isSheetExpanded;

  const placeSheetData = usePlaceSheetData({
    appLanguage,
    currentLocation,
    routeMode,
    isOpen,
    selectedPlace,
    shouldLoadOverviewData: shouldShowOverviewPanel,
    shouldLoadRouteData:
      shouldShowExpandedSection &&
      !isCurrentLocationLookupPending &&
      !isLocationPermissionDenied,
    text,
    updateSelectedPlace,
  });
  const {
    activeImageList,
    detailHoursBadgeValue,
    isPlacePhotosLoading,
    isSelectedPlaceDetailReady,
    placeStaySummaryLabel,
    selectedPlaceKey,
    userPlacePhotos,
    userPlacePhotoViewerUrls,
  } = placeSheetData;
  const selectedTopRank = selectedPlace?.topRank ?? null;
  const topRankBadge = selectedTopRank
    ? getTopRankBadgeStyle(selectedTopRank, text)
    : null;
  const topRankButtonLabel = selectedTopRank
    ? text.placeSheet.predictionTop(selectedTopRank)
    : "";
  const selectedPlaceContentTypeLabel = localizePlaceCategoryLabel(
    selectedPlace?.contentTypeLabel,
    text
  );
  const selectedPlaceCategoryName = localizePlaceCategoryLabel(
    selectedPlace?.categoryName,
    text
  );
  const shouldShowCategoryName =
    Boolean(selectedPlace?.categoryName?.trim()) &&
    selectedPlaceCategoryName !== selectedPlaceContentTypeLabel;

  const handleOpenGoogleImageSearch = () => {
    if (!selectedPlace) {
      return;
    }

    const targetKeyword = `${selectedPlace.title} ${selectedPlace.address}`;
    window.open(
      buildGoogleImageSearchUrl(targetKeyword, text),
      "_blank",
      "noopener,noreferrer"
    );
  };
  const openImageViewer = (
    imageUrls: string[],
    index: number,
    title: string
  ) => {
    if (imageUrls.length === 0) {
      return;
    }

    setImageViewerTarget({
      imageUrls,
      index,
      title,
    });
  };
  const closeImageViewer = () => setImageViewerTarget(null);
  const handleOpenWalkingDirections = () => {
    if (sheetMode !== "directions-popup") {
      previousInfoModeRef.current = sheetMode;
    }
    setRouteMode("walking");
    setSheetMode("directions-popup");
  };
  // 출발지만 바꾸므로 장소 정보로 돌아올 때 필요한 코스 설명과 문맥 액션은 유지한다.
  const handleChangeDirectionOrigin = (coordinates: PlaceSheetCoordinates) => {
    if (!selectedPlace) return;
    openSheet(selectedPlace, {
      mode: sheetMode,
      directionOrigin: { coordinates, label: walkingText.selectedOnMap, isCurrentLocation: false },
      fallbackDirectionOrigin: fallbackDirectionOrigin ?? undefined,
      contextAction: contextAction ?? undefined,
      courseStopDescription,
    });
  };
  const handleImageViewerStep = (direction: -1 | 1) => {
    setImageViewerTarget((target) => {
      if (!target || target.imageUrls.length === 0) {
        return target;
      }

      return {
        ...target,
        index:
          (target.index + direction + target.imageUrls.length) %
          target.imageUrls.length,
      };
    });
  };

  const handleSelectNearbyPlace = (place: NearbyTouristPlace) => {
    if (!selectedPlace) {
      return;
    }

    openSheet(
      createMapSheetPlaceFromNearbyPlace({
        place,
        areaCode: selectedPlace.areaCode,
        signguCode: selectedPlace.signguCode,
      }),
      {
        directionOrigin: directionOrigin ?? undefined,
        fallbackDirectionOrigin: fallbackDirectionOrigin ?? undefined,
        contextAction: contextAction ?? undefined,
        mode: sheetMode,
      }
    );

    requestAnimationFrame(() => {
      contentScrollRef.current?.scrollTo({
        top: 0,
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
      });
    });
  };

  useEffect(() => {
    contentScrollRef.current?.scrollTo({
      top: 0,
      behavior: "instant",
    });
  }, [selectedPlaceKey]);

  useEffect(() => {
    const frameId = window.requestAnimationFrame(() => {
      setIsTopRankInfoOpen(false);
    });

    return () => {
      window.cancelAnimationFrame(frameId);
    };
  }, [isOpen, selectedPlaceKey]);

  if (!isOpen || !selectedPlace) {
    return null;
  }

  const handleToggleCart = () => {
    const willAddToCart = !isCurrentPlaceSaved;
    toggleSavedPlace(
      selectedPlace,
      activeImageList[0] ?? "",
      appLanguage
    );
    if (willAddToCart) {
      if (cartAddAnimationTimeoutRef.current !== null) {
        window.clearTimeout(
          cartAddAnimationTimeoutRef.current
        );
      }
      setCartAddAnimationPlaceId(selectedPlace.id);
      cartAddAnimationTimeoutRef.current = window.setTimeout(
        () => {
          setCartAddAnimationPlaceId(null);
          cartAddAnimationTimeoutRef.current = null;
        },
        420
      );
      showToast(text.placeSheet.addToCartToast);
    } else {
      if (cartAddAnimationTimeoutRef.current !== null) {
        window.clearTimeout(
          cartAddAnimationTimeoutRef.current
        );
        cartAddAnimationTimeoutRef.current = null;
      }
      setCartAddAnimationPlaceId(null);
    }
  };
  const actionClass = "inline-flex min-h-12 min-w-0 flex-1 items-center justify-center gap-2 rounded-2xl bg-brand-800 px-3 py-3 text-[15px] font-bold text-white disabled:opacity-60 motion-safe:transition-colors dark:bg-brand-700";

  if (isDirectionsPopupMode) {
    return (
      <>
        <button
          type="button"
          onClick={resetSheet}
          aria-label={text.placeSheet.bottomSheetCloseAria}
          className="fixed inset-0 z-[3300] bg-slate-950/55 backdrop-blur-[2px]"
        />
        <section
          role="dialog"
          aria-modal="true"
          aria-label={`${selectedPlace.title} ${text.placeSheet.directions}`}
          className={`fixed inset-x-0 bottom-0 ${UI_LAYER_CLASS.placeDetail} mx-auto flex max-h-[88dvh] w-full max-w-md flex-col overflow-hidden rounded-t-[2rem] border border-brand-200 bg-brand-50 shadow-[0_-20px_60px_rgba(15,23,42,0.35)] dark:border-brand-400/30 dark:bg-[#071718]`}
        >
          <div className="flex shrink-0 items-start justify-between gap-3 border-b border-brand-100 bg-white px-5 pb-4 pt-5 dark:border-brand-400/20 dark:bg-[#0b211f]">
            <div className="min-w-0">
              <button type="button" onClick={() => setSheetMode(previousInfoModeRef.current)} className="inline-flex min-h-11 items-center gap-1.5 text-xs font-bold text-brand-700 dark:text-brand-200">
                <LuArrowLeft aria-hidden="true" />{walkingText.backToDetails}
              </button>
              <p className="mt-1 truncate text-lg font-bold text-slate-900 dark:text-white">
                {selectedPlace.title}
              </p>
              {selectedPlace.address ? (
                <p className="mt-1 line-clamp-1 text-xs font-semibold text-slate-500 dark:text-slate-300">
                  {selectedPlace.address}
                </p>
              ) : null}
            </div>
            <button
              type="button"
              aria-label={text.placeSheet.sheetCloseAria}
              onClick={resetSheet}
              className="flex size-10 shrink-0 items-center justify-center rounded-full border border-brand-200 bg-brand-50 text-xl text-brand-700 motion-safe:transition motion-safe:active:scale-95 dark:border-brand-400/30 dark:bg-brand-400/10 dark:text-brand-100"
            >
              <LuX />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <PlaceDirectionsSection
              appLanguage={appLanguage}
              routeMode={routeMode}
              onRouteModeChange={setRouteMode}
              onOriginChange={handleChangeDirectionOrigin}
              walkingRoute={placeSheetData.walkingRoute}
              currentLocation={currentLocation}
              directionOrigin={resolvedDirectionOrigin}
              isCurrentLocationLookupPending={isCurrentLocationLookupPending}
              isDarkMode={isDarkMode}
              isRouteLoading={placeSheetData.isRouteLoading}
              routeDistanceText={placeSheetData.routeDistanceText}
              routeDurationText={placeSheetData.routeDurationText}
              routeError={placeSheetData.routeError}
              routePathPoints={placeSheetData.routePathPoints}
              selectedPlace={selectedPlace}
              text={text}
            />
          </div>
        </section>
      </>
    );
  }

  const shouldOffsetSheetHeader = isSheetExpanded || isFullPopupMode;
  const sheetHeaderStyle = {
    minHeight: shouldOffsetSheetHeader
      ? `calc(${SHEET_HEADER_HEIGHT_PX}px + env(safe-area-inset-top))`
      : `${SHEET_HEADER_HEIGHT_PX}px`,
    paddingTop: shouldOffsetSheetHeader
      ? "env(safe-area-inset-top)"
      : undefined,
  };

  return (
    <>
      <button
        type="button"
        onClick={resetSheet}
        aria-label={text.placeSheet.bottomSheetCloseAria}
        className={`fixed inset-0 ${UI_LAYER_CLASS.sheetBackdrop} bg-slate-900/25`}
      />

      <section
        className={
          isFullPopupMode
            ? `fixed inset-0 ${UI_LAYER_CLASS.placeDetail} w-full bg-paper dark:bg-[#071718]`
            : `fixed bottom-0 ${UI_LAYER_CLASS.bottomSheet} w-full bg-paper dark:bg-[#071718] ${
                isSheetExpanded
                  ? "inset-x-0 rounded-none border-0 shadow-none"
                  : "inset-x-0 mx-auto max-w-md rounded-t-3xl border border-brand-200 shadow-[0_-10px_32px_rgba(15,23,42,0.25)]"
              } ${
                isDraggingSheet
                  ? "transition-none"
                  : "motion-safe:transition-[top] motion-safe:duration-300"
              }`
        }
        style={isFullPopupMode ? undefined : { top: `${sheetTop}px` }}
      >
        <div className="mx-auto flex h-full w-full max-w-2xl flex-col">
          <div
            className={`shrink-0 ${isFullPopupMode ? "" : "touch-none"} ${
              isSheetExpanded || isFullPopupMode
                ? "rounded-none"
                : "rounded-t-3xl"
            }`}
            style={sheetHeaderStyle}
            onPointerDown={isFullPopupMode ? undefined : handleSheetPointerDown}
            onPointerMove={isFullPopupMode ? undefined : handleSheetPointerMove}
            onPointerUp={isFullPopupMode ? undefined : handleSheetPointerUp}
            onPointerCancel={isFullPopupMode ? undefined : handleSheetPointerUp}
          >
            <div
              className={`flex items-center px-4 ${
                isSheetExpanded || isFullPopupMode
                  ? "h-full justify-end"
                  : "h-full justify-center"
              }`}
            >
              {shouldShowOverviewPanel && shouldShowExpandedSection && (
                <button type="button" onPointerDown={event => event.stopPropagation()}
                  onClick={() => {
                    directionsRef.current?.focus({ preventScroll: true });
                    directionsRef.current?.scrollIntoView({
                      block: "start",
                      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
                    });
                  }}
                  className="mr-auto inline-flex min-h-11 items-center gap-1.5 px-1 text-sm font-bold text-brand-700 dark:text-brand-200">
                  <LuNavigation aria-hidden />{text.placeSheet.directions}
                </button>
              )}
              {isSheetExpanded || isFullPopupMode ? (
                <button
                  type="button"
                  aria-label={text.placeSheet.sheetCloseAria}
                  onPointerDown={(event) => event.stopPropagation()}
                  onClick={resetSheet}
                  className="grid size-12 place-items-center rounded-full text-xl text-brand-800 hover:bg-brand-100 dark:text-brand-100 dark:hover:bg-[#13423e]"
                >
                  <LuX />
                </button>
              ) : (
                <div className="flex cursor-grab justify-center active:cursor-grabbing">
                  <div className="h-1.5 w-12 rounded-full bg-brand-200" />
                </div>
              )}
            </div>
          </div>

          <div
            ref={contentScrollRef}
            className={`min-h-0 flex-1 ${
              isSheetExpanded || isFullPopupMode
                ? "scrollbar-hide overflow-y-auto"
                : "overflow-hidden"
            }`}
          >
            <div
              className={`px-5 pt-1 ${shouldShowOverviewPanel
                ? "[--cover-height:12rem] sm:[--cover-height:16rem]"
                : "[--cover-height:8rem]"
              }`}
              style={{ minHeight: `${SHEET_HEADLINE_MIN_HEIGHT_PX}px` }}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="break-words text-2xl font-bold leading-tight tracking-tight text-brand-900 dark:text-brand-100">
                    {selectedPlace.title}
                  </h2>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <p className="text-[13px] font-semibold text-brand-700 dark:text-brand-200">
                      {selectedPlaceContentTypeLabel}
                    </p>
                    {!shouldShowOverviewPanel && (isSelectedPlaceDetailReady ? (
                      <CompactHoursBadge value={detailHoursBadgeValue} />
                    ) : (
                      <SkeletonBar className="h-7 w-28" />
                    ))}
                  </div>
                  {shouldShowCategoryName ? (
                    <p className="mt-1 text-[13px] text-slate-600 dark:text-slate-300">
                      {selectedPlaceCategoryName}
                    </p>
                  ) : null}
                  {festivalPeriod ? (
                    <p className="mt-2 inline-flex rounded-full bg-brand-50 px-2.5 py-1 text-xs font-bold text-brand-700 dark:bg-brand-400/15 dark:text-brand-100">
                      {festivalPeriod}
                    </p>
                  ) : null}
                </div>
                <div className="shrink-0 empty:hidden">
                  {topRankBadge ? (
                    <button
                      type="button"
                      onClick={() => setIsTopRankInfoOpen(true)}
                      className={`inline-flex min-h-11 items-center gap-1 rounded-full border px-3 text-xs font-bold ${topRankBadge.className}`}
                    >
                      {topRankButtonLabel}
                      <LuInfo className="text-sm" />
                    </button>
                  ) : null}
                </div>
              </div>
              {selectedPlace.address && (
                <p className="mt-2 flex items-start gap-1.5 break-words text-sm leading-6 text-slate-600 dark:text-slate-300">
                  <LuMapPin aria-hidden className="mt-1 shrink-0 text-base text-brand-700 dark:text-brand-200" />
                  <span className="min-w-0">{selectedPlace.address}</span>
                </p>
              )}
              <PlaceSheetMediaSection
                activeImageList={activeImageList}
                isSelectedPlaceDetailReady={isSelectedPlaceDetailReady}
                onOpenGoogleImageSearch={handleOpenGoogleImageSearch}
                onOpenImageViewer={openImageViewer}
                placeStaySummaryLabel={placeStaySummaryLabel}
                selectedPlace={selectedPlace}
                text={text}
              />
            </div>

            <PlaceSheetOverviewPanel
              visitorPhotos={
                <VisitorPhotos
                  key={selectedPlace.id}
                  isPlacePhotosLoading={isPlacePhotosLoading}
                  userPlacePhotos={userPlacePhotos}
                  userPlacePhotoViewerUrls={userPlacePhotoViewerUrls}
                  onOpenImageViewer={openImageViewer}
                  selectedPlace={selectedPlace}
                  text={text}
                />
              }
              directionsRef={directionsRef}
              appLanguage={appLanguage}
              courseStopDescription={courseStopDescription}
              routeMode={routeMode}
              onRouteModeChange={setRouteMode}
              onOriginChange={handleChangeDirectionOrigin}
              currentLocation={currentLocation}
              data={placeSheetData}
              directionOrigin={resolvedDirectionOrigin}
              isCurrentLocationLookupPending={isCurrentLocationLookupPending}
              isDarkMode={isDarkMode}
              isVisible={shouldShowOverviewPanel}
              onSelectNearbyPlace={handleSelectNearbyPlace}
              selectedPlace={selectedPlace}
              showDirections={shouldShowExpandedSection}
              text={text}
            />
          </div>
          <div className="flex shrink-0 gap-2 border-t border-brand-100 bg-paper px-5 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 dark:border-brand-400/20 dark:bg-[#071718]">
            {!contextAction?.isInItinerary && (
              <button
                type="button"
                aria-label={text.placeSheet.addToRouteAria}
                aria-pressed={isCurrentPlaceSaved}
                onClick={handleToggleCart}
                className={`${contextAction
                  ? "inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-brand-200 px-3 text-sm font-bold text-brand-800 dark:border-brand-400/40 dark:text-brand-100"
                  : actionClass
                } aria-pressed:bg-brand-100 aria-pressed:text-brand-900 dark:aria-pressed:bg-brand-900 dark:aria-pressed:text-brand-100 ${isCartAddAnimating ? "place-cart-add-button" : ""}`}
              >
                <span className="place-cart-add-icon block text-lg" aria-hidden="true">
                  {isCurrentPlaceSaved ? <LuCheck /> : <LuShoppingBag />}
                </span>
                {isCurrentPlaceSaved ? cartText.added : cartText.add}
              </button>
            )}
            {contextAction ? (
              <button
                type="button"
                disabled={contextAction.isInItinerary?.(selectedPlace)}
                onClick={() => contextAction.onSelect(selectedPlace)}
                className={actionClass}
              >
                {!contextAction.isInItinerary && <LuSearch aria-hidden className="shrink-0 text-lg" />}
                {contextAction.isInItinerary?.(selectedPlace) ? cartText.added : contextAction.label}
              </button>
            ) : WALKING_DIRECTIONS_ENABLED ? (
              <button type="button" onClick={handleOpenWalkingDirections} className={actionClass}>
                <LuFootprints aria-hidden className="shrink-0 text-lg" />
                {walkingText.title}
              </button>
            ) : null}
          </div>
        </div>
      </section>

      {isTopRankInfoOpen && topRankBadge ? (
        <div
          className={`fixed inset-0 ${UI_LAYER_CLASS.appDialog} flex items-end justify-center bg-slate-900/35 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]`}
        >
          <button
            type="button"
            aria-label={text.placeSheet.topRankInfoCloseAria}
            onClick={() => setIsTopRankInfoOpen(false)}
            className="absolute inset-0"
          />
          <section className="relative w-full max-w-md rounded-3xl bg-paper px-5 py-5 dark:bg-slate-950 shadow-[0_20px_60px_rgba(15,23,42,0.25)]">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-medium text-sm text-brand-700">
                  {text.placeSheet.topRankInfoTitle}
                </p>
                <p className="mt-1 text-xl font-semibold text-slate-900">
                  {topRankBadge.label}
                </p>
              </div>
              <button
                type="button"
                aria-label={text.placeSheet.topRankInfoCloseAria}
                onClick={() => setIsTopRankInfoOpen(false)}
                className="rounded-full border border-slate-200 bg-white p-2 text-slate-600"
              >
                <LuX />
              </button>
            </div>
            <p className="mt-4 text-sm leading-6 text-slate-600">
              {text.placeSheet.topRankInfoDescription}
            </p>
            <p className="mt-3 text-xs leading-5 text-slate-500">
              {text.placeSheet.topRankInfoNote}
            </p>
          </section>
        </div>
      ) : null}

      <PlaceImageViewer
        target={imageViewerTarget}
        text={text}
        userPhotos={userPlacePhotos}
        onClose={closeImageViewer}
        onStep={handleImageViewerStep}
      />
    </>
  );
}

export default PlaceBottomSheet;
