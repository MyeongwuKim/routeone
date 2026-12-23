/** 일정 시작·장소 도착 알림의 경로명과 시각·장소를 표시하고, 연결된 경로와 DAY가 있으면 해당 일정 상세로 이동한다. */
import {
  LuClock,
  LuChevronRight,
  LuMapPin,
  LuRoute,
} from "react-icons/lu";
import { useNavigate } from "react-router-dom";
import type { ScheduleNotificationInboxItem } from "@/features/notifications/notificationItemTypes";
import { useUiText } from "@/lib/uiText";
import {
  useAppLanguageStore,
  type AppLanguage,
} from "@/stores/appLanguageStore";

function formatEnglishRouteDate(dateLabel: string) {
  const [month, day] = dateLabel.split(".").map(Number);

  if (
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return dateLabel;
  }

  return new Date(Date.UTC(2000, month - 1, day)).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

function localizeGeneratedRouteTitle(
  routeTitle: string,
  language: AppLanguage
) {
  if (language !== "en") {
    return routeTitle;
  }

  if (routeTitle === "날짜 미정 일정") {
    return "Unscheduled trip";
  }

  const match = routeTitle.match(
    /^(\d{1,2}\.\d{1,2})(?:\s*~\s*(\d{1,2}\.\d{1,2}))?\s+일정$/
  );

  if (!match) {
    return routeTitle;
  }

  const startDate = formatEnglishRouteDate(match[1]);
  const endDate = match[2] ? formatEnglishRouteDate(match[2]) : null;
  const dateRange =
    endDate && endDate !== startDate
      ? `${startDate} – ${endDate}`
      : startDate;

  return `${dateRange} trip`;
}

function ScheduleNotificationItem({
  item,
  isFocused,
}: {
  item: ScheduleNotificationInboxItem;
  isFocused: boolean;
}) {
  const text = useUiText();
  const navigate = useNavigate();
  const appLanguage = useAppLanguageStore((state) => state.language);
  const isArrival = item.type === "ROUTE_ARRIVAL";
  const isRouteStart = item.type === "ROUTE_START";
  const isRouteStartOverdue =
    isRouteStart &&
    item.notificationKey.startsWith("route-start-overdue:");
  const routeTitle = localizeGeneratedRouteTitle(
    item.routeTitle?.trim() || "",
    appLanguage
  );
  const routeLabel = isArrival
    ? routeTitle || item.placeTitle
    : routeTitle;
  const title = isArrival
    ? text.notifications.arrivalTitle(item.placeTitle)
    : isRouteStart
      ? isRouteStartOverdue
        ? text.notifications.routeStartOverdueTitle(item.routeDayIndex)
        : text.notifications.routeStartTitle(item.routeDayIndex)
      : item.routeReviewKind === "COMPLETED"
      ? text.notifications.routeReviewCompletedTitle(routeTitle)
      : item.routeReviewKind === "UNSTARTED"
        ? text.notifications.routeReviewUnstartedTitle(routeTitle)
        : text.notifications.routeReviewIncompleteTitle(routeTitle);
  const description = isArrival
    ? text.notifications.arrivalDescription
    : isRouteStart
      ? isRouteStartOverdue
        ? text.notifications.routeStartOverdueDescription
        : text.notifications.routeStartDescription
      : item.routeReviewKind === "COMPLETED"
      ? text.notifications.routeReviewCompletedDescription(
          item.correctionDeadlineAt
        )
      : text.notifications.routeReviewDescription(item.correctionDeadlineAt);
  const destination = isArrival || isRouteStart
    ? `/my-route?${new URLSearchParams({
        routeId: item.routeId,
        dayId: item.dayId,
        ...(isArrival ? { stopId: item.stopId } : {}),
        source: "notification-inbox",
      }).toString()}`
    : `/me/routes?${new URLSearchParams({
        routeId: item.routeId,
        dayId: item.dayId,
        source: "notification-inbox",
      }).toString()}`;

  return (
    <button
      id={`notification-${item.notificationKey}`}
      type="button"
      aria-label={text.notifications.openRouteAria(routeLabel)}
      onClick={() => navigate(destination)}
      className={`flex w-full items-start gap-3 py-5 text-left transition hover:bg-brand-100/40 dark:hover:bg-brand-400/10 ${
        isFocused
          ? "rounded-lg bg-brand-100 ring-2 ring-brand-500 dark:bg-brand-400/10 dark:ring-brand-300"
          : ""
      }`}
    >
      <span aria-hidden="true" className="mt-0.5 shrink-0 text-xl text-brand-700 dark:text-brand-200">
        {isArrival ? (
          <LuMapPin />
        ) : isRouteStart ? (
          <LuClock />
        ) : (
          <LuRoute />
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] text-slate-600 dark:text-slate-300">
          {text.notifications.formatTimestamp(
            isRouteStart ? item.routeStartAt : item.availableAt
          )}
        </span>
        <span className="mt-1 block text-base font-medium text-slate-900 dark:text-white">
          {title}
        </span>
        <span className="mt-1 block text-[13px] leading-5 text-slate-600 dark:text-slate-300">
          {description}
        </span>
      </span>
      <LuChevronRight className="mt-4 shrink-0 text-xl text-brand-700 dark:text-brand-200" />
    </button>
  );
}

export default ScheduleNotificationItem;
