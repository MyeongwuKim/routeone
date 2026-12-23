import { isFestivalAlertInScope, isFestivalRegionSelected, getFestivalRegionLabel } from "./festivalRegions.js";
import { countUnreadNotifications } from "./notificationInbox.repository.js";
import {
  UserNotificationPushStatus,
  UserNotificationType,
  type PrismaClient,
  type PushDevice,
  type UserNotification,
} from "@prisma/client";

type ExpoPushTicket = {
  status?: unknown;
  id?: unknown;
  message?: unknown;
  details?: {
    error?: unknown;
  };
};

type ExpoPushMessage = {
  to: string;
  sound: "default";
  title: string;
  body: string;
  badge?: number;
  data: Record<string, string>;
};

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";
const MAX_PUSH_ATTEMPTS = 24;
const PUSH_CLAIM_TIMEOUT_MS = 1000 * 60 * 10;
const NO_DEVICE_RETRY_MS = 1000 * 60 * 60;
const MAX_RETRY_DELAY_MS = 1000 * 60 * 60 * 6;
const KST_OFFSET_MS = 1000 * 60 * 60 * 9;
const NOTIFICATION_WINDOW_START_HOUR = 9;
const NOTIFICATION_WINDOW_END_HOUR = 21;
const MAX_NOTIFICATIONS_PER_RUN = 100;
const MAX_NOTIFICATION_CANDIDATE_SCAN = 500;

type PushLocale = "ko" | "en";

function getPushLocale(locale?: string | null): PushLocale {
  return locale?.trim().toLowerCase() === "en" ? "en" : "ko";
}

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
  locale: PushLocale
) {
  if (locale !== "en") {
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

function getKstDateKey(date: Date) {
  return new Date(date.getTime() + KST_OFFSET_MS)
    .toISOString()
    .slice(0, 10);
}

function formatRouteStartTitle(
  startAt: Date,
  dayIndex: number,
  locale: PushLocale,
  now: Date
) {
  const startDateKey = getKstDateKey(startAt);
  const todayKey = getKstDateKey(now);
  const tomorrow = new Date(`${todayKey}T00:00:00.000Z`);
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  const tomorrowKey = tomorrow.toISOString().slice(0, 10);
  const timeLabel = startAt.toLocaleTimeString(
    locale === "en" ? "en-US" : "ko-KR",
    {
      hour: "numeric",
      minute: "2-digit",
      timeZone: "Asia/Seoul",
    }
  );

  if (locale === "en") {
    const dateLabel =
      startDateKey === todayKey
        ? "Today"
        : startDateKey === tomorrowKey
          ? "Tomorrow"
          : startAt.toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
              timeZone: "Asia/Seoul",
            });

    return `${dateLabel} at ${timeLabel}, DAY ${dayIndex} begins`;
  }

  const dateLabel =
    startDateKey === todayKey
      ? "오늘"
      : startDateKey === tomorrowKey
        ? "내일"
        : startAt.toLocaleDateString("ko-KR", {
            month: "long",
            day: "numeric",
            timeZone: "Asia/Seoul",
          });

  return `${dateLabel} ${timeLabel}에 DAY ${dayIndex} 일정이 시작돼요`;
}

function formatRouteStartOverdueTitle(
  dayIndex: number,
  locale: PushLocale
) {
  return locale === "en"
    ? `DAY ${dayIndex} was scheduled to start`
    : `DAY ${dayIndex} 시작 시간이 지났어요`;
}

function formatFestivalPeriod(
  startDate: string,
  endDate: string,
  locale: PushLocale
) {
  const formatDate = (dateKey: string) => {
    const date = new Date(`${dateKey}T00:00:00.000Z`);

    if (Number.isNaN(date.getTime())) {
      return dateKey;
    }

    if (locale === "en") {
      return date.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        weekday: "short",
        timeZone: "UTC",
      });
    }

    const weekdays = ["일", "월", "화", "수", "목", "금", "토"];
    return `${date.getUTCMonth() + 1}.${date.getUTCDate()}(${weekdays[date.getUTCDay()]})`;
  };

  return startDate === endDate
    ? formatDate(startDate)
    : `${formatDate(startDate)}${locale === "en" ? " – " : "~"}${formatDate(endDate)}`;
}

