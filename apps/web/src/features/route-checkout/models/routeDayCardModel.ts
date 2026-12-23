/** 일정 타임라인과 편집 팝업에서 쓰는 시각·기간·평균 체류 시간 표기 규칙. */
import { MIN_PLACE_STAY_SUMMARY_VISIT_COUNT } from "@/lib/routePlaceSnapshot";
import type { UiText } from "@/lib/uiText";

export type PlaceStaySummaryPreview = {
  averageActualStayMinutes: number | null;
  visitCount: number;
};

export function formatRouteClock(totalMinutes: number) {
  const normalizedMinutes = Math.max(0, Math.round(totalMinutes));
  const hour = Math.floor(normalizedMinutes / 60);
  const minute = normalizedMinutes % 60;
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

export function formatRouteDayDate(value: string) {
  if (!value) {
    return "";
  }

  const [year, month, day] = value.split("-");
  return `${year}.${month}.${day}`;
}

export function getRouteDurationText(minutes: number, text: UiText) {
  if (minutes < 60) {
    return text.dayRoute.minutes(minutes);
  }

  const hour = Math.floor(minutes / 60);
  const restMinutes = minutes % 60;
  return restMinutes > 0
    ? text.dayRoute.hoursMinutes(hour, restMinutes)
    : text.dayRoute.hours(hour);
}

export function getAverageStaySummaryLabel(
  summary: PlaceStaySummaryPreview | undefined,
  text: UiText
) {
  if (
    !summary ||
    !summary.averageActualStayMinutes ||
    summary.visitCount < MIN_PLACE_STAY_SUMMARY_VISIT_COUNT
  ) {
    return null;
  }

  return text.cart.averageStaySummary(
    summary.visitCount,
    getRouteDurationText(summary.averageActualStayMinutes, text)
  );
}

export function clampStayMinutes(value: number) {
  if (!Number.isFinite(value)) {
    return 30;
  }

  return Math.max(15, Math.min(360, Math.round(value)));
}
