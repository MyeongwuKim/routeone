/**
 * 진입 경로: 내 여행·내 정보 → 다녀온 루트 또는 완료 일정 알림·지난 일정 딥링크
 *
 * 종료된 여행을 페이지 단위로 조회해 현재 언어로 표시하고, 선택한 DAY의 방문 기록과 인증 사진을 상세 팝업에서 보여준다.
 * URL의 routeId·dayId·stopId로 알림 대상 일정을 열며, 팝업을 닫을 때 알림함 복귀 여부까지 처리한다.
 *
 * 여행 시작 월별로 본인의 방문 사진을 모아 보여주고 사진을 선택하면 해당 방문지에 초점을 맞춘다.
 * 목록과 DAY 상세는 같은 추억 만들기 메뉴를 연다. 기간 결산은 목록의 페이지 범위와 독립적으로 조회한다.
 * ‘다녀오지 않음’ 처리는 경로 삭제 후
 * 내 경로·방문 사진·체류 통계·알림 캐시를 갱신한다.
 */
import SettingsPageHeader from "@/components/settings/SettingsPageHeader";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
  type InfiniteData,
} from "@tanstack/react-query";
import { useNavigate, useSearchParams } from "react-router-dom";
import { LuGalleryVertical, LuHistory, LuImages, LuSparkle } from "react-icons/lu";
import { useAppLanguageStore } from "@/stores/appLanguageStore";
import { NOTIFICATION_INBOX_QUERY_KEY } from "@/api/notificationApi";
import { routeApi } from "@/api/routeApi";
import EmptyState from "@/components/feedback/EmptyState";
import { AppLoadingCard } from "@/components/feedback/AppLoadingOverlay";
import RouteListSkeleton from "@/components/feedback/RouteListSkeleton";
import DayRoutePopup from "@/features/my-route/components/DayRoutePopup";
import MyRouteHistoryAlbum from "./MyRouteHistoryAlbum";
import { useLocalizedMyRoutes } from "@/features/my-route/hooks/useLocalizedMyRoutes";
import {
  MY_ROUTE_HISTORY_QUERY_KEY,
  MY_ROUTES_QUERY_KEY,
} from "@/features/my-route/myRouteCache";
import { getCompletedPosterDayGroups } from "@/features/my-route/routeCompletionPoster";
import { useAuthUserStore } from "@/stores/authUserStore";
import TravelMemoryDialog from "../components/TravelMemoryDialog";
import TravelCardEditor from "../components/TravelCardEditor";
import { useTravelCardEditor } from "../hooks/useTravelCardEditor";
import {
  getDateKeyDiffInDays,
  getRouteEndDateKey,
  getRouteTitle,
  getSelectableRouteDay,
  getTodayDateKey,
} from "@/features/my-route/routeDisplay";
import type { MyRoute, MyRouteDay } from "@/features/my-route/types";
import type {
  MyRouteHistoryConnectionQuery,
  MyRoutesQuery,
} from "@/generated/graphql";
import { useHistoryBack } from "@/features/my-route/hooks/useHistoryBack";
import { useUiText } from "@/lib/uiText";
import { useUiModalStore } from "@/stores/uiModalStore";
import { useUiToastStore } from "@/stores/uiToastStore";

const PAST_ROUTE_COMPLETION_GRACE_DAYS = 7;
const MY_ROUTE_HISTORY_PAGE_SIZE = 12;

type MyRouteHistoryInfiniteData = InfiniteData<
  MyRouteHistoryConnectionQuery,
  string | null
>;

function getHistoryRoutesFromInfiniteData(
  data: MyRouteHistoryInfiniteData | undefined
) {
  return (
    data?.pages.flatMap(
      (page) => page.myRouteHistoryConnection.nodes
    ) ?? []
  );
}

function canCompletePastRoute(route: MyRoute, todayKey = getTodayDateKey()) {
  const endDateKey = getRouteEndDateKey(route);

  if (!endDateKey) {
    return false;
  }

  const daysSinceEnd = getDateKeyDiffInDays(todayKey, endDateKey);

  return (
    daysSinceEnd >= 0 && daysSinceEnd <= PAST_ROUTE_COMPLETION_GRACE_DAYS
  );
}

