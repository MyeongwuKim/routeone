/** 선택 장소의 상세·혼잡도·주변 장소·방문 통계·사진·길찾기 데이터를 조회하고 화면 모델로 조합한다. */
import { useEffect, useMemo } from "react";
import { useQueries, useQuery } from "@tanstack/react-query";
import { placeLocalizationApi } from "@/api/placeLocalizationApi";
import { useAuthSession } from "@/hooks/useAuthSession";
import { routeApi } from "@/api/routeApi";
import { fetchDrivingRouteFromCurrentLocation, type DrivingRouteResult } from "@/lib/naverDirectionsApi";
import { fetchWalkingRoute } from "@/features/walking/walkingDirections";
import { WalkingRoutingError, type WalkingRouteResult } from "@/features/walking/walkingTypes";
import { getWalkingRouteText, formatWalkingDistance } from "@/features/walking/walkingRouteText";
import { isTouristPlace } from "@/lib/placeCategory";
import { localizeTourPlaces } from "@/lib/placeLocalization";
import {
  MIN_PLACE_STAY_SUMMARY_VISIT_COUNT,
  mapSheetPlaceToPlaceSnapshotInput,
  resolvePlaceStaySummaryForDisplay,
} from "@/lib/routePlaceSnapshot";
import type { UiText } from "@/lib/uiText";
import {
  fetchNearbyTouristPlaces,
  fetchLclsSystemNameMap,
  fetchTourPlaceDetail,
  fetchTourVisitNotes,
  fetchTouristConcentrationPoints,
} from "@/lib/visitKoreaTourApi";
import type { AppLanguage } from "@/stores/appLanguageStore";
import type { MapSheetPlace } from "@/types/place";
import {
  dedupePlaceImageUrls,
  formatDistance,
  formatDurationMinutes,
  formatStayMinutes,
  formatVisitNotes,
  getNearbyPlaceCategoryLabel,
  getOfficialEnglishDetailValue,
  isExcludedNearbyPlace,
  localizeTourDetailValue,
  preloadImageUrls,
  type PlaceSheetCoordinates,
  type PlaceDirectionMode,
} from "../placeSheetModel";

const TOUR_API_SERVICE_KEY = import.meta.env.VITE_VISITKOREA_SERVICE_KEY;
const LOCALIZATION_RETRY_ATTEMPTS = 5;
const FRESH_LOCALIZATION_RETRY_ATTEMPTS = 2;
const LOCALIZATION_RETRY_DELAY_MS = 1500;
const LOCALIZATION_REFETCH_INTERVAL_MS = 3000;
const LOCALIZATION_MAX_BACKGROUND_REFETCHES = 6;

type PlaceRouteResult = WalkingRouteResult | (DrivingRouteResult & { mode: "driving" });

type PlaceTextCandidate = {
  title: string;
  address: string;
};

function hasKoreanPlaceText(place: PlaceTextCandidate | null | undefined) {
  return Boolean(place && /[가-힣]/u.test(`${place.title} ${place.address}`));
}

function hasKoreanText(value: string) {
  return /[가-힣]/u.test(value);
}

function hasKoreanPlaceTexts(
  places: PlaceTextCandidate[] | null | undefined
) {
  return places?.some(hasKoreanPlaceText) ?? false;
}

type UsePlaceSheetDataParams = {

  appLanguage: AppLanguage;

  currentLocation: PlaceSheetCoordinates;

  routeMode: PlaceDirectionMode;

  isOpen: boolean;
  /** 상세·혼잡도·주변 장소·방문 통계·사진 조회의 기준이 되는 현재 장소 */
  selectedPlace: MapSheetPlace | null;

  shouldLoadOverviewData: boolean;

  shouldLoadRouteData: boolean;

  text: UiText;

  updateSelectedPlace: (place: MapSheetPlace) => void;
};

