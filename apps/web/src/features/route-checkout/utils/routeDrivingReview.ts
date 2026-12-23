/** 실제 소요시간으로 끼니를 놓친 날에 한해 식당 한 곳을 이동하는 후보를 찾는다. */
import { getRoutePlaceCategory } from "@/lib/placeCategory";
import type { PlannedRouteDay } from "../models/routePlanTypes";
import { estimateTravelMinutes } from "./routePlanBuilder";
import { routeOpening } from "./routeOpening";
import { mealAt } from "./routeMealWindows";

type Day = PlannedRouteDay;
const food = (item: Day["items"][number]) => getRoutePlaceCategory(item.place) === "food";

// 예상·실측 모두 하루 전체에서 체류 중 영업시간을 벗어난 방문만 센다. 정보가 불명확한 곳은 제외한다.
export function closedVisitCount(day: Day) {
  return day.items.filter(({ place, startMinutes, endMinutes }) =>
    routeOpening(place, day.date, startMinutes, endMinutes) === "closed"
  ).length;
}

export function mealConflicts(day: Day) {
  const seen = new Set<string>();
  return day.items.filter((item, index) => {
    if (!food(item)) return false;
    const meal = mealAt(item.startMinutes);
    const duplicate = meal && seen.has(meal);
    if (meal) seen.add(meal);
    return !meal || duplicate || (index > 0 && food(day.items[index - 1]));
  });
}

// 이미 조회한 방향의 구간은 재사용한다. 새 구간만 예상한 뒤 가장 나은 한 가지 순서만 실측한다.
export function drivingAlternative(day: Day, start: number, end: number) {
  const conflicts = mealConflicts(day);
  if (!conflicts.length) return null;
  const closedLimit = closedVisitCount(day);
  const known = new Map(day.items.map((item, i) => [
    item.id, { from: day.items[i - 1]?.id, minutes: item.travelMinutesFromPrevious },
  ]));
  let best: Day | null = null;
  let bestCount = conflicts.length;
  let bestEnd = Infinity;
  const limit = Math.max(end, day.items[day.items.length - 1].endMinutes);
  for (const item of conflicts) {
    const others = day.items.filter((other) => other !== item);
    for (let i = 0; i <= others.length; i++) {
      if (day.items[i] === item) continue;
      const order = [...others];
      order.splice(i, 0, item);
      let clock = start;
      const items = order.map((stop, index) => {
        const previous = order[index - 1];
        const from = previous?.place ?? day.startLocation;
        const segment = known.get(stop.id)!;
        const travelMinutesFromPrevious = segment.from === previous?.id
          ? segment.minutes : from ? estimateTravelMinutes(from, stop.place) : 0;
        const startMinutes = clock + travelMinutesFromPrevious;
        clock = startMinutes + stop.stayMinutes;
        return { ...stop, startMinutes, endMinutes: clock, travelMinutesFromPrevious };
      });
      if (clock > limit) continue;
      const candidate = { ...day, items };
      const count = mealConflicts(candidate).length;
      if (count < conflicts.length && (count < bestCount || (count === bestCount && clock < bestEnd))) {
        if (closedVisitCount(candidate) > closedLimit) continue;
        best = candidate;
        bestCount = count;
        bestEnd = clock;
      }
    }
  }
  return best;
}
