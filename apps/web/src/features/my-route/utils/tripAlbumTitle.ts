import { resolveServiceRegion } from "@/data/serviceAreas";
import type { UiText } from "@/lib/uiText";
import { getRouteTitle, isSkippedStop } from "../routeDisplay";
import type { MyRoute } from "../types";

/** 하루 카드는 그날의 방문지를 우선하고, 여행 기록 표지는 전체 일정에서 지역명을 모은다. */
export function getAlbumTitle(route: MyRoute, text: UiText, stops = route.stops) {
  const regions = new Set<string>();
  for (const stop of stops) {
    if (isSkippedStop(stop)) continue;
    const { place } = stop;
    const name = resolveServiceRegion(place.regionLabelKey, place.regionCode)?.region.label;
    if (name) regions.add(name);
  }
  if (!regions.size) {
    const primary = resolveServiceRegion(route.primaryRegionLabelKey, route.primaryRegionCode);
    if (primary) regions.add(primary.region.label);
  }
  if (!regions.size) return getRouteTitle(route, text);
  const names = [...regions].map(name => text.labels.regions[name] ?? name);
  return `${names.join(" · ")} ${text.sharedRouteCard.routeSuffix}`;
}