function MyRouteHistoryPage() {
  const text = useUiText();
  const english = useAppLanguageStore(state => state.language === "en");
  const [compact, setCompact] = useState(false);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const { fromMyRoute, backLabel, handleBack } = useHistoryBack();
  const openModal = useUiModalStore((state) => state.openModal);
  const showToast = useUiToastStore((state) => state.showToast);
  const [selectedHistoryRoute, setSelectedHistoryRoute] = useState<{
    routeId: string;
    dayId: string;
    focusedStopId?: string | null;
    returnToNotificationInbox?: boolean;
  } | null>(null);
  const owner = useAuthUserStore(state => state.user?.id);
  const [memory, setMemory] = useState<{ route?: MyRoute; dayIndex?: number; owner: string } | null>(null);
  const createLabel = english ? "Create a memory" : "추억 만들기";
  useEffect(() => useAuthUserStore.subscribe((state, prev) => {
    if (state.user?.id !== prev.user?.id) setMemory(null);
  }), []);
  const travelCardController = useTravelCardEditor();
  const todayKey = useMemo(() => getTodayDateKey(), []);
  const loadMoreTriggerRef = useRef<HTMLDivElement>(null);
  const historyRoutesQuery = useInfiniteQuery({
    queryKey: [...MY_ROUTE_HISTORY_QUERY_KEY, todayKey],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) =>
      routeApi.myRouteHistoryConnection({
        limit: MY_ROUTE_HISTORY_PAGE_SIZE,
        cursor: pageParam,
        today: todayKey,
      }),
    getNextPageParam: (lastPage) => {
      const { pageInfo } = lastPage.myRouteHistoryConnection;

      return pageInfo.hasNextPage ? pageInfo.endCursor : undefined;
    },
  });
  const {
    fetchNextPage: fetchNextHistoryPage,
    hasNextPage: hasNextHistoryPage,
    isFetchingNextPage: isFetchingNextHistoryPage,
    isFetchNextPageError: isNextHistoryPageError,
  } = historyRoutesQuery;
  const sourceHistoryRoutes = useMemo(
    () =>
      getHistoryRoutesFromInfiniteData(
        historyRoutesQuery.data as MyRouteHistoryInfiniteData | undefined
      ),
    [historyRoutesQuery.data]
  );
  const {
    routes: historyRoutes,
    isLoading: isHistoryLocalizationLoading,
    isUpdating: isHistoryLocalizationUpdating,
  } = useLocalizedMyRoutes(sourceHistoryRoutes);
  const deleteRouteMutation = useMutation({
    mutationFn: (routeId: string) => routeApi.deleteRoute(routeId),
    onSuccess: async (_data, routeId) => {
      setSelectedHistoryRoute((current) =>
        current?.routeId === routeId ? null : current
      );
      showToast(text.routeHistory.notVisitedSuccess);

      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: MY_ROUTE_HISTORY_QUERY_KEY,
        }),
        queryClient.invalidateQueries({
          queryKey: MY_ROUTES_QUERY_KEY,
        }),
        queryClient.invalidateQueries({
          queryKey: ["place-photos"],
        }),
        queryClient.invalidateQueries({
          queryKey: ["place-stay-summary"],
        }),
        queryClient.invalidateQueries({
          queryKey: NOTIFICATION_INBOX_QUERY_KEY,
        }),
      ]);

      try {
        const routesResult = await routeApi.myRoutes();
        queryClient.setQueryData<MyRoutesQuery>(
          MY_ROUTES_QUERY_KEY,
          routesResult
        );
      } catch (error) {
        console.warn(
          "[route-history] notification cleanup failed",
          error instanceof Error ? error.message : error
        );
      }
    },
    onError: (error) => {
      showToast(
        error instanceof Error
          ? error.message
          : text.routeHistory.notVisitedError,
        2600
      );
    },
  });
  const selectedRouteDay = useMemo(() => {
    if (!selectedHistoryRoute) {
      return null;
    }

    const route = historyRoutes.find(
      (candidateRoute) => candidateRoute.id === selectedHistoryRoute.routeId
    );

    if (!route) {
      return null;
    }

    const day =
      route.days.find(
        (candidateDay) => candidateDay.id === selectedHistoryRoute.dayId
      ) ?? getSelectableRouteDay(route);

    return day
      ? {
          route,
          day,
          focusedStopId: selectedHistoryRoute.focusedStopId ?? null,
        }
      : null;
  }, [historyRoutes, selectedHistoryRoute]);
  // 생성할 수 없는 날짜에서 미리보기가 다른 날의 첫 카드로 열리지 않게 한다.
  const posterDays = useMemo(
    () => selectedRouteDay ? getCompletedPosterDayGroups(selectedRouteDay.route) : [],
    [selectedRouteDay]
  );
  const canCompleteSelectedHistoryRoute = selectedRouteDay
    ? canCompletePastRoute(selectedRouteDay.route)
    : false;

  useEffect(() => {
    const routeId = searchParams.get("routeId")?.trim() ?? "";
    const dayId = searchParams.get("dayId")?.trim() ?? "";
    const stopId = searchParams.get("stopId")?.trim() ?? "";
    const source = searchParams.get("source")?.trim() ?? "";

    if (
      !routeId ||
      !dayId ||
      historyRoutesQuery.isLoading ||
      isHistoryLocalizationLoading
    ) {
      return;
    }

    const route = historyRoutes.find((candidate) => candidate.id === routeId);
    const day = route?.days.find((candidate) => candidate.id === dayId);

    if (!route || !day) {
      return;
    }

    const frameId = window.requestAnimationFrame(() => {
      setSelectedHistoryRoute({
        routeId,
        dayId,
        focusedStopId: day.stops.some(
          (candidateStop) => candidateStop.id === stopId
        )
          ? stopId
          : null,
        returnToNotificationInbox: source === "notification-inbox",
      });

      const nextSearchParams = new URLSearchParams(searchParams);
      nextSearchParams.delete("routeId");
      nextSearchParams.delete("dayId");
      nextSearchParams.delete("stopId");
      nextSearchParams.delete("source");
      setSearchParams(nextSearchParams, { replace: true });
    });

    return () => {
      window.cancelAnimationFrame(frameId);
    };
  }, [
    historyRoutes,
    historyRoutesQuery.isLoading,
    isHistoryLocalizationLoading,
    searchParams,
    setSearchParams,
  ]);

  useEffect(() => {
    const target = loadMoreTriggerRef.current;

    if (
      !target ||
      !hasNextHistoryPage ||
      isNextHistoryPageError ||
      isHistoryLocalizationUpdating
    ) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const isVisible = entries.some((entry) => entry.isIntersecting);

        if (
          isVisible &&
          hasNextHistoryPage &&
          !isFetchingNextHistoryPage &&
          !isNextHistoryPageError &&
          !isHistoryLocalizationUpdating
        ) {
          void fetchNextHistoryPage();
        }
      },
      {
        rootMargin: "180px 0px",
      }
    );

    observer.observe(target);

    return () => {
      observer.disconnect();
    };
  }, [
    fetchNextHistoryPage,
    hasNextHistoryPage,
    isFetchingNextHistoryPage,
    isHistoryLocalizationUpdating,
    isNextHistoryPageError,
  ]);

  const handleSelectHistoryDay = (route: MyRoute, day: MyRouteDay, focusedStopId?: string) => {
    setSelectedHistoryRoute({
      routeId: route.id,
      dayId: day.id,
      focusedStopId,
    });
  };
  const handleCloseSelectedHistoryRoute = () => {
    const shouldReturnToNotificationInbox =
      selectedHistoryRoute?.returnToNotificationInbox === true;

    setSelectedHistoryRoute(null);

    if (shouldReturnToNotificationInbox) {
      navigate(-1);
    }
  };
  const handleRequestNotVisited = (route: MyRoute) => {
    if (deleteRouteMutation.isPending) {
      return;
    }

    openModal({
      title: text.routeHistory.notVisitedTitle,
      description: text.routeHistory.notVisitedDescription(
        getRouteTitle(route, text)
      ),
      detail: text.routeHistory.notVisitedDetail,
      actions: [
        {
          label: text.common.cancel,
          variant: "secondary",
        },
        {
          label: text.routeHistory.deleteRoute,
          variant: "danger",
          onClick: () => deleteRouteMutation.mutate(route.id),
        },
      ],
    });
  };

  return (
    <section className="flex h-full min-h-0 flex-col gap-3 pb-4 text-slate-900 dark:text-slate-100">
      <SettingsPageHeader
        title={text.routeHistory.title}
        back={{ label: backLabel, onClick: handleBack }}
        action={historyRoutes.length > 0 && (
          <div className="flex items-center">
            {owner && (
              <button type="button" onClick={() => setMemory({ owner })} className="flex min-h-11 items-center">
                <span className="recap-badge relative flex h-8 items-center gap-1.5 overflow-hidden rounded-full pl-2.5 pr-3 text-sm font-bold text-white">
                  <span aria-hidden className="relative size-4 text-[#ffe49b]">
                    <LuSparkle className="absolute bottom-0 left-0 size-3.5 fill-current" />
                    <LuSparkle className="absolute -right-0.5 -top-0.5 size-2 fill-current" />
                  </span>
                  {english ? "Recap" : "여행 결산"}
                </span>
              </button>
            )}
            <button
              type="button"
              aria-label={english ? "Compact photos" : "사진 축소"}
              aria-pressed={compact}
              onClick={() => setCompact(value => !value)}
              className="ml-auto flex size-11 shrink-0 items-center justify-center rounded-full text-xl hover:bg-brand-100/60 dark:hover:bg-brand-400/10"
            >
              {compact ? <LuImages aria-hidden /> : <LuGalleryVertical aria-hidden />}
            </button>
          </div>
        )}
      />

      {historyRoutesQuery.isError && sourceHistoryRoutes.length === 0 ? (
        <div className="rounded-2xl border border-rose-100 bg-rose-50 p-4 text-sm font-semibold text-rose-700 dark:border-rose-400/30 dark:bg-rose-950/30 dark:text-rose-200">
          <p>{text.routeHistory.loadError}</p>
          <button
            type="button"
            onClick={() => void historyRoutesQuery.refetch()}
            className="mt-3 rounded-full bg-rose-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-rose-700 disabled:cursor-wait disabled:opacity-60"
            disabled={historyRoutesQuery.isFetching}
          >
            {text.common.retry}
          </button>
        </div>
      ) : null}

      {historyRoutesQuery.isLoading || isHistoryLocalizationLoading ? (
        <RouteListSkeleton variant="history" />
      ) : null}

      {!historyRoutesQuery.isLoading &&
      !isHistoryLocalizationLoading &&
      !historyRoutesQuery.isError &&
      sourceHistoryRoutes.length === 0 ? (
        <EmptyState
          icon={LuHistory}
          title={text.routeHistory.emptyTitle}
          description={text.routeHistory.emptyDescription}
          action={fromMyRoute && <button type="button" onClick={handleBack}>{backLabel}</button>}
        />
      ) : null}

      {historyRoutes.length > 0 ? (
        <div className="space-y-6 pb-1 pt-2">
          <MyRouteHistoryAlbum
            routes={historyRoutes}
            compact={compact}
            english={english}
            onSelectDay={handleSelectHistoryDay}
            onRequestDelete={handleRequestNotVisited}
            canEdit={route => canCompletePastRoute(route, todayKey)}
            createLabel={createLabel}
            onCreate={route => owner && setMemory({ owner, route })}
          />

          {hasNextHistoryPage ? (
            <div ref={loadMoreTriggerRef} className="h-8" aria-hidden="true" />
          ) : null}

          {isFetchingNextHistoryPage || isHistoryLocalizationUpdating ? (
            <div className="py-2">
              <AppLoadingCard
                title={text.routeHistory.nextLoadingTitle}
                animation="running"
                compact
              />
            </div>
          ) : null}

          {isNextHistoryPageError ? (
            <div className="rounded-2xl border border-rose-100 bg-rose-50 p-4 text-center text-sm font-semibold text-rose-700 dark:border-rose-400/30 dark:bg-rose-950/30 dark:text-rose-200">
              <p>{text.routeHistory.loadError}</p>
              <button
                type="button"
                onClick={() => void fetchNextHistoryPage()}
                className="mt-3 rounded-full bg-rose-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-rose-700 disabled:cursor-wait disabled:opacity-60"
                disabled={isFetchingNextHistoryPage}
              >
                {text.common.retry}
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      {selectedRouteDay ? (
        <DayRoutePopup
          route={selectedRouteDay.route}
          day={selectedRouteDay.day}
          focusedStopId={selectedRouteDay.focusedStopId}
          onClose={handleCloseSelectedHistoryRoute}
          isReadOnly
          allowVisitCompletion={canCompleteSelectedHistoryRoute}
          visitCompletionMode="retrospective"
          enableVerificationPhotoPreview
          getReadOnlyPosterAction={dayIndex =>
            posterDays.some(day => day.dayIndex === dayIndex)
              ? {
                  label: createLabel,
                  ariaLabel: `${getRouteTitle(selectedRouteDay.route, text)} DAY ${dayIndex} ${createLabel}`,
                  disabled: Boolean(travelCardController.session),
                  onClick: () => owner && setMemory({ owner, route: selectedRouteDay.route, dayIndex }),
                }
              : undefined
          }
        />
      ) : null}

      {memory && owner === memory.owner && (
        <TravelMemoryDialog route={memory.route} dayIndex={memory.dayIndex} english={english}
          onClose={() => setMemory(null)}
          onCard={() => {
            setMemory(null);
            if (memory.route) void travelCardController.open(memory.route, memory.dayIndex);
          }} />
      )}
      <TravelCardEditor controller={travelCardController} />
    </section>
  );
}

export default MyRouteHistoryPage;
