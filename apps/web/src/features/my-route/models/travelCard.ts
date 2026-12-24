import { resolveServiceRegion } from "@/data/serviceAreas";
import { getLoadedEnglishText } from "@/lib/ui-text/englishPack";
import type { AppLanguage } from "@/stores/appLanguageStore";
import { getCompletedPosterDayGroups } from "../routeCompletionPoster";
import { getRouteDateKey } from "../routeDisplay";
import type { MyRoute } from "../types";

/** 카드 안에서만 쓰는 사진과 크롭 구도. 원본 URL과 방문 인증 데이터는 변경하지 않는다. */
export type TravelCardPhoto = {
  id: string;
  source: "verification" | "album";
  label: string;
  url: string;
  /** 0은 왼쪽·위, 1은 오른쪽·아래 끝 정렬이다. 축소로 생긴 여백에도 같은 정렬 비율을 쓴다. */
  focal: { x: number; y: number };
  /** 틀을 채우는 크기 대비 배율. 생략하면 기존 구도인 1배이며, 전체 보기 크기부터 3배까지 허용한다. */
  zoom?: number;
};

export type TravelCardStyle = "magazine" | "film" | "polaroid" | "postcard" | "journal" | "blocks" | "pixel" | "fantasy";
export type TravelCardBackground = "paper" | "sea" | "forest" | "sunset" | "lavender" | "dawn" | "custom";

export type TravelCardStop = { id: string; title: string; lat: number; lng: number; dayIndex: number };

/** 현재 페이지의 입력. candidates는 조회한 인증 사진 후보이며 photos만 카드에 포함된다. */
export type TravelCardDraft = {
  routeId: string;
  /** 이전 초안은 매거진 배치와 종이색 배경으로 출력한다. */
  style?: TravelCardStyle;
  background?: TravelCardBackground;
  customBackgroundDataUrl?: string | null;
  /** 생략하면 여행 전체, pageIndex는 0부터 시작한다. */
  dayIndex?: number;
  pageIndex?: number;
  showPlaces?: boolean;
  showRoute?: boolean;
  stops?: TravelCardStop[];
  title: string;
  caption: string;
  locationLabel: string;
  dateLabel: string;
  candidates: TravelCardPhoto[];
  photos: TravelCardPhoto[];
};

function validDateKey(value: string | null) {
  const key = getRouteDateKey(value);
  if (!key || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return null;
  const date = new Date(`${key}T12:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === key ? key : null;
}

/** 여행 전체 또는 완료한 하루의 방문지를 방문 순서대로 모은다. */
export function getTravelCardStops(route: MyRoute, dayIndex?: number) {
  const days = getCompletedPosterDayGroups(route).filter(day => dayIndex === undefined || day.dayIndex === dayIndex);
  if (!days.length || route.isMine === false) throw new Error("Travel card is not available for this route.");
  return days.flatMap(day => day.stops);
}

/** 언어 변경 시 직접 편집한 문구와 사진을 건드리지 않고 기본 표시 문구만 다시 만든다. */
export function getTravelCardLabels(route: MyRoute, language: AppLanguage, dayIndex?: number) {
  const isDay = dayIndex !== undefined;
  const day = route.days.find(item => item.dayIndex === dayIndex);
  const local = isDay && getTravelCardStops(route, dayIndex)
    .map(({ place }) => resolveServiceRegion(place.regionLabelKey, place.regionCode)?.region).find(Boolean);
  const region = local || resolveServiceRegion(route.primaryRegionLabelKey, route.primaryRegionCode)?.region;
  // 영어 명칭을 확인할 수 없는 지역을 자동 번역하지 않는다. 사용자는 제목을 직접 바꿀 수 있다.
  const locationLabel = region ? (language === "ko" ? region.label : getLoadedEnglishText()?.labels.regions[region.label] ?? "") : "";
  const start = validDateKey(day ? day.date : route.travelStartDate);
  const end = validDateKey(route.travelEndDate);
  const formatter = new Intl.DateTimeFormat(language === "ko" ? "ko-KR" : "en-US", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });
  const format = (key: string) => formatter.format(new Date(`${key}T12:00:00Z`));
  const dateLabel = start ? `${format(start)}${!isDay && end && end > start ? ` – ${format(end)}` : ""}` : "";
  const tripTitle = language === "ko" && locationLabel ? `${locationLabel}에서 남긴 순간` : language === "ko" ? "나의 여행 기록" : "My travel memories";
  const dayTitle = [locationLabel, dateLabel || `DAY ${dayIndex}`].filter(Boolean).join(" · ");
  return { title: isDay ? dayTitle : tripTitle, locationLabel, dateLabel };
}

/** 방문 인증 사진은 URL 중복을 빼고 후보로 유지하며 한 장에는 사진 네 개와 장소 여섯 곳까지만 담는다. */
export function createTravelCardSource(route: MyRoute, language: AppLanguage, dayIndex?: number) {
  const visits = getTravelCardStops(route, dayIndex);
  const candidates: TravelCardPhoto[] = [];
  const seen = new Set<string>();
  for (const stop of visits) {
    const url = stop.verificationPhotoUrl;
    if (!url || seen.has(url)) continue;
    seen.add(url);
    candidates.push({ id: stop.id, source: "verification", label: stop.place.title, url, focal: { x: 0.5, y: 0.5 } });
  }
  const isDay = dayIndex !== undefined;
  const stops = visits.map(({ id, dayIndex, place }) => ({
    id, dayIndex, title: place.title, lat: place.lat, lng: place.lng,
  }));
  const labels = getTravelCardLabels(route, language, dayIndex);
  function page(pageIndex: number): TravelCardDraft {
    return {
      routeId: route.id, dayIndex, pageIndex,
      style: isDay ? "journal" : "magazine",
      background: "paper",
      showPlaces: isDay, showRoute: isDay,
      ...labels,
      caption: "", candidates,
      stops: stops.slice(pageIndex * 6, pageIndex * 6 + 6),
      photos: candidates.slice(pageIndex * 4, pageIndex * 4 + 4),
    };
  }
  return { page, stopPages: Math.ceil(stops.length / 6), candidates };
}

/** 사진 로딩 전의 기본 초안. 페이지를 지정하지 않으면 첫 장을 만든다. */
export function createTravelCardDraft(route: MyRoute, language: AppLanguage, dayIndex?: number, pageIndex = 0) {
  return createTravelCardSource(route, language, dayIndex).page(pageIndex);
}
