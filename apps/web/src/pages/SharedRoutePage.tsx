/**
 * 진입 경로: 하단 공유 루트 탭 또는 좋아요한 루트
 *
 * 공개 경로를 정렬·지역·일수·태그 조건으로 무한 조회하고, 선택한 경로의 DAY 일정을 상세 팝업에 표시한다.
 * 좋아요는 목록과 상세 캐시에 낙관적으로 반영하며, 경로 담기·작성자 차단·신고 후 관련 목록을 갱신한다.
 * 좋아요 목록은 전체 지역에서 시작하고, 탐색 지역과 별도로 시·도 필터를 적용한다.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  MdArrowForward,
  MdBlock,
  MdClose,
  MdFlag,
  MdOutlinePlace,
  MdSell,
} from "react-icons/md";
import { routeApi } from "@/api/routeApi";
import { moderationApi } from "@/api/moderationApi";
import {
  BLOCKED_USERS_QUERY_KEY,
  userBlockApi,
} from "@/api/userBlockApi";
import { LuEllipsis, LuHeart, LuListFilter, LuRoute } from "react-icons/lu";
import { AppLoadingCard } from "@/components/feedback/AppLoadingOverlay";
import EmptyState from "@/components/feedback/EmptyState";
import RouteListSkeleton from "@/components/feedback/RouteListSkeleton";
import SharedRouteToolbar from "@/features/shared-route/components/SharedRouteToolbar";
import ServiceAreaSelect from "@/components/inputs/ServiceAreaSelect";
import { createHomeSelectionParams, HOME_RECOMMENDATIONS_ANCHOR } from "@/features/home/recommendations/homeRecommendations";
import { selectExploreRegion as selectServiceRegion } from "@/features/service-area/serviceAreaSelection";
import {
  GANGWON_ONLY,
  getServiceArea,
  resolveServiceRegion,
  type ServiceAreaId,
} from "@/data/serviceAreas";
import DayRoutePopup from "@/features/my-route/components/DayRoutePopup";
import RouteCheckoutModal from "@/features/route-checkout/components/RouteCheckoutModal";
import type { PlannedRouteDay } from "@/features/route-checkout/models/routePlanTypes";
import "@/features/shared-route/sharedRoute.css";
import SharedRouteCard from "@/features/shared-route/components/SharedRouteCard";
import SharedRouteFilterDialog from "@/features/shared-route/components/SharedRouteFilterDialog";
import SharedRouteReportDialog from "@/features/shared-route/components/SharedRouteReportDialog";
import SharedRouteDetailSkeleton from "@/features/shared-route/components/SharedRouteDetailSkeleton";
import SharedRouteOverview from "@/features/shared-route/components/SharedRouteOverview";
import SharedRouteAuthor from "@/features/shared-route/components/SharedRouteAuthor";
import { getSharedRouteTitle } from "@/features/shared-route/sharedRouteCardModel";
import {
  createSavedPlacesFromRoutePlan,
  getRoutePlanStartLocation,
  getRoutePlanTripDays,
} from "@/features/shared-route/sharedRouteCheckout";
import {
  getActiveFilterCount,
  getFilterLabel,
  getSharedRouteFilterOptions,
  getSharedRouteRecommendationSelection,
  routeMatchesFilters,
} from "@/features/shared-route/sharedRouteFilters";
import {
  getRouteDetailPlaceLocalizationCandidates,
  getSharedRoutePlaceLocalizationCandidates,
  getSharedRoutePlaceLocalizationKey,
  localizeRouteDetailPlaces,
  toSharedDayPopupRoute,
  localizeSharedRoutePlaces,
} from "@/features/shared-route/sharedRouteLocalization";
import {
  SHARED_ROUTE_PAGE_SIZE,
  getRouteSortTime,
  getSharedRoutePageCopy,
  type SharedRoutePageMode,
} from "@/features/shared-route/sharedRouteListModel";
import {
  getSharedRouteConnection,
  getSharedRouteInfiniteList,
  removeSharedRouteOwnerFromInfiniteData,
  removeSharedRouteFromInfiniteData,
  type SharedRouteInfiniteData,
} from "@/features/shared-route/queries/sharedRouteCache";
import {
  getRouteDetailQueryKey,
  getSharedRouteListQueryKey,
  LIKED_SHARED_ROUTES_QUERY_KEY,
  SHARED_ROUTES_QUERY_KEY,
} from "@/features/shared-route/queries/sharedRouteQueryKeys";
import { useSharedRouteLike } from "@/features/shared-route/hooks/useSharedRouteLike";
import { useSharedRouteFilters } from "@/features/shared-route/hooks/useSharedRouteFilters";
import { getSortedRouteDays } from "@/features/my-route/routeDisplay";
import type {
  SharedRouteOwnerFieldsFragment,
  SharedRouteReportReason,
} from "@/generated/graphql";
import { useAuthSession } from "@/hooks/useAuthSession";
import { useLoginRequest } from "@/hooks/useLoginRequest";
import { getAccountDisplayName } from "@/lib/accountDisplay";
import { localizeTourPlaces } from "@/lib/placeLocalization";
import { useAppLanguageStore } from "@/stores/appLanguageStore";
import { useMapSheetStore } from "@/stores/mapSheetStore";
import { useEffectiveServiceArea } from "@/stores/serviceAreaStore";
import { useUiText } from "@/lib/uiText";
import { useUiModalStore } from "@/stores/uiModalStore";
import { useUiToastStore } from "@/stores/uiToastStore";
import type { MapSheetPlace } from "@/types/place";

type SharedRoutePageProps = {

  mode?: SharedRoutePageMode;
};

// 둘러보기에서 좋아요 목록을 거쳐 같은 방문 기록으로 돌아올 때만 위치를 복원한다.
let lastFeedPosition: { key: string; top: number } | undefined;

function SharedRoutePage({ mode = "feed" }: SharedRoutePageProps) {
  const text = useUiText();
  const appLanguage = useAppLanguageStore((state) => state.language);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { isAuthenticated } = useAuthSession();
  const requestLogin = useLoginRequest();
  const openModal = useUiModalStore((state) => state.openModal);
  const showToast = useUiToastStore((state) => state.showToast);
  const effectiveArea = useEffectiveServiceArea();
  const {
    areaId: selectedAreaId,
    selectArea: selectFilterArea,
    sortKey,
    setSortKey,
    activeFilters,
    draftFilters,
    isFilterDialogOpen,
    applyFilters: handleApplyFilters,
    setDuration,
    clearActiveFilters: handleClearActiveFilters,
    clearDraftFilters: handleClearDraftFilters,
    closeFilterDialog,
    openFilterDialog,
    openFilterDialogWithCandidate,
    replaceActiveFiltersWithCandidate,
    removeActiveFilter: handleRemoveActiveFilter,
    toggleDraftFilter: handleToggleDraftFilter,
  } = useSharedRouteFilters(appLanguage, mode, effectiveArea.id);
  const selectedArea = GANGWON_ONLY
    ? getServiceArea("gangwon")
    : selectedAreaId ? getServiceArea(selectedAreaId) : null;
  const exploreArea = mode === "feed" ? selectedArea ?? effectiveArea : effectiveArea;
  const likedArea = mode === "liked" && !GANGWON_ONLY ? selectedArea : null;
  const serviceArea = mode === "liked" ? likedArea : exploreArea;
  const serviceAreaId = serviceArea?.id ?? null;
  const resetMapSheet = useMapSheetStore((state) => state.resetSheet);
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(null);
  const [reportRouteId, setReportRouteId] = useState<string | null>(null);
  const [checkoutRoutePlan, setCheckoutRoutePlan] = useState<
    PlannedRouteDay[] | null
  >(null);
  const blockMutation = useMutation({
    mutationFn: userBlockApi.blockUser,
    onSuccess: (result) => {
      const blockedUser = result.blockUser;
      queryClient.setQueriesData<SharedRouteInfiniteData>(
        { queryKey: SHARED_ROUTES_QUERY_KEY },
        (current) =>
          removeSharedRouteOwnerFromInfiniteData(
            current,
            "feed",
            blockedUser.id
          )
      );
      queryClient.setQueriesData<SharedRouteInfiniteData>(
        { queryKey: LIKED_SHARED_ROUTES_QUERY_KEY },
        (current) =>
          removeSharedRouteOwnerFromInfiniteData(
            current,
            "liked",
            blockedUser.id
          )
      );
      setSelectedRouteId(null);
      setCheckoutRoutePlan(null);
      void queryClient.invalidateQueries({ queryKey: BLOCKED_USERS_QUERY_KEY });
      void queryClient.invalidateQueries({ queryKey: ["place-photos"] });
      showToast(
        text.userBlock.blockedToast(
          getAccountDisplayName(blockedUser, text.account.fallbackName)
        ), 1800, "success"
      );
    },
    onError: (error) => {
      showToast(
        error instanceof Error ? error.message : text.userBlock.blockFailed,
        3000, "error"
      );
    },
  });
  const reportMutation = useMutation({
    mutationFn: ({
      routeId,
      reason,
      details,
    }: {
      routeId: string;
      reason: SharedRouteReportReason;
      details: string | null;
    }) => moderationApi.reportSharedRoute(routeId, reason, details),
    onSuccess: (_result, { routeId }) => {
      queryClient.setQueriesData<SharedRouteInfiniteData>(
        { queryKey: SHARED_ROUTES_QUERY_KEY },
        (current) =>
          removeSharedRouteFromInfiniteData(current, "feed", routeId)
      );
      queryClient.setQueriesData<SharedRouteInfiniteData>(
        { queryKey: LIKED_SHARED_ROUTES_QUERY_KEY },
        (current) =>
          removeSharedRouteFromInfiniteData(current, "liked", routeId)
      );
      queryClient.removeQueries({ queryKey: getRouteDetailQueryKey(routeId) });
      setReportRouteId(null);
      setSelectedRouteId(null);
      setCheckoutRoutePlan(null);
      showToast(text.sharedRouteReport.submitted, 1800, "success");
    },
    onError: (error) => {
      showToast(
        error instanceof Error
          ? error.message
          : text.sharedRouteReport.submitFailed,
        3000, "error"
      );
    },
  });
  const routeListScrollRef = useRef<HTMLDivElement>(null);
  const location = useLocation();
  const feedKey = JSON.stringify([location.key, serviceAreaId, appLanguage, sortKey, activeFilters]);
  const loadMoreTriggerRef = useRef<HTMLDivElement>(null);
  const previousAuthStateRef = useRef(isAuthenticated);
  const handleOpenRoute = useCallback(
    (route: { id: string }) => setSelectedRouteId(route.id),
    []
  );

  useEffect(() => {
    if (previousAuthStateRef.current === isAuthenticated) {
      return;
    }

    previousAuthStateRef.current = isAuthenticated;
    setSelectedRouteId(null);
    void queryClient.invalidateQueries({ queryKey: SHARED_ROUTES_QUERY_KEY });
    void queryClient.invalidateQueries({
      queryKey: LIKED_SHARED_ROUTES_QUERY_KEY,
    });
  }, [isAuthenticated, queryClient]);
  const pageCopy = getSharedRoutePageCopy(text, mode);
  const isLikedAreaFiltered = !GANGWON_ONLY && mode === "liked" && likedArea !== null;
  const recommendationSelection = getSharedRouteRecommendationSelection(exploreArea.id, activeFilters.regions);
  const recommendedCoursesLink = {
    to: {
      pathname: "/home",
      search: createHomeSelectionParams(recommendationSelection).toString(),
      hash: HOME_RECOMMENDATIONS_ANCHOR,
    },
    onClick: () => {
      if (selectedAreaId === null) selectFilterArea(exploreArea.id);
    },
    children: <>
      {text.sharedRoute.browseRecommendedCourses}
      <MdArrowForward aria-hidden="true" className="shrink-0 text-base" />
    </>,
  };
  const routeListQueryKey = getSharedRouteListQueryKey(mode, serviceAreaId);
  const routeListQuery = useInfiniteQuery({
    queryKey: routeListQueryKey,
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }) =>
      mode === "liked"
        ? routeApi.likedSharedRouteConnection({
            regionTag: likedArea?.label,
            limit: SHARED_ROUTE_PAGE_SIZE,
            cursor: pageParam,
          })
        : routeApi.sharedRouteConnection({
            regionTag: exploreArea.label,
            limit: SHARED_ROUTE_PAGE_SIZE,
            cursor: pageParam,
          }),
    getNextPageParam: (lastPage) => {
      const pageInfo = getSharedRouteConnection(lastPage, mode).pageInfo;

      return pageInfo.hasNextPage ? pageInfo.endCursor : undefined;
    },
  });
  const {
    fetchNextPage: fetchNextRoutePage,
    hasNextPage: hasNextRoutePage,
    isFetchingNextPage: isFetchingNextRoutePage,
    isFetchNextPageError: isNextRoutePageError,
  } = routeListQuery;
  const routes = useMemo(
    () =>
      getSharedRouteInfiniteList(
        routeListQuery.data as SharedRouteInfiniteData | undefined,
        mode
      ),
    [routeListQuery.data, mode]
  );
  const {
    applyLikeState,
    pendingLikeRouteIds,
    toggleLike: handleToggleLike,
  } = useSharedRouteLike({
    mode,
    serviceAreaId,
  });
  const routePlaceLocalizationCandidates = useMemo(
    () => getSharedRoutePlaceLocalizationCandidates(routes),
    [routes]
  );
  const routePlaceLocalizationKey = useMemo(
    () => getSharedRoutePlaceLocalizationKey(routePlaceLocalizationCandidates),
    [routePlaceLocalizationCandidates]
  );
  const routePlaceLocalizationQuery = useQuery({
    queryKey: [
      "shared-route-place-localizations",
      appLanguage,
      routePlaceLocalizationKey,
    ],
    enabled:
      appLanguage === "en" && routePlaceLocalizationCandidates.length > 0,
    queryFn: () =>
      localizeTourPlaces(routePlaceLocalizationCandidates, appLanguage, {
        retryUncached: true,
        retryAttempts: 3,
        waitForFresh: true,
      }),
  });
  const displayRoutes = useMemo(
    () => {
      const routesWithLikes = routes.map(applyLikeState);

      return appLanguage === "en"
        ? localizeSharedRoutePlaces(
            routesWithLikes,
            routePlaceLocalizationQuery.data ?? []
          )
        : routesWithLikes;
    },
    [appLanguage, applyLikeState, routePlaceLocalizationQuery.data, routes]
  );
  const filterOptions = useMemo(
    () =>
      getSharedRouteFilterOptions(
        displayRoutes,
        text,
        serviceArea?.regions.map((region) => region.label)
      ),
    [displayRoutes, serviceArea, text]
  );
  const handleRequestPlaceRouteFilter = useCallback(
    (place: MapSheetPlace) => {
      const codedRegion = serviceArea
        ? serviceArea.regions.find(
            (region) =>
              region.sigunguCode === place.signguCode ||
              region.adminCode === place.signguCode ||
              place.address.includes(region.label)
          )?.label
        : resolveServiceRegion(
            `${place.areaCode}:${place.signguCode}`,
            place.signguCode
          )?.region.label;
      const optionRegion = filterOptions.placeRegions.find((regionOption) =>
        regionOption.categories.some((category) =>
          category.places.includes(place.title)
        )
      )?.region;

      replaceActiveFiltersWithCandidate({
        type: "place",
        value: place.title,
        region:
          codedRegion ??
          optionRegion ??
          serviceArea?.defaultRegion.label ??
          text.sharedRouteCard.unknownRegion,
      });
      resetMapSheet();
      setSelectedRouteId(null);

      window.requestAnimationFrame(() => {
        routeListScrollRef.current?.scrollTo({
          top: 0,
          behavior: "smooth",
        });
      });
    },
    [
      filterOptions.placeRegions,
      replaceActiveFiltersWithCandidate,
      resetMapSheet,
      serviceArea,
      text.sharedRouteCard.unknownRegion,
    ]
  );

  const handleSelectServiceArea = useCallback(
    (nextAreaId: ServiceAreaId | null) => {
      if (nextAreaId === serviceAreaId) {
        return;
      }

      selectFilterArea(nextAreaId);
      if (mode === "feed" && nextAreaId) {
        selectServiceRegion(nextAreaId);
        void queryClient.invalidateQueries({ queryKey: ["gangwon-attractions"] });
        void queryClient.invalidateQueries({ queryKey: ["festivals"] });
        void queryClient.invalidateQueries({ queryKey: ["nearby-tourist"] });
      }

      resetMapSheet();
      setSelectedRouteId(null);
      setCheckoutRoutePlan(null);

      window.requestAnimationFrame(() => {
        routeListScrollRef.current?.scrollTo({
          top: 0,
          behavior: "smooth",
        });
      });
    },
    [
      mode,
      queryClient,
      resetMapSheet,
      selectFilterArea,
      serviceAreaId,
    ]
  );
  const handleShowAllLikedRegions = () => handleSelectServiceArea(null);
  const activeFilterCount = getActiveFilterCount(activeFilters);
  const filteredRoutes = useMemo(() => {
    return displayRoutes
      .filter((route) => routeMatchesFilters(route, activeFilters, text))
      .sort((left, right) => {
        if (sortKey === "likes-desc") {
          const likeCountDifference = right.likeCount - left.likeCount;

          return (
            likeCountDifference ||
            getRouteSortTime(right) - getRouteSortTime(left)
          );
        }

        const sharedTimeDifference =
          sortKey === "shared-desc"
            ? getRouteSortTime(right) - getRouteSortTime(left)
            : getRouteSortTime(left) - getRouteSortTime(right);

        return sharedTimeDifference || right.likeCount - left.likeCount;
      });
  }, [activeFilters, displayRoutes, sortKey, text]);
  const feedReady = mode === "feed" && filteredRoutes.length > 0;
  useLayoutEffect(() => {
    const list = routeListScrollRef.current;
    if (!feedReady || !list) return;
    list.scrollTop = lastFeedPosition?.key === feedKey ? lastFeedPosition.top : 0;
    return () => {
      lastFeedPosition = { key: feedKey, top: list.scrollTop };
    };
  }, [feedKey, feedReady]);
  const canShowEmptyRoutes =
    !routeListQuery.isLoading &&
    !routeListQuery.isError &&
    !hasNextRoutePage &&
    !isFetchingNextRoutePage;
  const shouldSearchMoreForActiveFilters =
    activeFilterCount > 0 &&
    displayRoutes.length > 0 &&
    filteredRoutes.length === 0 &&
    Boolean(hasNextRoutePage) &&
    !isFetchingNextRoutePage &&
    !isNextRoutePageError;
  const shouldShowBottomLoadingCard =
    isFetchingNextRoutePage ||
    shouldSearchMoreForActiveFilters;
  const selectedRouteQuery = useQuery({
    queryKey: getRouteDetailQueryKey(selectedRouteId),
    enabled: Boolean(selectedRouteId),
    queryFn: async () => {
      if (!selectedRouteId) {
        throw new Error(text.sharedRoute.selectedRouteMissing);
      }

      const result = await routeApi.sharedRouteById(selectedRouteId);

      if (!result.route) {
        throw new Error(text.sharedRoute.routeNotFound);
      }

      return result;
    },
  });
  const selectedRoute = selectedRouteQuery.data?.route ?? null;
  const selectedRoutePlaceLocalizationCandidates = useMemo(
    () => getRouteDetailPlaceLocalizationCandidates(selectedRoute),
    [selectedRoute]
  );
  const selectedRoutePlaceLocalizationKey = useMemo(
    () =>
      getSharedRoutePlaceLocalizationKey(selectedRoutePlaceLocalizationCandidates),
    [selectedRoutePlaceLocalizationCandidates]
  );
  const selectedRoutePlaceLocalizationQuery = useQuery({
    queryKey: [
      "shared-route-detail-place-localizations",
      selectedRouteId,
      appLanguage,
      selectedRoutePlaceLocalizationKey,
    ],
    enabled:
      appLanguage === "en" &&
      selectedRoutePlaceLocalizationCandidates.length > 0,
    queryFn: () =>
      localizeTourPlaces(selectedRoutePlaceLocalizationCandidates, appLanguage, {
        retryUncached: true,
        retryAttempts: 3,
        waitForFresh: true,
      }),
  });
  const reusableRoutePlaceLocalizationIds = useMemo(
    () =>
      new Set(
        (routePlaceLocalizationQuery.data ?? []).map((place) => place.id)
      ),
    [routePlaceLocalizationQuery.data]
  );
  const hasReusableSelectedRouteLocalizations =
    selectedRoutePlaceLocalizationCandidates.length > 0 &&
    selectedRoutePlaceLocalizationCandidates.every((place) =>
      reusableRoutePlaceLocalizationIds.has(place.id)
    );
  const selectedRouteLocalizedPlaces = useMemo(() => {
    const localizedById = new Map(
      [
        ...(selectedRoutePlaceLocalizationQuery.data ?? []),
        ...(routePlaceLocalizationQuery.data ?? []),
      ].map((place) => [place.id, place])
    );

    return [...localizedById.values()];
  }, [
    routePlaceLocalizationQuery.data,
    selectedRoutePlaceLocalizationQuery.data,
  ]);
  const isSelectedRouteLocalizationLoading =
    appLanguage === "en" &&
    selectedRoutePlaceLocalizationCandidates.length > 0 &&
    !hasReusableSelectedRouteLocalizations &&
    selectedRoutePlaceLocalizationQuery.isFetching;
  const displaySelectedRoute = useMemo(
    () => {
      const routeWithLikes = selectedRoute ? applyLikeState(selectedRoute) : null;

      const localizedRoute = appLanguage === "en"
        ? localizeRouteDetailPlaces(
            routeWithLikes,
            selectedRouteLocalizedPlaces
          )
        : routeWithLikes;
      return localizedRoute ? toSharedDayPopupRoute(localizedRoute) : null;
    },
    [appLanguage, applyLikeState, selectedRoute, selectedRouteLocalizedPlaces]
  );
  const selectedRouteDay = displaySelectedRoute
    ? (getSortedRouteDays(displaySelectedRoute)[0] ?? null)
    : null;
  const checkoutSavedPlaces = useMemo(
    () => (checkoutRoutePlan ? createSavedPlacesFromRoutePlan(checkoutRoutePlan) : []),
    [checkoutRoutePlan]
  );
  const checkoutCandidatePlaces = useMemo(
    () => checkoutSavedPlaces.map((item) => item.place),
    [checkoutSavedPlaces]
  );
  const checkoutStartLocation = useMemo(
    () => (checkoutRoutePlan ? getRoutePlanStartLocation(checkoutRoutePlan) : null),
    [checkoutRoutePlan]
  );
  const checkoutTripDays = useMemo(
    () => (checkoutRoutePlan ? getRoutePlanTripDays(checkoutRoutePlan) : 1),
    [checkoutRoutePlan]
  );

  useEffect(() => {
    const root = routeListScrollRef.current;
    const target = loadMoreTriggerRef.current;

    if (!target || !hasNextRoutePage || isNextRoutePageError) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const isVisible = entries.some((entry) => entry.isIntersecting);

        if (
          isVisible &&
          hasNextRoutePage &&
          !isFetchingNextRoutePage &&
          !isNextRoutePageError
        ) {
          void fetchNextRoutePage();
        }
      },
      {
        root,
        rootMargin: "180px 0px",
      }
    );

    observer.observe(target);

    return () => {
      observer.disconnect();
    };
  }, [
    fetchNextRoutePage,
    hasNextRoutePage,
    isFetchingNextRoutePage,
    isNextRoutePageError,
  ]);

  useEffect(() => {
    if (!shouldSearchMoreForActiveFilters) {
      return;
    }

    void fetchNextRoutePage();
  }, [fetchNextRoutePage, shouldSearchMoreForActiveFilters]);

  const handleRequestCheckoutFromSharedRoute = (
    routePlan: PlannedRouteDay[]
  ) => {
    const placeCount = createSavedPlacesFromRoutePlan(routePlan).length;

    if (placeCount === 0) {
      showToast(text.cart.noPlacesToSaveToast);
      return;
    }

    setCheckoutRoutePlan(routePlan);
  };
  const handleCloseCheckout = () => {
    setCheckoutRoutePlan(null);
  };
  const handleRequestBlock = (owner: SharedRouteOwnerFieldsFragment) => {
    if (!isAuthenticated) {
      requestLogin("block-shared-route-author");
      return;
    }

    const displayName = getAccountDisplayName(
      owner,
      text.account.fallbackName
    );
    openModal({
      title: text.userBlock.confirmTitle(displayName),
      description: text.userBlock.confirmDescription,
      detail: text.userBlock.confirmDetail,
      actions: [
        {
          label: text.common.cancel,
          variant: "secondary",
        },
        {
          label: text.userBlock.block,
          variant: "danger",
          onClick: () => blockMutation.mutate(owner.id),
        },
      ],
    });
  };
  const handleRequestReport = (routeId: string) => {
    if (!isAuthenticated) {
      requestLogin("report-shared-route");
      return;
    }

    setReportRouteId(routeId);
  };

  return (
    <section className="relative flex h-full min-h-0 flex-col gap-3 bg-paper dark:bg-transparent">
      <div className="flex max-h-[40%] shrink-0 flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2 empty:hidden">
          {!GANGWON_ONLY && (
            <ServiceAreaSelect
              value={serviceAreaId}
              onChange={handleSelectServiceArea}
              onSelectAll={mode === "liked" ? handleShowAllLikedRegions : undefined}
              className="w-36"
            />
          )}
        </div>

        <SharedRouteToolbar
          filters={activeFilters}
          count={activeFilterCount}
          sort={sortKey}
          onSort={setSortKey}
          onDuration={setDuration}
          onClear={handleClearActiveFilters}
          onOpen={openFilterDialog}
        />

        {activeFilterCount > Number(Boolean(activeFilters.duration)) ? (
          <div className="flex min-h-0 flex-wrap gap-1.5 overflow-y-auto">
            {activeFilters.tags.map((tag) => (
              <button
                key={`tag:${tag}`}
                type="button"
                onClick={() =>
                  handleRemoveActiveFilter({ type: "tag", value: tag })
                }
                className="inline-flex max-w-full items-center gap-1 rounded-full border border-brand-200 bg-brand-50 px-2.5 py-1.5 text-[11px] font-black text-brand-700 dark:border-brand-400/30 dark:bg-brand-400/10 dark:text-brand-100"
              >
                <MdSell className="shrink-0 text-xs" />
                <span className="min-w-0 truncate">
                  {getFilterLabel({ type: "tag", value: tag }, text)}
                </span>
                <MdClose className="shrink-0 text-xs" />
              </button>
            ))}
            {activeFilters.regions.map((region) => (
              <button
                key={`region:${region}`}
                type="button"
                onClick={() =>
                  handleRemoveActiveFilter({ type: "region", value: region })
                }
                className="inline-flex max-w-full items-center gap-1 rounded-full border border-brand-200 bg-brand-50 px-2.5 py-1.5 text-[11px] font-black text-brand-700 dark:border-brand-400/30 dark:bg-brand-400/10 dark:text-brand-100"
              >
                <MdOutlinePlace className="shrink-0 text-xs" />
                <span className="min-w-0 truncate">
                  {getFilterLabel({ type: "region", value: region }, text)}
                </span>
                <MdClose className="shrink-0 text-xs" />
              </button>
            ))}
            {activeFilters.places.map((place) => (
              <button
                key={`place:${place.region}:${place.name}`}
                type="button"
                onClick={() =>
                  handleRemoveActiveFilter({
                    type: "place",
                    value: place.name,
                    region: place.region,
                  })
                }
                className="inline-flex max-w-full items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-black text-slate-600 dark:border-brand-400/25 dark:bg-[#0b211f] dark:text-slate-200"
              >
                <MdOutlinePlace className="shrink-0 text-xs" />
                <span className="min-w-0 truncate">
                  {getFilterLabel(
                    {
                      type: "place",
                      value: place.name,
                      region: place.region,
                    },
                    text
                  )}
                </span>
                <MdClose className="shrink-0 text-xs" />
              </button>
            ))}
            <button
              type="button"
              onClick={handleClearActiveFilters}
              className="inline-flex items-center rounded-full px-2.5 py-1.5 text-[11px] font-black text-slate-400 transition hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-200"
            >
              {text.sharedRoute.clearActiveFilters}
            </button>
          </div>
        ) : null}
      </div>

      <div
        ref={routeListScrollRef}
        data-shared-feed={mode}
        className={`scrollbar-hide min-h-0 flex-1 space-y-8 overflow-y-auto px-px pt-1 ${mode === "feed" ? "-mb-4 pb-4" : ""}`}
      >
        {routeListQuery.isError && routes.length === 0 ? (
          <div className="rounded-2xl border border-rose-100 bg-rose-50 p-4 text-sm font-semibold text-rose-700 dark:border-rose-400/30 dark:bg-rose-950/30 dark:text-rose-200">
            <p>{pageCopy.error}</p>
            <button
              type="button"
              onClick={() => void routeListQuery.refetch()}
              className="mt-3 rounded-full bg-rose-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-rose-700 disabled:cursor-wait disabled:opacity-60"
              disabled={routeListQuery.isFetching}
            >
              {text.common.retry}
            </button>
          </div>
        ) : null}

        {routeListQuery.isLoading && routes.length === 0 ? (
          <RouteListSkeleton variant="shared" />
        ) : null}

        {canShowEmptyRoutes && filteredRoutes.length === 0 && (
          <div className="flex min-h-full flex-col">
            {activeFilterCount > 0 ? (
              <EmptyState
                icon={LuListFilter}
                title={text.sharedRoute.noFilteredTitle}
                description={text.sharedRoute.noFilteredFooter}
                action={
                  <button type="button" onClick={handleClearActiveFilters}>
                    {text.common.resetFilters}
                  </button>
                }
              />
            ) : mode === "feed" ? (
              <EmptyState
                icon={LuRoute}
                title={pageCopy.empty}
                description={text.sharedRoute.emptyFeedDescription}
                action={<Link {...recommendedCoursesLink} />}
              />
            ) : isLikedAreaFiltered ? (
              <EmptyState
                icon={LuHeart}
                title={text.sharedRoute.emptyLikedAreaTitle}
                description={text.sharedRoute.emptyLikedAreaFooter}
                action={
                  <button type="button" onClick={handleShowAllLikedRegions}>
                    {text.sharedRoute.viewAllLikedRegions}
                  </button>
                }
              />
            ) : (
              <EmptyState
                icon={LuHeart}
                title={pageCopy.empty}
                description={text.sharedRoute.emptyLikedFooter}
                action={<Link to="/shared-route">{text.sharedRoute.browseSharedRoutes}</Link>}
              />
            )}
          </div>
        )}

        {filteredRoutes.length > 0 && (
          <div className="shared-route-stories grid items-start gap-x-6 gap-y-6">
            {filteredRoutes.map((route) => (
              <SharedRouteCard
                key={route.id}
                route={route}
                isLiked={route.likedByMe}
                isLikePending={pendingLikeRouteIds.has(route.id)}
                onToggleLike={handleToggleLike}
                onOpen={handleOpenRoute}
                onRequestFilter={openFilterDialogWithCandidate}
              />
            ))}
          </div>
        )}

        {mode === "feed" && filteredRoutes.length > 0 && !hasNextRoutePage && (
          <Link
            {...recommendedCoursesLink}
            className="flex min-h-11 items-center justify-center gap-1.5 text-sm font-semibold text-brand-800 hover:underline dark:text-brand-100"
          />
        )}
        {hasNextRoutePage ? (
          <div ref={loadMoreTriggerRef} className="h-8" aria-hidden="true" />
        ) : null}

        {shouldShowBottomLoadingCard ? (
          <div className="py-2">
            <AppLoadingCard
              title={
                activeFilterCount > 0 && filteredRoutes.length === 0
                  ? text.sharedRoute.searchingConditions
                  : text.sharedRoute.loadingNext
              }
              animation="running"
              compact
            />
          </div>
        ) : null}

        {isNextRoutePageError ? (
          <div className="rounded-2xl border border-rose-100 bg-rose-50 p-4 text-center text-sm font-semibold text-rose-700 dark:border-rose-400/30 dark:bg-rose-950/30 dark:text-rose-200">
            <p>{pageCopy.error}</p>
            <button
              type="button"
              onClick={() => void fetchNextRoutePage()}
              className="mt-3 rounded-full bg-rose-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-rose-700 disabled:cursor-wait disabled:opacity-60"
              disabled={isFetchingNextRoutePage}
            >
              {text.common.retry}
            </button>
          </div>
        ) : null}
      </div>
      {isFilterDialogOpen ? (
        <SharedRouteFilterDialog
          filters={draftFilters}
          tagOptions={filterOptions.tags}
          placeRegions={filterOptions.placeRegions}
          serviceAreaId={serviceArea?.id}
          onToggle={handleToggleDraftFilter}
          onClear={handleClearDraftFilters}
          onClose={closeFilterDialog}
          onConfirm={handleApplyFilters}
        />
      ) : null}
      {selectedRouteId &&
      (selectedRouteQuery.isLoading || isSelectedRouteLocalizationLoading) ? (
        <SharedRouteDetailSkeleton
          route={displayRoutes.find((route) => route.id === selectedRouteId)}
          onClose={() => setSelectedRouteId(null)}
        />
      ) : null}
      {selectedRouteId && selectedRouteQuery.isError ? (
        <div className="fixed inset-0 z-[2300] flex items-center justify-center bg-white px-4 dark:bg-[#071718]">
          <div className="w-full max-w-sm rounded-2xl border border-rose-100 bg-rose-50 p-4 text-center shadow-sm dark:border-rose-400/30 dark:bg-rose-950/30">
            <p className="text-sm font-bold text-rose-700 dark:text-rose-200">
              {text.sharedRoute.detailError}
            </p>
            <div className="mt-3 flex justify-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedRouteId(null)}
                className="rounded-full border border-rose-200 bg-white px-4 py-2 text-xs font-bold text-rose-700 dark:border-rose-400/30 dark:bg-rose-950/30 dark:text-rose-100"
              >
                {text.common.close}
              </button>
              <button
                type="button"
                onClick={() => void selectedRouteQuery.refetch()}
                className="rounded-full bg-brand-600 px-4 py-2 text-xs font-bold text-white disabled:cursor-wait disabled:opacity-60"
                disabled={selectedRouteQuery.isFetching}
              >
                {text.common.retry}
              </button>
            </div>
          </div>
        </div>
      ) : null}
      {displaySelectedRoute &&
      selectedRouteDay &&
      !isSelectedRouteLocalizationLoading ? (
        <DayRoutePopup
          route={displaySelectedRoute}
          day={selectedRouteDay}
          isReadOnly
          headerLabel="SHARED ROUTE"
          headerBadge={
            displaySelectedRoute.isMine ? text.sharedRoute.mineBadge : undefined
          }
          headerIdentity={
            <div className="shared-route-identity flex min-w-0 items-center gap-2">
              <SharedRouteAuthor
                owner={displaySelectedRoute.owner}
                className="min-w-0 flex-1"
              />
              {isAuthenticated && !displaySelectedRoute.isMine ? (
                <details className="relative ml-auto shrink-0"
                  onKeyDown={event => { if (event.key === "Escape") event.currentTarget.open = false; }}
                  onBlur={event => {
                    if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
                  }}>
                  <summary className="grid size-11 cursor-pointer list-none place-items-center text-xl [&::-webkit-details-marker]:hidden"
                    aria-label={`${text.userBlock.block} · ${text.sharedRouteReport.report}`}>
                    <LuEllipsis aria-hidden />
                  </summary>
                  <div className="absolute right-0 top-full z-10 w-36 rounded-xl bg-white py-1 shadow-lg ring-1 ring-black/5 dark:bg-slate-800">
                    <button
                      type="button"
                      aria-label={text.userBlock.blockAria(
                        getAccountDisplayName(
                          displaySelectedRoute.owner,
                          text.account.fallbackName
                        )
                      )}
                      disabled={blockMutation.isPending}
                      onClick={event => {
                        event.currentTarget.closest("details")?.removeAttribute("open");
                        handleRequestBlock(displaySelectedRoute.owner);
                      }}
                      className="flex min-h-11 w-full items-center gap-2 px-4 text-sm font-semibold hover:bg-brand-100/50 disabled:opacity-50"
                    >
                      <MdBlock />
                      {text.userBlock.block}
                    </button>
                    <button
                      type="button"
                      aria-label={text.sharedRouteReport.reportAria(
                        getAccountDisplayName(
                          displaySelectedRoute.owner,
                          text.account.fallbackName
                        )
                      )}
                      disabled={reportMutation.isPending}
                      onClick={event => {
                        event.currentTarget.closest("details")?.removeAttribute("open");
                        handleRequestReport(displaySelectedRoute.id);
                      }}
                      className="flex min-h-11 w-full items-center gap-2 px-4 text-sm font-semibold hover:bg-brand-100/50 disabled:opacity-50"
                    >
                      <MdFlag />
                      {text.sharedRouteReport.report}
                    </button>
                  </div>
                </details>
              ) : null}
            </div>
          }
          headerTitle={getSharedRouteTitle(displaySelectedRoute, text)}
          renderOverview={(controller, openDay) => (
            <SharedRouteOverview
              route={displaySelectedRoute}
              controller={controller}
              openDay={openDay}
              onCheckout={handleRequestCheckoutFromSharedRoute}
            />
          )}
          enableStartPreview
          enableVerificationPhotoPreview
          onRequestPlaceRouteFilter={handleRequestPlaceRouteFilter}
          onRequestCheckout={handleRequestCheckoutFromSharedRoute}
          readOnlyFooterAction={
            displaySelectedRoute.isMine
              ? {
                  label: String(displaySelectedRoute.likeCount),
                  ariaLabel: text.sharedRoute.ownRouteLikeAria(
                    displaySelectedRoute.likeCount
                  ),
                  icon: <LuHeart aria-hidden fill="currentColor" size={19} />,
                  isActive: true,
                  disabled: true,
                  onClick: () => undefined,
                }
              : {
                  label: String(displaySelectedRoute.likeCount),
                  ariaLabel:
                    displaySelectedRoute.likedByMe
                      ? text.sharedRoute.unlikeAria(
                          displaySelectedRoute.likeCount
                        )
                      : text.sharedRoute.likeAria(displaySelectedRoute.likeCount),
                  icon:
                    displaySelectedRoute.likedByMe ? (
                      <LuHeart aria-hidden fill="currentColor" size={19} />
                    ) : (
                      <LuHeart aria-hidden size={19} />
                    ),
                  isActive: displaySelectedRoute.likedByMe,
                  onClick: () => void handleToggleLike(displaySelectedRoute),
                }
          }
          onClose={() => setSelectedRouteId(null)}
        />
      ) : null}
      <SharedRouteReportDialog
        key={reportRouteId ?? "closed"}
        isOpen={Boolean(reportRouteId)}
        isSubmitting={reportMutation.isPending}
        onClose={() => setReportRouteId(null)}
        onSubmit={(reason, details) => {
          if (reportRouteId) {
            reportMutation.mutate({ routeId: reportRouteId, reason, details });
          }
        }}
        text={text.sharedRouteReport}
      />
      <RouteCheckoutModal
        draftContext={{ mode: "shared-copy", sourceRouteId: selectedRouteId ?? "shared-route" }}
        isOpen={Boolean(checkoutRoutePlan)}
        savedPlaces={checkoutSavedPlaces}
        insertCandidatePlaces={checkoutCandidatePlaces}
        currentLocation={checkoutStartLocation}
        headerLabel={text.dayRoute.sharedRouteCheckoutTitle}
        contextBanner={text.dayRoute.sharedRouteCheckoutBanner(
          checkoutSavedPlaces.length
        )}
        initialStep="schedule"
        initialTripDays={checkoutTripDays}
        initialRoutePlan={checkoutRoutePlan}
        onClose={handleCloseCheckout}
        onSelectPlace={() => undefined}
        onRemovePlace={() => undefined}
        onClearPlaces={handleCloseCheckout}
        onRequestSearchPlace={() => {
          handleCloseCheckout();
          navigate("/");
        }}
      />
    </section>
  );
}

export default SharedRoutePage;