function createFestivalBody(
  notification: UserNotification,
  locale: PushLocale,
  localizedTitleById: ReadonlyMap<string, string>
) {
  const visibleTitles = notification.festivalTitles
    .slice(0, 2)
    .map(
      (title, index) =>
        localizedTitleById.get(notification.festivalIds[index] ?? "") ?? title
    );
  const remainingCount =
    notification.festivalTitles.length - visibleTitles.length;
  const festivalStartDates = notification.festivalStartDates ?? [];
  const festivalEndDates = notification.festivalEndDates ?? [];
  const hasFestivalPeriods =
    festivalStartDates.length === notification.festivalTitles.length &&
    festivalEndDates.length === notification.festivalTitles.length;
  const visibleFestivalLabels = visibleTitles.map((title, index) => {
    if (!hasFestivalPeriods) {
      return title;
    }

    return `${title} ${formatFestivalPeriod(
      festivalStartDates[index],
      festivalEndDates[index],
      locale
    )}`;
  });

  const festivalSummary = `${visibleFestivalLabels.join(" · ")}${
    remainingCount > 0
      ? locale === "en"
        ? ` and ${remainingCount} more`
        : ` 외 ${remainingCount}개`
      : ""
  }`;

  return `${festivalSummary}\n${
    locale === "en"
      ? "Check the dates and locations."
      : "일정과 위치를 확인해 보세요."
  }`;
}

