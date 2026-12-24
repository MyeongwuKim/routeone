import { getSortedRouteDays, isVisitedStop } from "../routeDisplay";
import { getMemoryPhotos } from "../models/memoryPhotos";
import type { MyRoute, MyRouteDay } from "../types";

type HistoryPhoto = {
  day: MyRouteDay;
  stopId: string;
  title: string;
  url: string;
};

/** 본인의 실제 방문 사진을 우선하고, 한 장도 표시할 수 없을 때만 장소 대표 사진을 사용한다. */
export function getHistoryCoverPhotos(route: MyRoute, failed: ReadonlySet<string>, limit = 3) {
  if (!route.isMine) return [];
  const personal = new Map<string, HistoryPhoto>();
  const places = new Map<string, HistoryPhoto>();
  for (const day of getSortedRouteDays(route)) {
    for (const stop of [...day.stops].sort((a, b) => a.order - b.order)) {
      if (!isVisitedStop(stop)) continue;
      const photos = getMemoryPhotos(stop.verificationPhotoUrl, stop.place.imageUrl);
      const url = photos.personal || photos.representative;
      const target = photos.personal ? personal : places;
      if (!url || failed.has(url) || target.has(url)) continue;
      target.set(url, { day, stopId: stop.id, title: stop.place.title, url });
    }
  }
  return [...(personal.size ? personal : places).values()].slice(0, limit);
}
