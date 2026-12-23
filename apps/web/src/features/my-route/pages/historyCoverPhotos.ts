import { getSortedRouteDays, isVisitedStop } from "../routeDisplay";
import type { MyRoute, MyRouteDay } from "../types";

type HistoryPhoto = {
  day: MyRouteDay;
  stopId: string;
  title: string;
  url: string;
};

/**
 * 본인 기록에서만 방문 순서대로 서로 다른 사진을 고른다.
 * 공개 동의와 무관하게 본인이 볼 수 있는 사진이므로 공유 화면에는 사용하지 않는다.
 */
export function getHistoryCoverPhotos(route: MyRoute, failed: ReadonlySet<string>) {
  const photos: HistoryPhoto[] = [];
  if (!route.isMine) return photos;

  for (const day of getSortedRouteDays(route)) {
    for (const stop of [...day.stops].sort((a, b) => a.order - b.order)) {
      const url = stop.verificationPhotoUrl?.trim();
      if (!url || !isVisitedStop(stop) || failed.has(url) || photos.some(photo => photo.url === url)) continue;

      photos.push({ day, stopId: stop.id, title: stop.place.title, url });
      if (photos.length === 3) return photos;
    }
  }
  return photos;
}