function createPushMessage(
  notification: UserNotification,
  device: PushDevice,
  locale: PushLocale,
  localizedFestivalTitleById: ReadonlyMap<string, string>,
  now: Date
): ExpoPushMessage | null {
  if (notification.type === UserNotificationType.FESTIVAL_SUMMARY) {
    const codes = notification.festivalRegionCodes?.length
      ? notification.festivalRegionCodes
      : notification.regionCode ? [notification.regionCode] : [];
    const labels = codes.map(code => getFestivalRegionLabel(code, locale)).filter(Boolean);
    const regionLabel = labels.length ? labels.join(", ") : locale === "en"
      ? "your selected regions"
      : notification.regionLabel ?? "선택한 지역";
    const title =
      locale === "en"
        ? notification.festivalKind === "TODAY"
          ? `See what's on in ${regionLabel} today`
          : notification.festivalKind === "WEEKLY"
            ? `See festivals in ${regionLabel} this week`
            : notification.festivalKind === "MONTHLY"
              ? `See festivals in ${regionLabel} this month`
              : notification.festivalKind === "TRIP"
                ? `Festivals are on in ${regionLabel} on your travel day`
                : `[Test] Festival alert for ${regionLabel}`
        : notification.festivalKind === "TODAY"
          ? `오늘 ${regionLabel}에서 열리는 축제를 확인해 보세요`
          : notification.festivalKind === "WEEKLY"
            ? `이번 주 ${regionLabel}에서 열리는 축제를 확인해 보세요`
            : notification.festivalKind === "MONTHLY"
              ? `이번 달 ${regionLabel}에서 열리는 축제를 확인해 보세요`
              : notification.festivalKind === "TRIP"
                ? `여행 가는 날, ${regionLabel}에서 축제도 열려요`
                : `[테스트] ${regionLabel} 축제 알림`;

    return {
      to: device.expoPushToken,
      sound: "default",
      title,
      body: createFestivalBody(
        notification,
        locale,
        localizedFestivalTitleById
      ),
      data: {
        type: "festival-summary",
        notificationId: notification.notificationKey,
        regionCode: notification.regionCode ?? "",
        dateKey: notification.dateKey ?? "",
      },
    };
  }

  if (
    notification.type === UserNotificationType.ROUTE_START &&
    notification.routeId &&
    notification.dayId &&
    notification.routeStartAt
  ) {
    const isOverdue = notification.notificationKey.startsWith(
      "route-start-overdue:"
    );

    return {
      to: device.expoPushToken,
      sound: "default",
      title: isOverdue
        ? formatRouteStartOverdueTitle(
            notification.routeDayIndex ?? 1,
            locale
          )
        : formatRouteStartTitle(
            notification.routeStartAt,
            notification.routeDayIndex ?? 1,
            locale,
            now
          ),
      body: isOverdue
        ? locale === "en"
          ? "If you haven't left yet, check today's schedule and travel route."
          : "아직 출발하지 않았다면 오늘 일정과 이동 경로를 확인해 보세요."
        : locale === "en"
          ? "Check today's places and travel route before you leave."
          : "오늘 방문할 장소와 이동 경로를 미리 확인해 보세요.",
      data: {
        type: "route-start",
        notificationId: notification.notificationKey,
        routeId: notification.routeId,
        dayId: notification.dayId,
        kind: isOverdue ? "overdue" : "upcoming",
      },
    };
  }

  if (notification.type === UserNotificationType.ROUTE_REVIEW) {
    const routeTitle = localizeGeneratedRouteTitle(
      notification.routeTitle ??
        (locale === "en" ? "Your trip" : "지난 루트"),
      locale
    );
    const isTestNotification =
      notification.notificationKey.startsWith("route-review:test:");
    const title =
      locale === "en"
        ? notification.routeReviewKind === "COMPLETED"
          ? `${routeTitle}—you made it!`
          : notification.routeReviewKind === "INCOMPLETE"
            ? `Finish your ${routeTitle} record`
            : `${routeTitle} has ended`
        : notification.routeReviewKind === "COMPLETED"
          ? `${routeTitle}, 무사히 잘 마쳤네요`
          : notification.routeReviewKind === "INCOMPLETE"
            ? `${routeTitle}가 마무리되지 않았어요`
            : `${routeTitle}를 다녀왔는지 알려주세요`;

    return {
      to: device.expoPushToken,
      sound: "default",
      title: `${isTestNotification ? (locale === "en" ? "[Test] " : "[테스트] ") : ""}${title}`,
      body:
        locale === "en"
          ? notification.routeReviewKind === "COMPLETED"
            ? "Update any missing details within 7 days, make a DAY card, or share your route."
            : "You can update visit records for 7 days after the trip ends."
          : notification.routeReviewKind === "COMPLETED"
            ? "빠진 기록은 7일 안에 보완할 수 있어요. DAY 카드를 만들거나 내 루트를 공유해 보세요."
            : "다녀온 루트에서 7일 동안 기록을 수정할 수 있어요.",
      data: {
        type: "route-review",
        notificationId: notification.notificationKey,
        routeId: notification.routeId ?? "",
        dayId: notification.dayId ?? "",
      },
    };
  }

  return null;
}

function getRetryAt(now: Date, attemptCount: number, hasDevice: boolean) {
  if (!hasDevice) {
    return new Date(now.getTime() + NO_DEVICE_RETRY_MS);
  }

  const retryDelay = Math.min(
    MAX_RETRY_DELAY_MS,
    1000 * 60 * 5 * 2 ** Math.max(0, attemptCount - 1)
  );
  return new Date(now.getTime() + retryDelay);
}

function isNotificationDeliveryWindow(date: Date) {
  const kstHour = new Date(date.getTime() + KST_OFFSET_MS).getUTCHours();

  return (
    kstHour >= NOTIFICATION_WINDOW_START_HOUR &&
    kstHour < NOTIFICATION_WINDOW_END_HOUR
  );
}

