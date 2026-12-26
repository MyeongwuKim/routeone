/**
 * 진입 경로: 홈 → 지도에서 직접 찾기, 축제 알림, 내 루트 → 장소 추가
 *
 * 서비스 지역과 시·군·구, 장소 종류, 검색어를 기준으로 관광지를 조회해 지도와 검색 결과에 표시한다.
 * 지도 아래 목록에서는 팝업 없이 장소를 담고, 사진·이름이나 마커를 누르면 상세·길찾기를 연다.
 *
 * 현재 위치·선택 지역·검색 조건은 전역 Store에서 읽고, 장소 조회와 검색 결과 계산은 전용 Hook에 맡긴다.
 * 이 화면은 위치 권한 안내, 검색 팝업, 지도 오버레이와 장소 상세 시트의 열림·선택 흐름을 연결한다.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import MapLoadingSkeleton from "@/components/map/MapLoadingSkeleton";
import LocationPermissionNotice from "@/components/map/LocationPermissionNotice";
import { useLocationPermissionDenied } from "@/native-bridge/useLocationPermissionDenied";
import { useQuery } from "@tanstack/react-query";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { LuArrowLeft } from "react-icons/lu";
import { getHomeRecommendationText } from "@/features/home/recommendations/homeRecommendationText";
import { useAppLanguageStore } from "@/stores/appLanguageStore";
import {
  notificationApi,
  NOTIFICATION_INBOX_FIRST_PAGE_QUERY_KEY,
  NOTIFICATION_INBOX_PAGE_SIZE,
} from "@/api/notificationApi";
import type { RoutePlaceSearch } from "@/features/route-checkout/models/routePlanTypes";
import { createPlaceDuplicateKeySet, hasDuplicatePlace } from "@/lib/placeDuplicate";
import type { MapSheetPlace } from "@/types/place";
import RouteCheckoutModal from "@/features/route-checkout/components/RouteCheckoutModal";
import RouteCheckoutResumeCard from "@/features/route-checkout/components/RouteCheckoutResumeCard";
import { useRouteCheckoutDraftStore } from "@/stores/routeCheckoutDraftStore";
import { useAuthUserStore } from "@/stores/authUserStore";
import HomeMapControls, {
  HomeMapControlsSkeleton,
} from "@/components/home/HomeMapControls";
import HomeAppendDayBanner from "@/components/home/HomeAppendDayBanner";
import PlaceSearchPopup from "@/components/search/PlaceSearchPopup";
import {
  resolveHomeLoadingPhase,
} from "@/features/home/homeLoadingPhase";
import { useHomeAttractionData } from "@/features/home/useHomeAttractionData";
import { buildHomePlaceListItems } from "@/features/home/homePlaceListModel";
import HomePlaceList from "@/features/home/components/HomePlaceList";
import { useHomeFestivalSearchNavigation } from "@/features/home/useHomeFestivalSearchNavigation";
import { useHomeLoadingOverlay } from "@/features/home/useHomeLoadingOverlay";
import { useHomeMap } from "@/features/home/useHomeMap";
import { useHomeRegionController } from "@/features/home/useHomeRegionController";
import {
  useHomeSearch,
  useHomeSearchResults,
} from "@/features/home/useHomeSearch";
import { useAuthSession } from "@/hooks/useAuthSession";
import { useLoginRequest } from "@/hooks/useLoginRequest";
import { useUiText } from "@/lib/uiText";
import {
  createMapSheetPlaceFromAttraction,
  resolveMarkerType,
  type OpenPlaceSheetFromAttractionOptions,
} from "@/lib/gangwonAttractionMap";
import { findRegionContainingLocation } from "@/lib/gangwonBoundaryUtils";
import { useHomeExploreStore } from "@/stores/homeExploreStore";
import { useMapSheetStore } from "@/stores/mapSheetStore";
import { usePlaceCartStore } from "@/stores/placeCartStore";
import { useRouteEditFlowStore } from "@/stores/routeEditFlowStore";
import { useEffectiveServiceArea } from "@/stores/serviceAreaStore";
import { selectExploreRegion as selectServiceRegion } from "@/features/service-area/serviceAreaSelection";
import { TOUR_API_SERVICE_KEY } from "@/pages/HomePage.constants";

function HomePage() {
  const isLocationPermissionDenied = useLocationPermissionDenied();
  const text = useUiText();
  const navigate = useNavigate();
  const location = useLocation();
  const resumeDraft = new URLSearchParams(location.search).get("resumeDraft") === "1";
  const resumeDraftId = useRouteCheckoutDraftStore((state) => state.draft?.id ?? null);
  const language = useAppLanguageStore((state) => state.language);
  const requestLogin = useLoginRequest();
  const { isAuthenticated } = useAuthSession();
  const serviceArea = useEffectiveServiceArea();

  const openSheet = useMapSheetStore((state) => state.openSheet);
  const resetSheet = useMapSheetStore((state) => state.resetSheet);
  const {
    savedPlaceIds,
    savedPlaces,
    isSavedListOpen,
    openSavedList,
    closeSavedList,
    removeSavedPlace,
    clearSavedPlaces,
  } = usePlaceCartStore();
  // 홈의 재개 링크는 공유 복사·DAY 추가의 원래 저장 문맥까지 복원한다.
  useEffect(() => {
    const draft = useRouteCheckoutDraftStore.getState().draft;
    const userId = useAuthUserStore.getState().user?.id ?? null;
    if (resumeDraft && draft && (!draft.ownerUserId || draft.ownerUserId === userId)) openSavedList();
  }, [resumeDraft, resumeDraftId, openSavedList]);
  const handleCloseCheckout = () => {
    closeSavedList();
    if (resumeDraft) {
      const params = new URLSearchParams(location.search);
      params.delete("resumeDraft");
      navigate({ pathname: location.pathname, search: params.toString(), hash: location.hash }, { replace: true });
    }
  };
  const appendTarget = useRouteEditFlowStore((state) => state.appendTarget);
  const clearAppendTarget = useRouteEditFlowStore(
    (state) => state.clearAppendTarget
  );

  const selectedSigunguCode = useHomeExploreStore(
    (state) => state.selectedSigunguCode
  );
  const isInitialRegionResolved = useHomeExploreStore(
    (state) => state.isInitialRegionResolved
  );
  const {
    actions: {
      closeSearchPopup,
      loadMore,
      openSearchPopup,
      setSearchFilter,
      setSearchKeyword,
    },
    isSearchPopupOpen,
    placeSearchFilters,
    searchFilter,
    searchInputRef,
    searchKeyword,
    visibleSearchResultCount,
  } = useHomeSearch({
    hasFestivalSource: serviceArea.hasFestivalSource,
    serviceAreaId: serviceArea.id,
  });
  // 목록을 펼치면 재시도 안내도 목록 안으로 옮긴다.
  const [isPlaceListExpanded, setPlaceListExpanded] = useState(false);
  const [insertion, setInsertion] = useState<RoutePlaceSearch | null>(null);
  // 뒤로가기나 일정 닫기 후 열리는 일반 검색으로 이전 삽입 위치를 넘기지 않는다.
  if (insertion && (!isSearchPopupOpen || !isSavedListOpen)) setInsertion(null);

  useHomeFestivalSearchNavigation({
    openSearchPopup,
  });
  const notificationInboxQuery = useQuery({
    queryKey: NOTIFICATION_INBOX_FIRST_PAGE_QUERY_KEY,
    queryFn: () =>
      notificationApi.inbox({
        first: NOTIFICATION_INBOX_PAGE_SIZE,
        after: null,
      }),
    enabled: isAuthenticated,
    staleTime: 30_000,
    refetchInterval: 60_000,
  });
  const unreadNotificationCount =
    notificationInboxQuery.data?.unreadNotificationCount ?? 0;
  const {
    attractionData,
    attractionError,
    retryAttractions,
    isRetryingAttractions,
    attractionLoadingPhase,
    boundaryBySigunguCode,
    boundaryByAdminCode,
    boundaryError,
    festivalCountBySigunguCode,
    isAttractionFetching,
    isAttractionLoading,
    isBoundaryDataReady,
    isUpdatingPlaceLabelsRef,
    topRankByAttractionId,
    trendNameByAttractionId,
  } = useHomeAttractionData(selectedSigunguCode, serviceArea, {
    enabled: isInitialRegionResolved,
  });
  const handleSelectAttraction = useCallback(
    ({
      attraction,
      markerType,
      touristTrendName,
      rank,
      mode = "bottom-sheet",
    }: OpenPlaceSheetFromAttractionOptions) => {
      const selectedRegionForOrigin =
        serviceArea.regions.find(
          (region) => region.sigunguCode === selectedSigunguCode
        ) ?? serviceArea.defaultRegion;
      const selectedRegionOriginLabel =
        text.labels.regions[selectedRegionForOrigin.label] ??
        selectedRegionForOrigin.label;

      openSheet(
        createMapSheetPlaceFromAttraction({
          attraction,
          markerType,
          areaCode: serviceArea.tatsAreaCode,
          signguCode: selectedRegionForOrigin.adminCode,
          touristTrendName,
          topRank: rank ?? null,
        }),
        {
          fallbackDirectionOrigin: {
            coordinates: selectedRegionForOrigin.center,
            label: text.placeSheet.referenceLocation(selectedRegionOriginLabel),
            isCurrentLocation: false,
          },
          mode,
        }
      );
    },
    [
      openSheet,
      selectedSigunguCode,
      serviceArea,
      text,
    ]
  );
  /** 다른 시·군·구를 누르면 해당 필터를 선택하고 지도 이동에 사용할 지역 중심을 반환한다. */
  const handleSelectMapLocation = useCallback((position: { lat: number; lng: number }) => {
    const region = findRegionContainingLocation(position, serviceArea.regions, boundaryBySigunguCode);
    if (!region || region.sigunguCode === useHomeExploreStore.getState().selectedSigunguCode) return null;

    selectServiceRegion(serviceArea.id, region.sigunguCode);
    return region.center;
  }, [boundaryBySigunguCode, serviceArea]);
  const {
    currentLocation,
    focusAttraction,
    focusLocation,
    isCurrentLocationLookupPending,
    isRenderingMarkers,
    mapError,
    mapReady,
    mapRef,
    refreshCurrentLocation,
  } = useHomeMap({
    attractionData,
    boundaryBySigunguCode,
    onSelectMapLocation: handleSelectMapLocation,
    isUpdatingPlaceLabelsRef,
    onSelectAttraction: handleSelectAttraction,
    searchFilter,
    mapCenter: serviceArea.center,
    selectedSigunguCode,
    topRankByAttractionId,
    trendNameByAttractionId,
  });
  const { searchResults, visibleSearchResults } =
    useHomeSearchResults({
      attractionData,
      currentLocation,
      searchFilter,
      searchKeyword,
      topRankByAttractionId,
      trendNameByAttractionId,
      visibleSearchResultCount,
    });
  const {
    focusCurrentLocation,
    orderedRegions,
    selectedRegion,
    selectedRegionLabel,
    shouldShowInitialRegionLoader,
    shouldShowInteractiveMapUi,
    shouldShowMapSetupSkeleton,
  } = useHomeRegionController({
    boundaryBySigunguCode,
    boundaryByAdminCode,
    currentLocation,
    focusLocation,
    isBoundaryDataReady,
    isCurrentLocationLookupPending,
    mapError,
    mapReady,
    refreshCurrentLocation,
    selectedSigunguCode,
    serviceArea,
  });
  const openPlaceSheetFromAttraction = useCallback(
    (options: OpenPlaceSheetFromAttractionOptions) => {
      focusAttraction(options.attraction);
      handleSelectAttraction(options);
    },
    [focusAttraction, handleSelectAttraction]
  );
  // 검색 팝업과 지도 목록은 같은 장소 스냅샷과 중복 판정을 사용한다.
  const placeItems = useMemo(() => buildHomePlaceListItems({
    results: visibleSearchResults,
    areaCode: serviceArea.tatsAreaCode,
    signguCode: selectedRegion.adminCode,
    savedPlaces: insertion?.places ?? savedPlaces.map(item => item.place),
  }), [visibleSearchResults, serviceArea.tatsAreaCode, selectedRegion.adminCode, savedPlaces, insertion]);

  const insertionKeys = useMemo(() => createPlaceDuplicateKeySet(insertion?.places ?? []), [insertion]);
  const isInItinerary = (place: MapSheetPlace) => hasDuplicatePlace(place, insertionKeys);
  const insertFromSearch = (place: MapSheetPlace) => {
    if (!insertion || isInItinerary(place)) return;
    insertion.insert(place);
    resetSheet();
    closeSearchPopup();
  };
  /** 지도와 목록의 선택을 유지한 채 담은 장소 검토·코스 생성 화면을 연다. */
  const handleOpenCheckout = () => {
    resetSheet();
    openSavedList();
  };
  const canShowAttractionLoading =
    Boolean(TOUR_API_SERVICE_KEY) &&
    isInitialRegionResolved &&
    mapReady &&
    !mapError;
  const homeLoadingPhase = resolveHomeLoadingPhase({
    attractionLoadingPhase,
    canShowAttractionLoading,
    hasAttractionData: Boolean(attractionData),
    isAttractionFetching,
    isInitialRegionLoading: shouldShowInitialRegionLoader,
    isRenderingMarkers,
    isSearchPopupOpen,
  });
  const homeOriginLocation = currentLocation;
  const routeStartLocation = homeOriginLocation
    ? {
        lat: homeOriginLocation.lat,
        lng: homeOriginLocation.lng,
      }
    : null;
  const selectedRegionDirectionOrigin = {
    coordinates: selectedRegion.center,
    label: text.placeSheet.referenceLocation(selectedRegionLabel),
    isCurrentLocation: false,
  };
  const routeInsertCandidatePlaces = useMemo(() => {
    if (!attractionData) {
      return [];
    }

    return attractionData.allAttractions
      .map((attraction) => {
        const markerType = resolveMarkerType(
          attraction,
          attractionData.lclsNameByCode
        );
        const rank = topRankByAttractionId.get(attraction.id) ?? null;

        return createMapSheetPlaceFromAttraction({
          attraction,
          markerType,
          areaCode: serviceArea.tatsAreaCode,
          signguCode: selectedRegion.adminCode,
          touristTrendName:
            trendNameByAttractionId.get(attraction.id) ?? attraction.title,
          topRank: rank,
        });
      })
      .slice(0, 160);
  }, [
    attractionData,
    selectedRegion.adminCode,
    serviceArea.tatsAreaCode,
    topRankByAttractionId,
    trendNameByAttractionId,
  ]);
  useHomeLoadingOverlay(homeLoadingPhase);

  const placeNotice = attractionError ? (
    <span className="flex items-center gap-2 text-sm">
      <span className="min-w-0 text-balance break-keep">{attractionError}</span>
      {retryAttractions && (
        <button type="button" onClick={retryAttractions} disabled={isRetryingAttractions}
          className="pointer-events-auto ml-auto min-h-11 shrink-0 px-2 font-bold underline underline-offset-4 disabled:opacity-50">
          {text.common.retry}
        </button>
      )}
    </span>
  ) : null;

  const mapNotice = mapError || (!isPlaceListExpanded && placeNotice) || (boundaryError && text.serviceArea.boundaryUnavailable);

  return (
    <section className="relative flex h-full min-h-0 flex-col overflow-hidden bg-paper dark:bg-[#071718]">
      <div className="relative min-h-0 flex-1">
        <div
          ref={mapRef}
          className="naver-map-root h-full w-full bg-paper dark:bg-[#0b211f]"
        />
        <Link
          to={`/home${location.search}`}
          className="absolute bottom-4 left-3 z-20 inline-flex min-h-11 items-center gap-1.5 rounded-2xl bg-paper px-4 text-sm font-bold text-brand-700 shadow-sm dark:bg-[#0b211f] dark:text-brand-100"
        >
          <LuArrowLeft aria-hidden="true" />{getHomeRecommendationText(language).backHome}
        </Link>

        {!mapReady && !mapError ? (
          <MapLoadingSkeleton label={text.dayRoute.mapPreparing} />
        ) : null}
        {shouldShowMapSetupSkeleton ? <HomeMapControlsSkeleton /> : null}

        {shouldShowInteractiveMapUi ? (
          <HomeMapControls
            serviceAreaId={serviceArea.id}
            onSelectServiceArea={selectServiceRegion}
            regions={orderedRegions}
            selectedSigunguCode={selectedSigunguCode}
            selectedRegionLabel={selectedRegionLabel}
            festivalCountBySigunguCode={festivalCountBySigunguCode}
            filters={placeSearchFilters}
            selectedFilter={searchFilter}
            savedPlaceCount={savedPlaceIds.length}
            unreadNotificationCount={unreadNotificationCount}
            isSavedPlaceCountLoading={isAttractionLoading}
            isCurrentLocationLookupPending={isCurrentLocationLookupPending}
            isMapReady={mapReady}
            isAuthenticated={isAuthenticated}
            onOpenNotifications={() => navigate("/notifications")}
            onRequestLogin={() => requestLogin("home-header")}
            onOpenSearch={() => openSearchPopup()}
            onOpenSavedList={handleOpenCheckout}
            onFocusCurrentLocation={focusCurrentLocation}
            onSelectRegion={(regionCode) => selectServiceRegion(serviceArea.id, regionCode)}
            onSelectFilter={(filter) => {
              resetSheet();
              setSearchFilter(filter);
            }}
          />
        ) : null}
        {appendTarget && shouldShowInteractiveMapUi ? (
          <HomeAppendDayBanner
            appendTarget={appendTarget}
            onCancel={clearAppendTarget}
            onOpenCheckout={handleOpenCheckout}
            text={text}
          />
        ) : null}

        <div className="pointer-events-none absolute inset-x-3 bottom-[calc(max(1rem,env(safe-area-inset-bottom))+4rem)] z-20 mx-auto flex max-w-sm flex-col gap-2" role="status">
          {isLocationPermissionDenied ? (
            <div className="pointer-events-auto"><LocationPermissionNotice text={text} /></div>
          ) : null}
          {mapNotice ? (
            <p className="rounded-xl bg-paper px-3 py-2 text-[13px] text-slate-700 shadow-sm dark:bg-[#0b211f] dark:text-slate-200">
              {mapNotice}
            </p>
          ) : null}
        </div>
      </div>

      {!isSavedListOpen && resumeDraftId ? <div className="shrink-0 px-3 pt-2"><RouteCheckoutResumeCard /></div> : null}
      <HomePlaceList
        regionLabel={selectedRegionLabel}
        scopeKey={`${serviceArea.id}:${selectedSigunguCode}:${searchFilter}:${searchKeyword}`}
        items={placeItems}
        totalCount={searchResults.length}
        isLoading={!isInitialRegionResolved || isAttractionLoading}
        error={placeNotice}
        isExpanded={isPlaceListExpanded}
        onToggleExpanded={() => setPlaceListExpanded(value => !value)}
        onLoadMore={loadMore}
        onOpenPlace={(item) => openPlaceSheetFromAttraction({ ...item, mode: "full-popup" })}
        onOpenCheckout={handleOpenCheckout}
      />

      <RouteCheckoutModal
        draftContext={appendTarget ? { mode: "append", target: appendTarget } : { mode: "new" }}
        resumeDraft={resumeDraft}
        isOpen={isSavedListOpen}
        savedPlaces={savedPlaces}
        insertCandidatePlaces={routeInsertCandidatePlaces}
        currentLocation={routeStartLocation}
        appendRouteTitle={appendTarget?.routeTitle}
        initialTravelStartDate={appendTarget?.suggestedStartDate}
        initialTripDays={appendTarget ? 1 : undefined}
        onClose={handleCloseCheckout}
        onSelectPlace={(place) => {
          openSheet(place, {
            fallbackDirectionOrigin: selectedRegionDirectionOrigin,
            mode: "full-popup",
          });
        }}
        onRemovePlace={removeSavedPlace}
        onClearPlaces={clearSavedPlaces}
        onRequestSearchPlace={target => {
          setInsertion(target);
          openSearchPopup();
        }}
      />
      {isSearchPopupOpen ? (
        <PlaceSearchPopup
          searchInputRef={searchInputRef}
          regionLabel={selectedRegionLabel}
          filters={placeSearchFilters}
          searchKeyword={searchKeyword}
          searchFilter={searchFilter}
          searchResults={searchResults}
          items={placeItems}
          onInsert={insertion ? insertFromSearch : undefined}
          onCheckout={() => {
            closeSearchPopup();
            handleOpenCheckout();
          }}
          onKeywordChange={setSearchKeyword}
          onSearchFilterChange={setSearchFilter}
          onClose={closeSearchPopup}
          onLoadMore={loadMore}
          onResultClick={(item) => {
            if (insertion) {
              const entry = placeItems.find(entry => entry.result === item);
              if (entry) openSheet(entry.place, {
                fallbackDirectionOrigin: selectedRegionDirectionOrigin,
                mode: "full-popup",
                contextAction: {
                  label: text.cart.routeBreak.add,
                  isInItinerary,
                  onSelect: insertFromSearch,
                },
              });
              return;
            }
            openPlaceSheetFromAttraction({
              attraction: item.attraction,
              markerType: item.markerType,
              touristTrendName: item.touristTrendName,
              rank: item.rank,
              mode: "full-popup",
            });
          }}
        />
      ) : null}
    </section>
  );
}

export default HomePage;
