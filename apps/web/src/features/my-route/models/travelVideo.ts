import { resolveServiceRegion } from "@/data/serviceAreas";
import { getLoadedEnglishText } from "@/lib/ui-text/englishPack";
import { getCompletedPosterDayGroups } from "../routeCompletionPoster";
import { getRouteDateKey } from "../routeDisplay";
import { getMemoryPhotos } from "./memoryPhotos";
import type { MyRoute } from "../types";

export type TravelVideoStyle = "replay" | "magazine" | "cinematic" | "diary";
export type TravelVideoScope =
  | { type: "trip" | "day"; route: MyRoute; dayIndex?: number }
  | { type: "year" | "month"; period: string };

export type TravelVideoPhoto = {
  id: string;
  /** 방문에 연결된 사진은 교체 후에도 원래 방문 기록의 ID를 유지한다. */
  stopId?: string;
  representative?: boolean;
  src: string;
  label: string;
  date: string;
  region: string;
};

export type TravelVideoDraft = {
  music?: import("../services/travelVideoMusic").TravelVideoMusic;
  style: TravelVideoStyle;
  title: string;
  caption: string;
  subtitle: string;
  /** 편집에서 선택한 최대 여덟 장과 다시 선택할 수 있는 전체 인증 사진 후보. */
  photos: TravelVideoPhoto[];
  candidates: TravelVideoPhoto[];
  placePhotos: TravelVideoPhoto[];
  stops: {
    id: string;
    title: string;
    lat: number;
    lng: number;
    date: string;
    region: string;
    routeId: string;
    stayMinutes: number | null;
  }[];
  tripCount: number;
  scope: TravelVideoScope["type"];
  showMap: boolean;
  showPlaces: boolean;
  showStats: boolean;
  english: boolean;
};

/** DAY가 없는 이전 기록만 여행 시작일을 쓴다. 날짜가 불명확하면 기간 결산에서 제외한다. */
function completedDays(route: MyRoute) {
  if (!route.isMine) return [];
  const dates = new Map(route.days.map(day => [day.dayIndex, day.date]));
  return getCompletedPosterDayGroups(route).map(day => {
    const key = getRouteDateKey(dates.size ? dates.get(day.dayIndex) ?? null : route.travelStartDate);
    const time = key ? Date.parse(key) : NaN;
    const date = Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === key ? key : "";
    return { ...day, date, route };
  });
}

/** 영상으로 만들 수 있는 본인의 완료 일차를 실제 방문이 있는 날만 순서대로 반환한다. */
export function getTravelVideoDays(route: MyRoute): number[] {
  return completedDays(route).map(day => day.dayIndex);
}

/** 한 여행이 여러 달에 걸쳐 있어도 방문한 DAY별로 연도와 월을 모아 최신순으로 반환한다. */
export function getTravelVideoPeriods(routes: MyRoute[]): string[] {
  const periods = new Set<string>();
  for (const route of routes) {
    for (const { date } of completedDays(route)) {
      if (!date) continue;
      periods.add(date.slice(0, 4));
      periods.add(date.slice(0, 7));
    }
  }
  return [...periods].sort().reverse();
}

/** 여행마다 한 장, 이어서 각 DAY마다 한 장을 우선하고 자리가 부족하면 처음부터 끝까지 고르게 뽑는다. */
function recommendPhotos(candidates: TravelVideoPhoto[], groups: TravelVideoPhoto[][]) {
  const selected = new Set<TravelVideoPhoto>();
  if (candidates.length <= 8) return candidates.slice();
  for (const group of groups) {
    const count = Math.min(8 - selected.size, group.length);
    for (let i = 0; i < count; i++) {
      selected.add(group[count === 1 ? group.length - 1 : Math.round(i * (group.length - 1) / (count - 1))]);
    }
  }
  return candidates.filter(photo => selected.has(photo));
}