async function sendExpoPushMessages(messages: ExpoPushMessage[]) {
  const headers: Record<string, string> = {
    Accept: "application/json",
    "Accept-Encoding": "gzip, deflate",
    "Content-Type": "application/json",
  };
  const accessToken = process.env.EXPO_ACCESS_TOKEN?.trim();

  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }

  const response = await fetch(EXPO_PUSH_URL, {
    method: "POST",
    headers,
    body: JSON.stringify(messages),
    signal: AbortSignal.timeout(15_000),
  });

  if (!response.ok) {
    throw new Error(`Expo push request failed (${response.status})`);
  }

  const payload = (await response.json()) as {
    data?: ExpoPushTicket | ExpoPushTicket[];
  };

  return Array.isArray(payload.data)
    ? payload.data
    : payload.data
      ? [payload.data]
      : [];
}

async function deliverClaimedNotification(
  prisma: PrismaClient,
  notification: UserNotification,
  now: Date,
  pushDeviceId?: string
) {
  const [settings, user] = await Promise.all([
    prisma.userNotificationSetting.findUnique({
      where: {
        userId: notification.userId,
      },
    }),
    prisma.user.findUnique({
      where: {
        id: notification.userId,
      },
      select: {
        locale: true,
      },
    }),
  ]);
  const locale = getPushLocale(user?.locale);
  const isFestivalTestNotification =
    notification.type === UserNotificationType.FESTIVAL_SUMMARY &&
    notification.notificationKey.startsWith("festival:test:");
  const isDailyFestivalNotification =
    notification.type === UserNotificationType.FESTIVAL_SUMMARY &&
    notification.notificationKey.startsWith("festival:daily:");
  const isRouteReviewTestNotification =
    notification.type === UserNotificationType.ROUTE_REVIEW &&
    notification.notificationKey.startsWith("route-review:test:");
  const isDisabled =
    (notification.type === UserNotificationType.FESTIVAL_SUMMARY &&
      !isFestivalAlertInScope(notification.regionCode, notification.festivalRegionCodes)) ||
    (notification.type === UserNotificationType.FESTIVAL_SUMMARY &&
      !isFestivalTestNotification &&
      (!settings?.festivalEnabled ||
        (!isDailyFestivalNotification &&
          notification.festivalKind !== "TRIP" &&
          (!notification.regionCode ||
            !isFestivalRegionSelected(notification.regionCode, settings.festivalRegionCodes))))) ||
    (notification.type === UserNotificationType.ROUTE_REVIEW &&
      !isRouteReviewTestNotification &&
      !settings?.routeReviewEnabled) ||
    (notification.type === UserNotificationType.ROUTE_START &&
      settings?.routeStartEnabled === false);

  if (isDisabled) {
    if (notification.type === UserNotificationType.ROUTE_START) {
      await prisma.userNotification.delete({
        where: {
          id: notification.id,
        },
      });
      return;
    }

    await prisma.userNotification.update({
      where: {
        id: notification.id,
      },
      data: {
        pushStatus: UserNotificationPushStatus.CANCELED,
        pushError: "사용자가 해당 알림을 끄거나 지역을 변경했습니다.",
        nextPushAttemptAt: null,
      },
    });
    return;
  }

  const devices = await prisma.pushDevice.findMany({
    where: {
      userId: notification.userId,
      enabled: true,
      sessionExpiresAt: {
        gt: now,
      },
      ...(pushDeviceId
        ? {
            id: pushDeviceId,
          }
        : {}),
    },
  });
  const localizedFestivalTitles =
    locale === "en" &&
    notification.type === UserNotificationType.FESTIVAL_SUMMARY &&
    notification.festivalIds.length > 0
      ? await prisma.placeLocalization.findMany({
          where: {
            provider: "TOUR_API",
            locale: "en",
            externalId: {
              in: notification.festivalIds,
            },
          },
          select: {
            externalId: true,
            title: true,
          },
        })
      : [];
  const localizedFestivalTitleById = new Map(
    localizedFestivalTitles.map((festival) => [
      festival.externalId,
      festival.title,
    ])
  );
  const messages = devices
    .map((device) =>
      createPushMessage(
        notification,
        device,
        locale,
        localizedFestivalTitleById,
        now
      )
    )
    .filter((message): message is ExpoPushMessage => Boolean(message));

  if (messages.length === 0) {
    await prisma.userNotification.update({
      where: {
        id: notification.id,
      },
      data: {
        pushStatus: UserNotificationPushStatus.FAILED,
        pushError: "등록된 푸시 기기가 없습니다.",
        nextPushAttemptAt: getRetryAt(
          now,
          notification.pushAttemptCount,
          false
        ),
      },
    });
    return;
  }

  try {
    // 증가분 대신 알림함과 같은 총개수를 보내 재전송에서도 배지가 중복 증가하지 않게 한다.
    const badge = await countUnreadNotifications(prisma, notification.userId, now)
      .catch(() => {
        console.warn("[notification-badge] unread count lookup failed");
        return undefined;
      });
    const tickets = await sendExpoPushMessages(
      messages.map((message) => badge === undefined ? message : { ...message, badge })
    );
    const ticketIds: string[] = [];
    let acceptedCount = 0;
    const errors: string[] = [];

    for (const [index, ticket] of tickets.entries()) {
      if (ticket.status === "ok") {
        acceptedCount += 1;
        if (typeof ticket.id === "string") {
          ticketIds.push(ticket.id);
        }
        continue;
      }

      const errorCode =
        typeof ticket.details?.error === "string"
          ? ticket.details.error
          : null;
      const message =
        typeof ticket.message === "string"
          ? ticket.message
          : errorCode ?? "Expo push rejected";
      errors.push(message);

      if (errorCode === "DeviceNotRegistered") {
        const device = devices[index];
        if (device) {
          await prisma.pushDevice.update({
            where: {
              id: device.id,
            },
            data: {
              enabled: false,
              sessionExpiresAt: null,
              disabledAt: now,
            },
          });
        }
      }
    }

    if (acceptedCount > 0) {
      await prisma.userNotification.update({
        where: {
          id: notification.id,
        },
        data: {
          pushStatus: UserNotificationPushStatus.SENT,
          pushSentAt: now,
          pushTicketIds: ticketIds,
          pushError: errors.length ? errors.join(" | ").slice(0, 1000) : null,
          nextPushAttemptAt: null,
        },
      });
      return;
    }

    throw new Error(errors.join(" | ") || "Expo push was not accepted.");
  } catch (error) {
    await prisma.userNotification.update({
      where: {
        id: notification.id,
      },
      data: {
        pushStatus: UserNotificationPushStatus.FAILED,
        pushError:
          error instanceof Error
            ? error.message.slice(0, 1000)
            : "Expo push failed.",
        nextPushAttemptAt: getRetryAt(
          now,
          notification.pushAttemptCount,
          true
        ),
      },
    });
  }
}

