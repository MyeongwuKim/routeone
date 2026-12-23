/**
 * 진입 경로: 홈 상단 알림 버튼
 *
 * 서버 알림함의 일정·장소 도착·축제 알림을 페이지 단위로 조회해 발생 시각 순으로 표시한다.
 * 화면 진입 후 미확인 알림을 읽음 처리하고 네이티브 배지와 알림 Query를 동기화하며,
 * 일정 알림은 해당 DAY로, 축제 알림은 관광지 상세와 여행 담기로 연결한다.
 */
import { useEffect, useMemo, useRef } from "react";
import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
  type InfiniteData,
} from "@tanstack/react-query";
import {
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router-dom";
import { LuBell, LuX } from "react-icons/lu";
import {
  notificationApi,
  NOTIFICATION_INBOX_FIRST_PAGE_QUERY_KEY,
  NOTIFICATION_INBOX_INFINITE_QUERY_KEY,
  NOTIFICATION_INBOX_PAGE_SIZE,
  type NotificationInboxPageParam,
} from "@/api/notificationApi";
import AppStatusIcon from "@/components/feedback/AppStatusIcon";
import EmptyState from "@/components/feedback/EmptyState";
import FestivalNotificationItem from "@/features/notifications/components/FestivalNotificationItem";
import ScheduleNotificationItem from "@/features/notifications/components/ScheduleNotificationItem";
import {
  isFestivalNotificationInboxItem,
  type FestivalNotificationInboxItem,
  isScheduleNotificationInboxItem,
  type ScheduleNotificationInboxItem,
} from "@/features/notifications/notificationItemTypes";
import type { NotificationInboxQuery } from "@/generated/graphql";
import { createAuthSessionRequest } from "@/lib/authToken";
import { UI_LAYER_CLASS } from "@/lib/uiLayers";
import { useUiText } from "@/lib/uiText";

type NotificationInboxItem =
  NotificationInboxQuery["notificationInbox"]["items"][number];
type NotificationInboxInfiniteData = InfiniteData<
  NotificationInboxQuery,
  NotificationInboxPageParam
>;
type SupportedNotificationInboxItem =
  | FestivalNotificationInboxItem
  | ScheduleNotificationInboxItem;

function isSupportedNotificationInboxItem(
  item: NotificationInboxItem
): item is SupportedNotificationInboxItem {
  return (
    isFestivalNotificationInboxItem(item) ||
    isScheduleNotificationInboxItem(item)
  );
}

function markNotificationPageRead(
  page: NotificationInboxQuery,
  readAt: string
): NotificationInboxQuery {
  return {
    ...page,
    unreadNotificationCount: 0,
    notificationInbox: {
      ...page.notificationInbox,
      items: page.notificationInbox.items.map((item) =>
        item.readAt
          ? item
          : {
              ...item,
              readAt,
            }
      ),
    },
  };
}

function NotificationCenterPage() {
  const text = useUiText();
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const focusedNotificationId =
    searchParams.get("notificationId")?.trim() ?? "";
  const isMarkAllPendingRef = useRef(false);
  const focusedNotificationScrolledRef = useRef<string | null>(null);
  const inboxScrollRef = useRef<HTMLDivElement>(null);
  const loadMoreTriggerRef = useRef<HTMLDivElement>(null);
  const notificationInboxQuery = useInfiniteQuery({
    queryKey: NOTIFICATION_INBOX_INFINITE_QUERY_KEY,
    initialPageParam: null as NotificationInboxPageParam,
    queryFn: ({ pageParam }) =>
      notificationApi.inbox({
        first: NOTIFICATION_INBOX_PAGE_SIZE,
        after: pageParam,
      }),
    getNextPageParam: (lastPage) => {
      const { pageInfo } = lastPage.notificationInbox;

      return pageInfo.hasNextPage && pageInfo.endCursor
        ? pageInfo.endCursor
        : undefined;
    },
    staleTime: 30_000,
  });
  const {
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isFetchNextPageError,
  } = notificationInboxQuery;
  const firstNotificationPage = notificationInboxQuery.data?.pages[0];
  const items = useMemo(() => {
    const notificationIds = new Set<string>();

    return (notificationInboxQuery.data?.pages ?? [])
      .flatMap((page) => page.notificationInbox.items)
      .filter(isSupportedNotificationInboxItem)
      .filter((item) => {
        if (notificationIds.has(item.id)) {
          return false;
        }

        notificationIds.add(item.id);
        return true;
      });
  }, [notificationInboxQuery.data?.pages]);
  const isFocusedNotificationLoaded = Boolean(
    focusedNotificationId &&
      items.some((item) => item.notificationKey === focusedNotificationId)
  );
  const isResolvingFocusedNotification =
    Boolean(focusedNotificationId) &&
    !isFocusedNotificationLoaded &&
    Boolean(hasNextPage);
  const { mutate: markRead } = useMutation({
    mutationFn: async () => {
      const session = createAuthSessionRequest();
      await notificationApi.markRead();
      return session;
    },
    onSuccess: async (session) => {
      if (!session.isCurrent()) {
        return;
      }

      // 읽음 처리 전 시작한 조회가 늦게 끝나 아이콘 배지를 이전 값으로 되돌리지 않게 한다.
      await queryClient.cancelQueries({
        queryKey: NOTIFICATION_INBOX_FIRST_PAGE_QUERY_KEY,
        exact: true,
      });
      if (!session.isCurrent()) {
        return;
      }

      const readAt = new Date().toISOString();

      queryClient.setQueryData<NotificationInboxQuery>(
        NOTIFICATION_INBOX_FIRST_PAGE_QUERY_KEY,
        (currentData) =>
          currentData
            ? markNotificationPageRead(currentData, readAt)
            : currentData
      );
      queryClient.setQueryData<NotificationInboxInfiniteData>(
        NOTIFICATION_INBOX_INFINITE_QUERY_KEY,
        (currentData) =>
          currentData
            ? {
                ...currentData,
                pages: currentData.pages.map((page) =>
                  markNotificationPageRead(page, readAt)
                ),
              }
            : currentData
      );
    },
    onSettled: () => {
      isMarkAllPendingRef.current = false;
    },
  });

  useEffect(() => {
    if (
      !firstNotificationPage?.unreadNotificationCount ||
      isMarkAllPendingRef.current
    ) {
      return;
    }

    isMarkAllPendingRef.current = true;
    markRead();
  }, [
    firstNotificationPage?.unreadNotificationCount,
    markRead,
  ]);

  useEffect(() => {
    if (!focusedNotificationId) {
      focusedNotificationScrolledRef.current = null;
      return;
    }

    if (
      focusedNotificationScrolledRef.current === focusedNotificationId
    ) {
      return;
    }

    const focusedNotificationElement = document.getElementById(
      `notification-${focusedNotificationId}`
    );

    if (!focusedNotificationElement) {
      if (hasNextPage && !isFetchingNextPage && !isFetchNextPageError) {
        void fetchNextPage();
      }
      return;
    }

    const frameId = window.requestAnimationFrame(() => {
      focusedNotificationElement.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      });
      focusedNotificationScrolledRef.current = focusedNotificationId;
    });

    return () => window.cancelAnimationFrame(frameId);
  }, [
    fetchNextPage,
    focusedNotificationId,
    hasNextPage,
    isFetchingNextPage,
    isFetchNextPageError,
    items,
  ]);

  useEffect(() => {
    const root = inboxScrollRef.current;
    const target = loadMoreTriggerRef.current;

    if (
      !target ||
      !hasNextPage ||
      isFetchNextPageError ||
      isResolvingFocusedNotification
    ) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const isVisible = entries.some((entry) => entry.isIntersecting);

        if (
          isVisible &&
          hasNextPage &&
          !isFetchingNextPage &&
          !isFetchNextPageError &&
          !isResolvingFocusedNotification
        ) {
          void fetchNextPage();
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
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isFetchNextPageError,
    isResolvingFocusedNotification,
  ]);

  const orderedItems = items;

  const handleClose = () => {
    if (location.key === "default") {
      navigate("/home", { replace: true });
      return;
    }

    navigate(-1);
  };

  const renderInboxContent = () => {
    if (notificationInboxQuery.isLoading) {
      return (
        <section
          aria-busy="true"
          className="h-full space-y-3 overflow-hidden px-px"
        >
          {[0, 1, 2].map((item) => (
            <div
              key={item}
              className="h-28 motion-safe:animate-pulse rounded-lg bg-brand-100/60 dark:bg-[#071f1d]"
            />
          ))}
        </section>
      );
    }

    if (notificationInboxQuery.isError && !notificationInboxQuery.data) {
      return (
        <section className="flex h-full min-h-72 flex-col items-center justify-center px-6 text-center">
          <span className="flex size-14 items-center justify-center rounded-full bg-rose-50 text-3xl text-rose-500 dark:bg-rose-400/15 dark:text-rose-200">
            <LuBell />
          </span>
          <h2 className="mt-4 text-lg font-semibold text-slate-900 dark:text-white">
            {text.notifications.loadError}
          </h2>
          <button
            type="button"
            onClick={() => void notificationInboxQuery.refetch()}
            className="mt-4 rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-brand-700"
          >
            {text.common.retry}
          </button>
        </section>
      );
    }

    if (orderedItems.length === 0 && !hasNextPage && !isFetchingNextPage) {
      return (
        <section className="flex min-h-full flex-col">
          <EmptyState
            icon={LuBell}
            title={text.notifications.emptyTitle}
            description={text.notifications.emptyDescription}
          />
        </section>
      );
    }

    return (
      <section className="divide-y divide-brand-900/10 dark:divide-brand-400/20">
        {orderedItems.map((item) =>
          item.type === "FESTIVAL_SUMMARY" ? (
            <FestivalNotificationItem
              key={item.id}
              item={item}
              isFocused={item.notificationKey === focusedNotificationId}
            />
          ) : (
            <ScheduleNotificationItem
              key={item.id}
              item={item}
              isFocused={item.notificationKey === focusedNotificationId}
            />
          )
        )}

        {hasNextPage ? (
          <div ref={loadMoreTriggerRef} className="h-8" aria-hidden="true" />
        ) : null}

        {isFetchingNextPage ? (
          <div
            role="status"
            aria-busy="true"
            className="flex justify-center py-3"
          >
            <AppStatusIcon compact />
          </div>
        ) : null}

        {isFetchNextPageError ? (
          <div className="rounded-lg border border-rose-100 bg-rose-50 p-4 text-center text-sm font-semibold text-rose-700 dark:border-rose-400/30 dark:bg-rose-950/30 dark:text-rose-200">
            <p>{text.notifications.loadError}</p>
            <button
              type="button"
              onClick={() => void fetchNextPage()}
              disabled={isFetchingNextPage}
              className="mt-3 rounded-full bg-rose-600 px-4 py-2 text-[13px] font-medium text-white transition hover:bg-rose-700 disabled:cursor-wait disabled:opacity-60"
            >
              {text.common.retry}
            </button>
          </div>
        ) : null}
      </section>
    );
  };

  return (
    <section
      role="dialog"
      aria-modal="true"
      aria-labelledby="notification-center-title"
      className={`full-page-popup-enter fixed inset-0 ${UI_LAYER_CLASS.searchOverlay} bg-paper text-slate-900 dark:bg-slate-950 dark:text-slate-100`}
    >
      <div className="mx-auto flex h-full max-w-md flex-col">
        <header className="flex items-center justify-between gap-2 border-b border-brand-900/10 pl-5 pr-3 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] dark:border-brand-400/20">
          <h1 id="notification-center-title" className="text-2xl font-bold">
            {text.notifications.title}
          </h1>
          <button
            type="button"
            aria-label={text.notifications.close}
            onClick={handleClose}
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-2xl text-brand-700 hover:bg-brand-100 dark:text-brand-200 dark:hover:bg-brand-400/10"
          >
            <LuX aria-hidden="true" />
          </button>
        </header>

        <div
          ref={inboxScrollRef}
          className="scrollbar-hide min-h-0 flex-1 overflow-y-auto px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3"
        >
          {renderInboxContent()}
        </div>
      </div>
    </section>
  );
}

export default NotificationCenterPage;