/**
 * 관광 데이터는 장소 종류와 API 키가 유효할 때만 조회하고, 영어 화면에서는 장소와 개요 번역을 추가로 요청한다.
 * 로그인 전용 방문 통계·사진 Query와 길찾기 실패를 서로 분리해 일부 요청 실패 시에도 가능한 상세 정보는 유지한다.
 * 길찾기는 선택한 기준별로 캐시를 나누며 도보는 정적 보행로 데이터에서 자체 계산한다.
 */
export function usePlaceSheetData({
  appLanguage,
  currentLocation,
  routeMode,
  isOpen,
  selectedPlace,
  shouldLoadOverviewData,
  shouldLoadRouteData,
  text,
  updateSelectedPlace,
}: UsePlaceSheetDataParams) {
  const { isAuthenticated } = useAuthSession();
  const hasTourApiServiceKey = Boolean(TOUR_API_SERVICE_KEY);
  const selectedPlaceKey = selectedPlace
    ? `${selectedPlace.contentId}-${selectedPlace.contentTypeId}`
    : null;

  useEffect(() => {
    if (!isOpen || appLanguage !== "en" || !selectedPlace) {
      return;
    }

    if (!hasKoreanPlaceText(selectedPlace)) {
      return;
    }

    let isCancelled = false;

    void localizeTourPlaces(
      [
        {
          ...selectedPlace,
          id: selectedPlace.contentId,
          contentTypeId: selectedPlace.contentTypeId,
          title: selectedPlace.title,
          address: selectedPlace.address,
        },
      ],
      appLanguage,
      {
        retryUncached: true,
        retryAttempts: FRESH_LOCALIZATION_RETRY_ATTEMPTS,
        retryDelayMs: LOCALIZATION_RETRY_DELAY_MS,
        waitForFresh: true,
      }
    )
      .then((localizedPlaces) => {
        if (isCancelled) {
          return;
        }

        const localizedPlace = localizedPlaces[0];
        if (!localizedPlace) {
          return;
        }

        const localizedTitle = localizedPlace.title.trim();
        const localizedAddress = localizedPlace.address.trim();
        const nextTitle =
          localizedTitle && !hasKoreanText(localizedTitle)
            ? localizedTitle
            : selectedPlace.title;
        const nextAddress =
          localizedAddress && !hasKoreanText(localizedAddress)
            ? localizedAddress
            : selectedPlace.address;

        if (
          nextTitle !== selectedPlace.title ||
          nextAddress !== selectedPlace.address
        ) {
          updateSelectedPlace({
            ...selectedPlace,
            title: nextTitle,
            address: nextAddress,
          });
        }
      })
      .catch((error) => {
        console.warn(text.placeSheet.localizationFallbackWarn, error);
      });

    return () => {
      isCancelled = true;
    };
  }, [
    appLanguage,
    isOpen,
    selectedPlace,
    text.placeSheet.localizationFallbackWarn,
    updateSelectedPlace,
  ]);

  // 두 출처가 각각 도착하는 대로 표시하며 기본 상세의 로딩 여부에는 포함하지 않는다.
  const visitQueries = useQueries({
    queries: (["detailPetTour2", "detailInfo2"] as const).map(operation => ({
      queryKey: ["place-visit-notes", operation, selectedPlaceKey],
      enabled: isOpen && Boolean(selectedPlace?.contentId) && hasTourApiServiceKey,
      queryFn: ({ signal }: { signal: AbortSignal }) => fetchTourVisitNotes(
        TOUR_API_SERVICE_KEY,
        selectedPlace?.contentId ?? "",
        selectedPlace?.contentTypeId ?? "",
        operation,
        signal
      ),
      staleTime: 1000 * 60 * 60 * 24,
      retry: false,
    })),
  });

  const detailQuery = useQuery({
    queryKey: [
      "place-detail",
      "localized-detail-v6",
      selectedPlaceKey,
      appLanguage,
    ],
    enabled: isOpen && Boolean(selectedPlace) && hasTourApiServiceKey,
    queryFn: async () => {
      if (!selectedPlace) {
        throw new Error(text.placeSheet.selectedPlaceMissing);
      }
      const [detail, officialEnglishDetail] = await Promise.all([
        fetchTourPlaceDetail(
          TOUR_API_SERVICE_KEY,
          selectedPlace.contentId,
          selectedPlace.contentTypeId,
          "ko"
        ),
        appLanguage === "en"
          ? fetchTourPlaceDetail(
              TOUR_API_SERVICE_KEY,
              selectedPlace.contentId,
              selectedPlace.contentTypeId,
              "en"
            ).catch(() => null)
          : Promise.resolve(null),
      ]);
      const officialOverview = getOfficialEnglishDetailValue(
        officialEnglishDetail?.overview
      );
      const officialOperatingHours = getOfficialEnglishDetailValue(
        officialEnglishDetail?.operatingHours
      );
      const officialRestDate = getOfficialEnglishDetailValue(
        officialEnglishDetail?.restDate
      );
      const officialInfoCenter = getOfficialEnglishDetailValue(
        officialEnglishDetail?.infoCenter
      );
      let overview = officialOverview || detail.overview;
      let operatingHours = officialOperatingHours || detail.operatingHours;
      let restDate = officialRestDate || detail.restDate;
      let infoCenter = officialInfoCenter || detail.infoCenter;
      const shouldLocalizeMissingDetail =
        appLanguage === "en" &&
        ((detail.overview && !officialOverview) ||
          (detail.operatingHours && !officialOperatingHours) ||
          (detail.restDate && !officialRestDate) ||
          (detail.infoCenter && !officialInfoCenter));

      if (shouldLocalizeMissingDetail) {
        try {
          const localized = await placeLocalizationApi.localizeTourPlaceOverview({
            contentId: selectedPlace.contentId,
            overview: detail.overview,
            operatingHours: detail.operatingHours,
            restDate: detail.restDate,
            infoCenter: detail.infoCenter,
          });
          const localizedDetail = localized.localizeTourPlaceOverview;
          overview = officialOverview || localizedDetail.overview || detail.overview;
          operatingHours =
            officialOperatingHours ||
            localizedDetail.operatingHours ||
            detail.operatingHours;
          restDate =
            officialRestDate || localizedDetail.restDate || detail.restDate;
          infoCenter =
            officialInfoCenter ||
            localizedDetail.infoCenter ||
            detail.infoCenter;
        } catch (error) {
          console.warn(text.placeSheet.localizationFallbackWarn, error);
        }
      }
      const loadedImages = await preloadImageUrls(detail.images);
      return {
        overview,
        images: loadedImages,
        introUnavailable: detail.introUnavailable,
        visitNotes: detail.visitNotes,
        operatingHours,
        restDate,
        infoCenter,
      };
    },
    staleTime: 1000 * 60 * 60 * 24,
    gcTime: 1000 * 60 * 60 * 24 * 7,
  });

  const routeQuery = useQuery<PlaceRouteResult>({
    queryKey: [
      "place-route",
      routeMode,
      selectedPlaceKey,
      selectedPlace?.lat,
      selectedPlace?.lng,
      currentLocation.lat,
      currentLocation.lng,
      appLanguage,
    ],
    enabled: isOpen && shouldLoadRouteData && Boolean(selectedPlace),
    queryFn: async ({ signal }) => {
      if (!selectedPlace) {
        throw new Error(text.placeSheet.selectedPlaceMissing);
      }
      if (routeMode === "walking") {
        return fetchWalkingRoute({
          start: currentLocation,
          goal: { lat: selectedPlace.lat, lng: selectedPlace.lng },
          signal,
        });
      }
      const route = await fetchDrivingRouteFromCurrentLocation({
        startLat: currentLocation.lat,
        startLng: currentLocation.lng,
        goalLat: selectedPlace.lat,
        goalLng: selectedPlace.lng,
        language: appLanguage,
      });
      return { ...route, mode: "driving" as const };
    },
    staleTime: 1000 * 60 * 5,
    gcTime: 1000 * 60 * 30,
    ...(routeMode === "walking" ? { retry: false as const } : {}),
  });

  const placeStaySummaryQuery = useQuery({
    queryKey: ["place-stay-summary", selectedPlaceKey],
    enabled: isOpen && Boolean(selectedPlace),
    queryFn: async () => {
      if (!selectedPlace) {
        throw new Error(text.placeSheet.selectedPlaceMissing);
      }

      const result = await routeApi.placeStaySummary(
        mapSheetPlaceToPlaceSnapshotInput(selectedPlace)
      );
      return result.placeStaySummary;
    },
    staleTime: 1000 * 60 * 30,
    gcTime: 1000 * 60 * 60,
  });

  const placePhotosQuery = useQuery({
    queryKey: [
      "place-photos",
      selectedPlaceKey,
      isAuthenticated ? "authenticated" : "guest",
    ],
    enabled: isOpen && Boolean(selectedPlace),
    queryFn: async () => {
      if (!selectedPlace) {
        throw new Error(text.placeSheet.selectedPlaceMissing);
      }

      const result = await routeApi.placePhotos(
        mapSheetPlaceToPlaceSnapshotInput(selectedPlace),
        12
      );
      return result.placePhotos;
    },
    staleTime: 1000 * 60 * 5,
    gcTime: 1000 * 60 * 30,
  });

  const concentrationTrendQuery = useQuery({
    queryKey: [
      "place-concentration-trend",
      selectedPlace?.signguCode ?? "",
      selectedPlace?.touristTrendName ?? selectedPlace?.title ?? "",
    ],
    enabled:
      isOpen &&
      shouldLoadOverviewData &&
      Boolean(selectedPlace) &&
      (selectedPlace ? isTouristPlace(selectedPlace) : false) &&
      hasTourApiServiceKey &&
      Boolean(selectedPlace?.areaCode) &&
      Boolean(selectedPlace?.signguCode),
    queryFn: async () => {
      if (!selectedPlace) {
        throw new Error(text.placeSheet.selectedPlaceMissing);
      }

      return fetchTouristConcentrationPoints(TOUR_API_SERVICE_KEY, {
        areaCode: selectedPlace.areaCode,
        signguCode: selectedPlace.signguCode,
        touristName: selectedPlace.touristTrendName || selectedPlace.title,
        numOfRows: 40,
      });
    },
    retry: (failureCount, error) => {
      const message = error instanceof Error ? error.message : "";
      if (/403|401/.test(message)) {
        return failureCount < 2;
      }
      return failureCount < 1;
    },
    retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 4000),
    staleTime: 1000 * 60 * 10,
    gcTime: 1000 * 60 * 60,
  });

  const nearbyTouristQuery = useQuery({
    queryKey: [
      "nearby-tourist",
      selectedPlace?.contentId ?? "",
      selectedPlace?.lat ?? 0,
      selectedPlace?.lng ?? 0,
      appLanguage,
    ],
    enabled:
      isOpen &&
      shouldLoadOverviewData &&
      Boolean(selectedPlace) &&
      hasTourApiServiceKey &&
      Number.isFinite(selectedPlace?.lat) &&
      Number.isFinite(selectedPlace?.lng),
    queryFn: async () => {
      if (!selectedPlace) {
        throw new Error(text.placeSheet.selectedPlaceMissing);
      }

      const [nearbyPlaces, lclsNameByCode] = await Promise.all([
        fetchNearbyTouristPlaces(
          TOUR_API_SERVICE_KEY,
          {
            lat: selectedPlace.lat,
            lng: selectedPlace.lng,
            radiusM: 6000,
            numOfRows: 12,
            contentTypeIds: ["12", "39"],
            excludeContentId: selectedPlace.contentId,
          },
          "ko"
        ),
        fetchLclsSystemNameMap(TOUR_API_SERVICE_KEY, "ko").catch(
          (): Record<string, string> => ({})
        ),
      ]);
      const categorizedNearbyPlaces = nearbyPlaces.map((place) => ({
        ...place,
        categoryName:
          lclsNameByCode[place.lclsSystm3] ||
          lclsNameByCode[place.lclsSystm2] ||
          lclsNameByCode[place.lclsSystm1] ||
          getNearbyPlaceCategoryLabel(place),
      }));

      return localizeTourPlaces(categorizedNearbyPlaces, appLanguage, {
        retryUncached: true,
        retryAttempts: LOCALIZATION_RETRY_ATTEMPTS,
        retryDelayMs: LOCALIZATION_RETRY_DELAY_MS,
        waitForFresh: true,
      });
    },
    refetchInterval: (query) =>
      appLanguage === "en" &&
      shouldLoadOverviewData &&
      query.state.dataUpdateCount < LOCALIZATION_MAX_BACKGROUND_REFETCHES &&
      hasKoreanPlaceTexts(query.state.data)
        ? LOCALIZATION_REFETCH_INTERVAL_MS
        : false,
    staleTime: appLanguage === "en" ? 0 : 1000 * 60 * 20,
    gcTime: 1000 * 60 * 60,
  });

  const detailOverview = detailQuery.data?.overview ?? "";
  const detailImages = useMemo(
    () => detailQuery.data?.images ?? [],
    [detailQuery.data]
  );
  const detailOperatingHours = localizeTourDetailValue(
    detailQuery.data?.operatingHours ?? "",
    text
  );
  const detailRestDate = localizeTourDetailValue(
    detailQuery.data?.restDate ?? "",
    text
  );
  const detailInfoCenter = localizeTourDetailValue(
    detailQuery.data?.infoCenter ?? "",
    text
  );
  const canQuery = hasTourApiServiceKey && Boolean(selectedPlace?.contentId);
  const introFailed = detailQuery.isError || detailQuery.data?.introUnavailable;
  // 각 칸이 사용하는 출처만 확인한다. 반려동물 API 장애가 영유아 표시를 막지 않는다.
  function readStatus(sources: typeof visitQueries) {
    if (!selectedPlace?.contentId) return "ready" as const;
    if (!hasTourApiServiceKey || introFailed || sources.some(query => query.isError)) return "failed" as const;
    if (detailQuery.isPending || sources.some(query => query.isPending)) return "pending" as const;
    return "ready" as const;
  }
  const visitStatus = {
    hours: readStatus([]),
    pets: readStatus(visitQueries),
    family: readStatus(visitQueries.slice(1)),
  };
  const retryVisitInfo = () => {
    if (introFailed) void detailQuery.refetch();
    visitQueries.forEach(query => {
      if (query.isError) void query.refetch();
    });
  };
  const detailHoursBadgeValue = detailOperatingHours || detailRestDate;
  const isSelectedPlaceDetailReady =
    !canQuery ||
    (Boolean(selectedPlaceKey) && (detailQuery.isSuccess || detailQuery.isError));
  const activeImageList = useMemo(
    () =>
      dedupePlaceImageUrls([...(selectedPlace?.images ?? []), ...detailImages]),
    [detailImages, selectedPlace?.images]
  );
  const userPlacePhotos = useMemo(
    () => placePhotosQuery.data ?? [],
    [placePhotosQuery.data]
  );
  const userPlacePhotoViewerUrls = useMemo(
    () => userPlacePhotos.map((photo) => photo.imageUrl),
    [userPlacePhotos]
  );
  const routeData = routeQuery.data;
  const walkingRoute: WalkingRouteResult | null = routeData && routeData.mode === "walking" ? routeData : null;
  const routeDurationText = routeData
    ? walkingRoute
      ? text.placeSheet.durationMinutes(Math.ceil(walkingRoute.durationMs / 60_000))
      : formatDurationMinutes(routeData.durationMs, text)
    : null;
  const routeDistanceText = routeData
    ? walkingRoute ? formatWalkingDistance(walkingRoute.distanceM) : formatDistance(routeData.distanceM)
    : null;
  const routePathPoints = useMemo(
    () => routeQuery.data?.path ?? [],
    [routeQuery.data]
  );
  const displayPlaceStaySummary = selectedPlace
    ? resolvePlaceStaySummaryForDisplay(selectedPlace, placeStaySummaryQuery.data)
    : null;
  const averageStayLabel = formatStayMinutes(
    displayPlaceStaySummary?.averageActualStayMinutes,
    text
  );
  const placeStaySummaryVisitCount = displayPlaceStaySummary?.visitCount ?? 0;
  const placeStaySummaryLabel = placeStaySummaryQuery.isFetching
    ? text.placeSheet.stayChecking
    : placeStaySummaryVisitCount === 0
      ? text.placeSheet.stayEmpty
      : placeStaySummaryVisitCount < MIN_PLACE_STAY_SUMMARY_VISIT_COUNT
        ? text.placeSheet.staySamplePending(
            MIN_PLACE_STAY_SUMMARY_VISIT_COUNT
          )
        : averageStayLabel
          ? text.placeSheet.stayAverage(
              averageStayLabel,
              placeStaySummaryVisitCount
            )
          : text.placeSheet.stayEmpty;
  const selectedPlaceTitle = selectedPlace?.title.trim().toLowerCase() ?? "";
  const nearbyTouristPlaces = useMemo(
    () =>
      (nearbyTouristQuery.data ?? [])
        .filter(
          (item) => item.title.trim().toLowerCase() !== selectedPlaceTitle
        )
        .filter((item) => getNearbyPlaceCategoryLabel(item) !== "장소")
        .filter((item) => !isExcludedNearbyPlace(item.title))
        .slice(0, 6),
    [nearbyTouristQuery.data, selectedPlaceTitle]
  );

  return {
    activeImageList,
    concentrationTrendError:
      concentrationTrendQuery.error instanceof Error
        ? concentrationTrendQuery.error.message
        : null,
    concentrationTrendPoints: concentrationTrendQuery.data ?? [],
    visitNotes: formatVisitNotes([
      ...(detailQuery.data?.visitNotes ?? []),
      ...visitQueries.flatMap(query => query.data ?? []),
    ], text),
    visitStatus,
    retryVisitInfo: canQuery ? retryVisitInfo : undefined,
    retryingVisitInfo: detailQuery.isFetching || visitQueries.some(query => query.isFetching),
    detailHoursBadgeValue,
    detailInfoCenter,
    detailOperatingHours,
    detailOverview,
    detailRestDate,
    isConcentrationTrendLoading: concentrationTrendQuery.isFetching,
    isNearbyTouristLoading: nearbyTouristQuery.isFetching,
    isPlacePhotosLoading: placePhotosQuery.isFetching,
    isRouteLoading: routeQuery.isFetching,
    isSelectedPlaceDetailReady,
    isTouristAttraction: selectedPlace ? isTouristPlace(selectedPlace) : false,
    nearbyTouristError:
      nearbyTouristQuery.error instanceof Error
        ? nearbyTouristQuery.error.message
        : null,
    nearbyTouristPlaces,
    placeStaySummaryLabel,
    routeDistanceText,
    routeDurationText,
    routeError: routeQuery.isError
      ? routeMode === "walking"
        ? getWalkingRouteText(appLanguage).errors[routeQuery.error instanceof WalkingRoutingError ? routeQuery.error.code : "DATA_UNAVAILABLE"]
        : text.placeSheet.routeLoadError
      : null,
    walkingRoute,
    routePathPoints,
    selectedPlaceKey,
    userPlacePhotos,
    userPlacePhotoViewerUrls,
  };
}

export type PlaceSheetData = ReturnType<typeof usePlaceSheetData>;