export async function deliverPendingNotifications(
  prisma: PrismaClient,
  now = new Date(),
  notificationIds?: string[],
  pushDeviceId?: string
) {
  const targetNotificationIds = notificationIds
    ? [...new Set(notificationIds.map((id) => id.trim()).filter(Boolean))]
    : null;

  if (pushDeviceId && targetNotificationIds?.length !== 1) {
    throw new Error("단일 기기 푸시에는 알림 ID가 정확히 1개 필요합니다.");
  }

  if (notificationIds && targetNotificationIds?.length === 0) {
    return;
  }

  const staleClaimedAt = new Date(now.getTime() - PUSH_CLAIM_TIMEOUT_MS);
  const deliveryWindowFilter =
    !targetNotificationIds && !isNotificationDeliveryWindow(now)
      ? {
          type: UserNotificationType.ROUTE_START,
        }
      : {};
  const excludeTestNotifications = targetNotificationIds
    ? {}
    : {
        NOT: [
          {
            notificationKey: {
              startsWith: "festival:test:",
            },
          },
          {
            notificationKey: {
              startsWith: "route-review:test:",
            },
          },
        ],
      };
  await prisma.userNotification.updateMany({
    where: {
      ...excludeTestNotifications,
      ...deliveryWindowFilter,
      ...(targetNotificationIds
        ? {
            id: {
              in: targetNotificationIds,
            },
          }
        : {}),
      pushStatus: UserNotificationPushStatus.SENDING,
      pushClaimedAt: {
        lt: staleClaimedAt,
      },
    },
    data: {
      pushStatus: UserNotificationPushStatus.FAILED,
      nextPushAttemptAt: now,
      pushError: "이전 푸시 전송 작업을 다시 시도합니다.",
    },
  });

  const candidates = await prisma.userNotification.findMany({
    where: {
      ...excludeTestNotifications,
      ...deliveryWindowFilter,
      ...(targetNotificationIds
        ? {
            id: {
              in: targetNotificationIds,
            },
          }
        : {}),
      pushStatus: {
        in: [
          UserNotificationPushStatus.PENDING,
          UserNotificationPushStatus.FAILED,
        ],
      },
      availableAt: {
        lte: now,
      },
      OR: [
        {
          nextPushAttemptAt: null,
        },
        {
          nextPushAttemptAt: {
            isSet: false,
          },
        },
        {
          nextPushAttemptAt: {
            lte: now,
          },
        },
      ],
      AND: [
        {
          OR: [
            {
              expiresAt: null,
            },
            {
              expiresAt: {
                isSet: false,
              },
            },
            {
              expiresAt: {
                gt: now,
              },
            },
          ],
        },
      ],
      pushAttemptCount: {
        lt: MAX_PUSH_ATTEMPTS,
      },
    },
    orderBy: [
      {
        availableAt: "asc",
      },
      {
        createdAt: "asc",
      },
    ],
    take: targetNotificationIds
      ? MAX_NOTIFICATIONS_PER_RUN
      : MAX_NOTIFICATION_CANDIDATE_SCAN,
  });
  const candidatesForDelivery = targetNotificationIds
    ? candidates
    : [
        ...candidates
          .reduce((candidateByUser, candidate) => {
            const currentCandidate = candidateByUser.get(candidate.userId);
            const shouldPreferRouteStart =
              currentCandidate &&
              currentCandidate.type !== UserNotificationType.ROUTE_START &&
              candidate.type === UserNotificationType.ROUTE_START;
            const shouldPreferFestival =
              currentCandidate &&
              !shouldPreferRouteStart &&
              currentCandidate.availableAt.getTime() ===
                candidate.availableAt.getTime() &&
              currentCandidate.type !== UserNotificationType.ROUTE_START &&
              currentCandidate.type !== UserNotificationType.FESTIVAL_SUMMARY &&
              candidate.type === UserNotificationType.FESTIVAL_SUMMARY;

            if (
              !currentCandidate ||
              shouldPreferRouteStart ||
              shouldPreferFestival
            ) {
              candidateByUser.set(candidate.userId, candidate);
            }

            return candidateByUser;
          }, new Map<string, (typeof candidates)[number]>())
          .values(),
      ].slice(0, MAX_NOTIFICATIONS_PER_RUN);

  for (const candidate of candidatesForDelivery) {
    const claimed = await prisma.userNotification.updateMany({
      where: {
        id: candidate.id,
        pushStatus: candidate.pushStatus,
        pushAttemptCount: candidate.pushAttemptCount,
      },
      data: {
        pushStatus: UserNotificationPushStatus.SENDING,
        pushClaimedAt: now,
        pushAttemptCount: {
          increment: 1,
        },
      },
    });

    if (claimed.count !== 1) {
      continue;
    }

    await deliverClaimedNotification(
      prisma,
      {
        ...candidate,
        pushStatus: UserNotificationPushStatus.SENDING,
        pushAttemptCount: candidate.pushAttemptCount + 1,
        pushClaimedAt: now,
      },
      now,
      pushDeviceId
    );
  }
}
