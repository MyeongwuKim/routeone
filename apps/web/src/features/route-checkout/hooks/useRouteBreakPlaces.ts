/** 구간에 맞는 지도 후보가 부족하면 방문지 주변의 음식점만 보충한다. 출발지 GPS는 보내지 않는다. */
import { useQuery } from "@tanstack/react-query";
import { createMapSheetPlaceFromNearbyPlace } from "@/features/place-sheet/placeSheetModel";
import { getPlaceDuplicateKeys, hasDuplicatePlace } from "@/lib/placeDuplicate";
import { fetchNearbyTouristPlaces, fetchRouteHours } from "@/lib/visitKoreaTourApi";
import type { MapSheetPlace } from "@/types/place";
import type { PlannedRouteDay, TravelTempo } from "../models/routePlanTypes";
import { type BreakSlot, rankBreakPlaces } from "../utils/routeBreaks";

const serviceKey = import.meta.env.VITE_VISITKOREA_SERVICE_KEY;

export function hoursQuery(place: MapSheetPlace) {
  return {
    queryKey: ["route-hours", place.contentId, place.contentTypeId],
    queryFn: ({ signal }: { signal: AbortSignal }) =>
      fetchRouteHours(place.contentId, place.contentTypeId, signal),
    enabled: Boolean(serviceKey && /^\d+$/.test(place.contentId)),
    staleTime: 30 * 60_000,
    retry: false,
  };
}

export function useRouteBreakPlaces(slot: BreakSlot, day: PlannedRouteDay, tempo: TravelTempo,
  candidates: MapSheetPlace[], excluded: string[]) {
  const { anchor } = slot;
  const local = rankBreakPlaces(slot, day, tempo, candidates, new Set(excluded));
  const nearby = useQuery({
    queryKey: ["route-nearby-food", anchor.lat, anchor.lng],
    enabled: Boolean(serviceKey && local.length < 3 && /^\d+$/.test(anchor.contentId)),
    queryFn: () => fetchNearbyTouristPlaces(serviceKey, {
      lat: anchor.lat, lng: anchor.lng, radiusM: 6000, numOfRows: 30, contentTypeIds: ["39"],
    }),
    staleTime: 15 * 60_000,
    retry: false,
  });
  const additional = (nearby.data ?? []).map((place) => createMapSheetPlaceFromNearbyPlace({
    place, areaCode: place.areaCode ?? "", signguCode: place.signguCode ?? "",
  }));
  const seen = new Set(excluded);
  const places = [...local, ...rankBreakPlaces(slot, day, tempo, additional, seen)]
    .sort((a, b) => a.score - b.score)
    .filter(({ place }) => {
      if (hasDuplicatePlace(place, seen)) return false;
      getPlaceDuplicateKeys(place).forEach((key) => seen.add(key));
      return true;
    });
  return { places, nearby };
}
