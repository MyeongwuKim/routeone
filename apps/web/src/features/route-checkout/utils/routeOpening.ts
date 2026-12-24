import type { MapSheetPlace } from "../../../types/place";

const weekdays = "일월화수목금토";
const dayMinutes = 24 * 60;

// 일정의 날짜 문자열을 현지 시간대에 영향받지 않는 요일 번호로 바꾼다.
function weekday(date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const value = new Date(date + "T00:00:00Z");
  if (!Number.isFinite(value.getTime()) || !value.toISOString().startsWith(date)) {
    return null;
  }
  return value.getUTCDay();
}

// 휴무일 원문 전체가 특정 날짜나 매주 반복되는 요일 목록일 때만 적용한다.
function isRestDay(text: string, date: string, day: number) {
  if (!text || /^(연중무휴|무휴|없음)$/.test(text)) return false;
  const days = text.replace(/\s*(?:정기\s*)?(?:휴무일?|휴관일?|휴점|휴장)$/, "");
  if (weekday(days) !== null) return days === date;

  const list = days.replace(/^매주\s*/, "").split(/\s*[,·/、]\s*/);
  if (!list.every((item) => /^[일월화수목금토](?:요일)?$/.test(item))) {
    return null;
  }
  return list.some((item) => item[0] === weekdays[day]);
}

// 24:00은 당일 종료 시각에만 허용하고 자정을 넘기는 구간은 추정하지 않는다.
function timeRange(text: string) {
  const match = /^(\d{1,2}):([0-5]\d)\s*[~～–—-]\s*(\d{1,2}):([0-5]\d)$/.exec(text);
  if (!match) return null;
  const start = Number(match[1]) * 60 + Number(match[2]);
  const end = Number(match[3]) * 60 + Number(match[4]);
  return start < end && end <= dayMinutes ? { start, end } : null;
}

// 관광공사 상세의 단일 영업 구간과 별도로 표시된 휴게시간 한 구간만 읽는다.
function openingHours(text: string) {
  const parts = text
    .replace(/^(?:매일\s*)?(?:(?:영업|운영|이용)\s*시간\s*:?\s*)?/, "")
    .split(/(?:브레이크\s*타임|휴게\s*시간|휴식\s*시간|break\s*time)\s*:?\s*/i);
  if (parts.length > 2) return null;
  const prefix = parts[0].trimEnd();
  const parenthesized = prefix.endsWith("(");
  if (parts.length === 2 && parenthesized !== parts[1].endsWith(")")) return null;

  const period = parts.length === 2 ? prefix.replace(/\s*[,/(]$/, "") : prefix;
  const hours = /^(?:연중무휴\s*)?24시간(?:\s*영업|\s*운영)?$/.test(period)
    ? { start: 0, end: dayMinutes }
    : timeRange(period);
  if (!hours) return null;
  if (parts.length === 1) return { hours, pause: null };

  const pause = timeRange(parts[1].replace(/\s*\)$/, ""));
  if (!pause || pause.start < hours.start || pause.end > hours.end) return null;
  return { hours, pause };
}

// 방문 시작부터 종료 직전까지 모두 영업 중이어야 open이다.
// 휴무일은 영업시간이 없어도 우선 적용하고, 불명확한 조건은 unknown으로 남긴다.
export function routeOpening(
  place: MapSheetPlace,
  date: string,
  startMinutes: number,
  endMinutes: number,
): "closed" | "open" | "unknown" {
  const day = weekday(date);
  if (
    day === null ||
    !Number.isInteger(startMinutes) ||
    !Number.isInteger(endMinutes) ||
    startMinutes < 0 ||
    startMinutes >= endMinutes ||
    endMinutes > dayMinutes
  ) {
    return "unknown";
  }

  if (place.restDate != null && typeof place.restDate !== "string") return "unknown";
  const rest = isRestDay(place.restDate?.trim() ?? "", date, day);
  if (rest) return "closed";
  if (typeof place.operatingHours !== "string") return "unknown";
  const schedule = openingHours(place.operatingHours.trim());
  if (!schedule) return "unknown";

  const { hours, pause } = schedule;
  if (startMinutes < hours.start || endMinutes > hours.end) return "closed";
  if (pause && startMinutes < pause.end && endMinutes > pause.start) return "closed";
  return rest === null ? "unknown" : "open";
}
