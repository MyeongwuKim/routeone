/** 실측 일정에서 비어 있는 식사·휴식 구간을 찾고 근처 후보의 도착 시각과 우회를 비교한다. */
import { calculateDistanceMeters } from "@/lib/gangwonBoundaryUtils";
import { hasDuplicatePlace } from "@/lib/placeDuplicate";
import { getRoutePlaceCategory } from "@/lib/placeCategory";
import type { MapSheetPlace } from "@/types/place";
import type { PlannedRouteDay, TravelTempo } from "../models/routePlanTypes";
import { getCafeWindow, estimateTravelMinutes, getRecommendedStayMinutes } from "./routePlanBuilder";
import { mealWindows } from "./routeMealWindows";

export type BreakKind = "lunch" | "dinner" | "cafe";

export function findBreaks(day: PlannedRouteDay, start: number, end: number, tempo: TravelTempo) {
  const visits = day.items;
  const food = visits.filter((stop) => getRoutePlaceCategory(stop.place) === "food");
  const {start: cafeStart, end: cafeEnd} = getCafeWindow(tempo);
  const cafe = [cafeStart, cafeEnd];
  const windows = { ...mealWindows, cafe };
  return (["lunch", "dinner", "cafe"] as const).flatMap((kind) => {
    const [low, high] = windows[kind];
    if (!visits.length || start > high || end <= low) return [];
    if (kind === "cafe") {
      if (visits.filter((v) => getRoutePlaceCategory(v.place) === "tourist").length < 2 ||
          visits.some((v) => getRoutePlaceCategory(v.place) === "cafe")) return [];
    } else if (food.some((v) => v.startMinutes <= high + 45 && v.endMinutes >= low - 30)) {
      return [];
    }
    // 장소 사이, 출발 직후, 마지막 방문 다음을 모두 비교한다. 기다리는 시간을 임의로 만들지 않는다.
    const choices = Array.from({ length: visits.length + 1 }, (_, index) => {
      const before = visits[index - 1];
      const after = visits[index];
      const departure = before?.endMinutes ?? start;
      const arrival = departure + (before || day.startLocation ? 8 : 0);
      if (arrival < low || arrival > high || arrival >= end) return null;
      if (kind !== "cafe" && [before, after].some((v) => v && getRoutePlaceCategory(v.place) === "food")) return null;
      return { kind, index, departure, low, high, before, after, anchor: (before ?? after).place,
        score: Math.abs(arrival - (low + high) / 2) };
    }).filter((v) => v !== null).sort((a, b) => a.score - b.score);
    return choices.slice(0, 1);
  });
}

export type BreakSlot = ReturnType<typeof findBreaks>[number];

export function rankBreakPlaces(slot: BreakSlot, day: PlannedRouteDay, tempo: TravelTempo,
  candidates: MapSheetPlace[], excluded: Set<string>) {
  const from = slot.before?.place ?? day.startLocation;
  const to = slot.after?.place;
  const direct = from && to ? calculateDistanceMeters(from, to) : 0;
  return candidates.flatMap((place) => {
    if (getRoutePlaceCategory(place) !== (slot.kind === "cafe" ? "cafe" : "food") ||
        hasDuplicatePlace(place, excluded)) return [];
    const distance = calculateDistanceMeters(slot.anchor, place);
    if (!Number.isFinite(distance) || distance > 6000) return [];
    const arrival = slot.departure + (from ? estimateTravelMinutes(from, place) : 0);
    if (arrival < slot.low || arrival > slot.high) return [];
    const stay = getRecommendedStayMinutes(place, tempo);
    const extra = (from ? calculateDistanceMeters(from, place) : 0) +
      (to ? calculateDistanceMeters(place, to) : 0) - direct;
    const delay = arrival + stay + (to ? estimateTravelMinutes(place, to) : 0) -
      (slot.after?.startMinutes ?? slot.departure);
    return [{ place, arrival, stay, delay, distance, score: extra + distance * 0.25 }];
  }).sort((a, b) => a.score - b.score);
}