/** 선택한 여행 또는 기간의 방문과 사진을 시간순으로 모아 편집용 문구와 장면을 초기화한다. */
export function createTravelVideoDraft(routes: MyRoute[], scope: TravelVideoScope, english: boolean): TravelVideoDraft {
  const days = routes.flatMap(completedDays).filter(({ route, dayIndex, date }) => {
    if ("route" in scope) {
      return scope.route.isMine && route.id === scope.route.id && (scope.type === "trip" || dayIndex === scope.dayIndex);
    }
    return date && date.slice(0, scope.type === "year" ? 4 : 7) === scope.period;
  });
  if (!days.length) throw new Error("No completed visits for this video.");
  if ("period" in scope) days.sort((a, b) => a.date.localeCompare(b.date));

  const stops: TravelVideoDraft["stops"] = [];
  const candidates: TravelVideoPhoto[] = [];
  const placePhotos: TravelVideoPhoto[] = [];
  const trips = new Set<string>();
  const seen = new Set<string>();
  const tripPhotos = new Set<string>();
  const firstByTrip: TravelVideoPhoto[] = [];
  const firstByDay: TravelVideoPhoto[] = [];
  const otherPhotos: TravelVideoPhoto[] = [];
  const regions = english ? getLoadedEnglishText()?.labels.regions : undefined;

  for (const day of days) {
    const { route, date } = day;
    trips.add(route.id);
    const primary = resolveServiceRegion(route.primaryRegionLabelKey, route.primaryRegionCode);
    let hasPhoto = false;
    for (const { id, place, actualStayMinutes, verificationPhotoUrl } of day.stops) {
      const { title, lat, lng } = place;
      const name = (resolveServiceRegion(place.regionLabelKey, place.regionCode) ?? primary)?.region.label;
      const region = name ? (english ? regions?.[name] ?? "" : name) : "";
      // 실제 체류 기록만 사용하며 입력 상한인 8시간을 넘는 값은 통계에서 뺀다.
      const stayMinutes = actualStayMinutes && Number.isInteger(actualStayMinutes) && actualStayMinutes > 0 && actualStayMinutes <= 480
        ? actualStayMinutes : null;
      stops.push({ id, title, lat, lng, date, region, routeId: route.id, stayMinutes });
      const { personal: src, representative: cover } = getMemoryPhotos(verificationPhotoUrl, place.imageUrl);
      if (!src && cover) {
        placePhotos.push({ id: "place:" + id, stopId: id, src: cover, label: title, date, region, representative: true });
      }
      if (!src || seen.has(src)) continue;
      seen.add(src);
      const photo = { id, stopId: id, src, label: title, date, region };
      candidates.push(photo);
      if (!tripPhotos.has(route.id)) firstByTrip.push(photo);
      else if (!hasPhoto) firstByDay.push(photo);
      else otherPhotos.push(photo);
      tripPhotos.add(route.id);
      hasPhoto = true;
    }
  }

  const tripCount = trips.size;
  const first = days[0].date;
  const last = days[days.length - 1].date;
  const location = stops.find(stop => stop.region)?.region;
  let title = english ? (location ? `Exploring ${location}` : "My travel memories") : (location ? `${location} 여행` : "나의 여행 기록");
  let subtitle = first && last && first !== last ? `${first} – ${last}` : first;
  if ("period" in scope) {
    const period = new Intl.DateTimeFormat(english ? "en-US" : "ko-KR", {
      year: "numeric", month: scope.type === "month" ? "long" : undefined, timeZone: "UTC",
    }).format(new Date(first));
    title = english ? `${period} Travel Recap` : `${period} 여행 결산`;
    subtitle = english
      ? `${tripCount} ${tripCount === 1 ? "trip" : "trips"} · ${stops.length} ${stops.length === 1 ? "place" : "places"}`
      : `여행 ${tripCount}회 · 방문 ${stops.length}곳`;
  } else if (scope.type === "day") {
    title += ` · DAY ${scope.dayIndex}`;
  }

  const draft: TravelVideoDraft = {
    style: scope.type === "year" || scope.type === "month" ? "replay" : "magazine", title, caption: "", subtitle, candidates, placePhotos,
    photos: recommendPhotos(candidates, [firstByTrip, firstByDay, otherPhotos]),
    stops, tripCount, scope: scope.type, showMap: true, showPlaces: true, showStats: true, english,
  };
  // 인증 사진이 한 장도 없는 기록은 대표 사진을 먼저 보여 주고 사진 탭에서 끌 수 있게 한다.
  if (!draft.photos.length) draft.photos = togglePlacePhotos(draft);
  return draft;
}

/** 사용자가 고른 사진과 인증 사진을 그대로 두고 남은 칸에만 대표 사진을 넣는다. */
export function togglePlacePhotos(draft: TravelVideoDraft) {
  const photos = draft.photos.filter((photo) => !photo.representative);
  if (photos.length !== draft.photos.length) return photos;
  const used = new Set(photos.map((photo) => photo.src));
  const linked = new Set(photos.map((photo) => photo.stopId));
  for (const photo of draft.placePhotos) {
    if (photos.length >= 8) break;
    if (linked.has(photo.stopId) || used.has(photo.src)) continue;
    photos.push(photo);
    used.add(photo.src);
  }
  return photos;
}

/** 사진이 적을 때는 결산도 짧게 편집하고 네 장부터 기존 재생 시간을 유지한다. */
export function travelVideoDuration(scope: TravelVideoDraft["scope"], count: number) {
  if (count < 4) return 8 + 2 * count;
  return scope === "year" ? 25 : scope === "month" ? 20 : 15;
}
