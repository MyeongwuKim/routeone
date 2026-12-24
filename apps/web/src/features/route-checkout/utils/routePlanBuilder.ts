/** 담은 장소를 선택 일수·일일 시간 범위·예상 이동시간·여행 속도에 맞춰 DAY별로 배치하고 편집 후 시각을 다시 계산한다. */
import {
  getRoutePlaceCategory,
  type RoutePlaceCategory,
} from "@/lib/placeCategory";
import type { SavedPlaceItem } from "@/stores/placeCartStore";
import type { MapSheetPlace } from "@/types/place";
import type {
  PlannedRouteDay,
  PlannedRouteItem,
  RouteStartLocation,
  TravelTempo,
} from "../models/routePlanTypes";
import { mealAt, mealWindows } from "./routeMealWindows";
import { routeOpening } from "./routeOpening";

type RoutePlannerPlace = {
  place: MapSheetPlace;
  category: RoutePlaceCategory;
  stayMinutes: number;
  recommendedStayMinutes: number;
};

type RoutePlannerState = {
  days: PlannedRouteDay[];
  dayIndex: number;
  currentMinutes: number;
  previousPlace: MapSheetPlace | null;
  remainingPlaces: RoutePlannerPlace[];
  foodCount: number;
  lastFoodStart: number | null;
  consecutiveFoods: number;
  projectedConsecutiveFoods: number;
  closedVisits: number;
  hasOverrun: boolean;
  score: number;
};

const TEMPO_STAY_MINUTES: Record<TravelTempo, Record<string, number>> = {
  relaxed: {
    tourist: 120,
    food: 90,
    cafe: 70,
  },
  balanced: {
    tourist: 90,
    food: 70,
    cafe: 50,
  },
  packed: {
    tourist: 60,
    food: 50,
    cafe: 35,
  },
};

const ROUTE_BEAM_WIDTH = 80;
const DAY_PLACE_COUNT_DEVIATION_PENALTY = 90;
const [LUNCH_START_MINUTES, LUNCH_END_MINUTES] = mealWindows.lunch;
const ADDITIONAL_FOOD_PENALTY = 350;
const REPEATED_MEAL_PENALTY = 750;

function addDays(dateValue: string, days: number) {
  const [yearText, monthText, dayText] = dateValue.split("-");
  const date = new Date(Number(yearText), Number(monthText) - 1, Number(dayText));
  date.setDate(date.getDate() + days);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

export function getRecommendedStayMinutes(
  place: MapSheetPlace,
  tempo: TravelTempo
) {
  const category = getRoutePlaceCategory(place);
  return TEMPO_STAY_MINUTES[tempo][category];
}

function calculateDistanceKm(from: RouteStartLocation, to: RouteStartLocation) {
  const earthRadiusKm = 6371;
  const toRadians = (value: number) => (value * Math.PI) / 180;
  const dLat = toRadians(to.lat - from.lat);
  const dLng = toRadians(to.lng - from.lng);
  const fromLat = toRadians(from.lat);
  const toLat = toRadians(to.lat);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(fromLat) * Math.cos(toLat) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return earthRadiusKm * c;
}

/** 좌표 사이의 직선거리를 평균 시속 35km와 최소 8분 기준의 이동시간으로 환산한다. */
export function estimateTravelMinutes(
  from: RouteStartLocation,
  to: RouteStartLocation
) {
  const distanceKm = calculateDistanceKm(from, to);
  return Math.max(8, Math.round((distanceKm / 35) * 60));
}

function estimateTravelScoreMinutes(
  from: RouteStartLocation,
  to: RouteStartLocation
) {
  return (calculateDistanceKm(from, to) / 35) * 60;
}

function isWithinTimeWindow(
  value: number,
  startMinutes: number,
  endMinutes: number
) {
  return value >= startMinutes && value <= endMinutes;
}

function getTimeWindowDistance(
  value: number,
  startMinutes: number,
  endMinutes: number
) {
  if (isWithinTimeWindow(value, startMinutes, endMinutes)) {
    return 0;
  }

  return Math.min(
    Math.abs(value - startMinutes),
    Math.abs(value - endMinutes)
  );
}

function getTempoTravelWeight(tempo: TravelTempo) {
  if (tempo === "relaxed") {
    return 1.45;
  }

  if (tempo === "packed") {
    return 2.35;
  }

  return 1.8;
}

export function getCafeWindow(tempo: TravelTempo) {
  if (tempo === "relaxed") {
    return {
      start: 13 * 60,
      end: 17 * 60 + 20,
    };
  }

  if (tempo === "packed") {
    return {
      start: 14 * 60 + 30,
      end: 16 * 60 + 30,
    };
  }

  return {
    start: 14 * 60,
    end: 17 * 60,
  };
}

function getCategoryTimeScore(options: {
  category: RoutePlaceCategory;
  startMinutes: number;
  tempo: TravelTempo;
  foodCount: number;
  lastFoodStart: number | null;
  hasFoodRemaining: boolean;
  previousCategory: RoutePlaceCategory | null;
}) {
  const { category, startMinutes, tempo, hasFoodRemaining, previousCategory } =
    options;

  if (category === "food") {
    const lunchDistance = getTimeWindowDistance(startMinutes, ...mealWindows.lunch);
    const dinnerDistance = getTimeWindowDistance(startMinutes, ...mealWindows.dinner);
    const meal = mealAt(startMinutes);
    const previous = options.lastFoodStart;
    const previousMeal = previous === null ? null : mealAt(previous);
    // 점심 이후에는 저녁까지의 거리를 비교한다. 시간대 밖에서도 식사 간격이 짧으면 감점한다.
    const distance = previousMeal === "lunch"
      ? dinnerDistance
      : Math.min(lunchDistance, dinnerDistance);
    let score = distance * 0.8 + options.foodCount * ADDITIONAL_FOOD_PENALTY;
    if (previous !== null) {
      score += Math.max(0, 180 - (startMinutes - previous));
    }
    if (meal && meal === previousMeal) {
      score += REPEATED_MEAL_PENALTY;
    }

    if (meal) {
      score -= 110;
    }

    if (startMinutes < 10 * 60 + 40) {
      score += 70;
    }

    if (previousCategory === "tourist" && meal) {
      score -= 20;
    }

    return score;
  }

  if (category === "cafe") {
    const cafeWindow = getCafeWindow(tempo);
    const cafeDistance = getTimeWindowDistance(
      startMinutes,
      cafeWindow.start,
      cafeWindow.end
    );
    let score = cafeDistance * (tempo === "relaxed" ? 0.25 : 0.45);

    if (cafeDistance === 0) {
      score -= tempo === "relaxed" ? 70 : 40;
    }

    if (
      hasFoodRemaining &&
      isWithinTimeWindow(
        startMinutes,
        LUNCH_START_MINUTES - 20,
        LUNCH_END_MINUTES
      )
    ) {
      score += 90;
    }

    if (previousCategory === "food" && startMinutes >= LUNCH_END_MINUTES - 20) {
      score -= 30;
    }

    if (previousCategory === "tourist" && cafeDistance === 0) {
      score -= tempo === "relaxed" ? 35 : 20;
    }

    return score;
  }

  let score = 0;

  if (
    hasFoodRemaining &&
    isWithinTimeWindow(startMinutes, LUNCH_START_MINUTES - 10, LUNCH_END_MINUTES)
  ) {
    score += 130;
  }

  if (startMinutes >= 16 * 60 + 30) {
    score += 25;
  }

  if (previousCategory === "cafe" && startMinutes >= 14 * 60) {
    score += 20;
  }

  return score;
}

function createEmptyRouteDays(options: {
  travelStartDate: string;
  tripDays: number;
  startLocation: RouteStartLocation | null;
}) {
  return Array.from(
    { length: Math.max(1, options.tripDays) },
    (_, index) => ({
      day: index + 1,
      date: options.travelStartDate ? addDays(options.travelStartDate, index) : "",
      startsFromCurrentLocation: Boolean(options.startLocation),
      startLocation: options.startLocation,
      items: [],
    })
  );
}

function addRouteItemToDays(
  days: PlannedRouteDay[],
  dayIndex: number,
  item: PlannedRouteItem
) {
  return days.map((day, index) =>
    index === dayIndex
      ? {
          ...day,
          items: [...day.items, item],
        }
      : day
  );
}

function appendPlaceToRouteState(options: {
  state: RoutePlannerState;
  candidate: RoutePlannerPlace;
  dayIndex: number;
  dayAllocationPenalty: number;
  remainingFoods: number;
  dailyStartMinutes: number;
  dailyEndMinutes: number;
  tempo: TravelTempo;
  currentLocation: RouteStartLocation | null;
}) {
  const {
    state,
    candidate,
    dayIndex,
    dayAllocationPenalty,
    remainingFoods,
    dailyStartMinutes,
    dailyEndMinutes,
    tempo,
    currentLocation,
  } = options;
  const isNewDay = dayIndex !== state.dayIndex;
  const previousPlace = isNewDay ? null : state.previousPlace;
  const baseMinutes = isNewDay ? dailyStartMinutes : state.currentMinutes;
  const travelStart = previousPlace ?? currentLocation;
  const travelMinutes = travelStart
    ? estimateTravelMinutes(travelStart, candidate.place)
    : 0;
  const travelScoreMinutes = travelStart
    ? estimateTravelScoreMinutes(travelStart, candidate.place)
    : 0;
  const startMinutes = baseMinutes + travelMinutes;
  const endMinutes = startMinutes + candidate.stayMinutes;
  const overMinutes = Math.max(0, endMinutes - dailyEndMinutes);
  const closed = Boolean(candidate.place.operatingHours || candidate.place.restDate) &&
    routeOpening(candidate.place, state.days[dayIndex].date, startMinutes, endMinutes) === "closed";
  const previousCategory = previousPlace
    ? getRoutePlaceCategory(previousPlace)
    : null;
  const remainingPlaces = state.remainingPlaces.filter(
    (item) => item.place.id !== candidate.place.id
  );
  const foodCount = isNewDay ? 0 : state.foodCount;
  const lastFoodStart = isNewDay ? null : state.lastFoodStart;
  const isFood = candidate.category === "food";
  const consecutiveFoods = state.consecutiveFoods + Number(isFood && previousCategory === "food");
  // 남은 일반 장소와 다음 날짜마다 식당을 한 번씩 분리할 수 있다.
  // 지금 관광지를 소진하면 나중에 피할 수 없는 연속 방문도 후보를 줄이기 전에 센다.
  const nonFoodPlaces = remainingPlaces.length - remainingFoods;
  const futureDays = state.days.length - dayIndex - 1;
  const foodSlots = nonFoodPlaces + futureDays + Number(!isFood);
  const projectedConsecutiveFoods = consecutiveFoods + Math.max(0, remainingFoods - foodSlots);
  const routeItem: PlannedRouteItem = {
    id: candidate.place.id,
    place: candidate.place,
    stayMinutes: candidate.stayMinutes,
    recommendedStayMinutes: candidate.recommendedStayMinutes,
    startMinutes,
    endMinutes,
    travelMinutesFromPrevious: travelMinutes,
    isOverSchedule: overMinutes > 0,
  };
  const score =
    state.score +
    dayAllocationPenalty +
    travelScoreMinutes * getTempoTravelWeight(tempo) +
    getCategoryTimeScore({
      category: candidate.category,
      startMinutes,
      tempo,
      foodCount,
      lastFoodStart,
      hasFoodRemaining: remainingFoods > 0,
      previousCategory,
    }) +
    overMinutes * 22 +
    (overMinutes > 0 ? 900 : 0);

  return {
    days: addRouteItemToDays(state.days, dayIndex, routeItem),
    dayIndex,
    currentMinutes: endMinutes,
    previousPlace: candidate.place,
    remainingPlaces,
    foodCount: foodCount + Number(isFood),
    lastFoodStart: isFood ? startMinutes : lastFoodStart,
    consecutiveFoods,
    projectedConsecutiveFoods,
    closedVisits: state.closedVisits + Number(closed),
    hasOverrun: state.hasOverrun || overMinutes > 0,
    score,
  } satisfies RoutePlannerState;
}

function getDayBreakPenalty(options: {
  currentMinutes: number;
  dailyStartMinutes: number;
  dailyEndMinutes: number;
  currentDayPlaceCount: number;
  remainingPlaceCount: number;
  remainingDayCount: number;
}) {
  const usedMinutes = options.currentMinutes - options.dailyStartMinutes;
  const unusedMinutes = Math.max(
    0,
    options.dailyEndMinutes - options.currentMinutes
  );
  const balancedPlaceCount = Math.ceil(
    (options.currentDayPlaceCount + options.remainingPlaceCount) /
      (options.remainingDayCount + 1)
  );
  const placeCountDeviation = Math.abs(
    options.currentDayPlaceCount - balancedPlaceCount
  );

  return (
    35 +
    Math.max(0, 120 - usedMinutes) * 0.7 +
    unusedMinutes * 0.07 +
    placeCountDeviation * DAY_PLACE_COUNT_DEVIATION_PENALTY
  );
}

/**
 * 장소가 충분하면 선택한 모든 DAY에 배치하고, 부족하면 앞 날짜부터 한 곳씩 배치한다.
 * 종료 시각을 지키는 후보 중 휴무·영업시간 위반이 적은 순서를 우선한다. 알 수 없는 영업 정보는 감점하지 않는다.
 * 수용할 시간이 부족해도 장소를 제외하지 않고 isOverSchedule로 알린다. 원본 입력은 변경하지 않는다.
 */
export function buildRoutePlan(options: {
  savedPlaces: SavedPlaceItem[];
  travelStartDate: string;
  tripDays: number;
  dailyStartMinutes: number;
  dailyEndMinutes: number;
  tempo: TravelTempo;
  stayOverrides: Record<string, number>;
  currentLocation: RouteStartLocation | null;
}): PlannedRouteDay[] {
  const routePlaces: RoutePlannerPlace[] = options.savedPlaces.map((item) => {
    const recommendedStayMinutes = getRecommendedStayMinutes(
      item.place,
      options.tempo
    );

    return {
      place: item.place,
      category: getRoutePlaceCategory(item.place),
      stayMinutes: options.stayOverrides[item.place.id] ?? recommendedStayMinutes,
      recommendedStayMinutes,
    };
  });
  const emptyDays = createEmptyRouteDays({
    travelStartDate: options.travelStartDate,
    tripDays: options.tripDays,
    startLocation: options.currentLocation,
  });

  if (routePlaces.length === 0) {
    return emptyDays;
  }
  const activeDayCount = Math.min(emptyDays.length, routePlaces.length);

  let beam: RoutePlannerState[] = [
    {
      days: emptyDays,
      dayIndex: 0,
      currentMinutes: options.dailyStartMinutes,
      previousPlace: null,
      remainingPlaces: routePlaces,
      foodCount: 0,
      lastFoodStart: null,
      consecutiveFoods: 0,
      projectedConsecutiveFoods: 0,
      closedVisits: 0,
      hasOverrun: false,
      score: 0,
    },
  ];

  for (let index = 0; index < routePlaces.length; index += 1) {
    const nextBeam: RoutePlannerState[] = [];

    beam.forEach((state) => {
      if (state.remainingPlaces.length === 0) {
        nextBeam.push(state);
        return;
      }

      const foodsLeft = state.remainingPlaces.filter((item) => item.category === "food").length;
      state.remainingPlaces.forEach((candidate) => {
        const remainingFoods = foodsLeft - Number(candidate.category === "food");
        const currentDayPlaceCount = state.days[state.dayIndex].items.length;
        const remainingDayCount = activeDayCount - state.dayIndex - 1;
        const balancedPlaceCount = Math.ceil(
          (currentDayPlaceCount + state.remainingPlaces.length) /
            (remainingDayCount + 1)
        );
        const canMoveToNextDay =
          remainingDayCount > 0 && currentDayPlaceCount > 0;
        // 아직 비어 있는 DAY마다 최소 한 장소를 남겨 선택한 일수가 줄어들지 않게 한다.
        const mustMoveToNextDay =
          canMoveToNextDay && state.remainingPlaces.length <= remainingDayCount;
        const currentDayState = appendPlaceToRouteState({
          state,
          candidate,
          remainingFoods,
          dayIndex: state.dayIndex,
          dayAllocationPenalty:
            Math.max(0, currentDayPlaceCount + 1 - balancedPlaceCount) *
            DAY_PLACE_COUNT_DEVIATION_PENALTY,
          dailyStartMinutes: options.dailyStartMinutes,
          dailyEndMinutes: options.dailyEndMinutes,
          tempo: options.tempo,
          currentLocation: options.currentLocation,
        });

        const hasCafeRemaining = state.remainingPlaces.some(
          (item) => item.category === "cafe"
        );
        const cafeWindow = getCafeWindow(options.tempo);
        const shouldTryNextDay =
          mustMoveToNextDay ||
          currentDayState.closedVisits > state.closedVisits ||
          (foodsLeft > 0 && state.foodCount > 0) ||
          currentDayState.currentMinutes > options.dailyEndMinutes ||
          state.currentMinutes >= options.dailyEndMinutes - 120 ||
          (foodsLeft > 0 && state.currentMinutes > LUNCH_END_MINUTES) ||
          (hasCafeRemaining && state.currentMinutes > cafeWindow.end) ||
          currentDayPlaceCount >= balancedPlaceCount;

        if (!mustMoveToNextDay) {
          nextBeam.push(currentDayState);
        }

        if (canMoveToNextDay && shouldTryNextDay) {
          nextBeam.push(
            appendPlaceToRouteState({
              state,
              candidate,
              remainingFoods,
              dayIndex: state.dayIndex + 1,
              dayAllocationPenalty: getDayBreakPenalty({
                currentMinutes: state.currentMinutes,
                dailyStartMinutes: options.dailyStartMinutes,
                dailyEndMinutes: options.dailyEndMinutes,
                currentDayPlaceCount,
                remainingPlaceCount: state.remainingPlaces.length,
                remainingDayCount,
              }),
              dailyStartMinutes: options.dailyStartMinutes,
              dailyEndMinutes: options.dailyEndMinutes,
              tempo: options.tempo,
              currentLocation: options.currentLocation,
            })
          );
        }
      });
    });

    beam = nextBeam
      .sort((a, b) =>
        Number(a.hasOverrun) - Number(b.hasOverrun) ||
        a.closedVisits - b.closedVisits ||
        a.projectedConsecutiveFoods - b.projectedConsecutiveFoods || a.score - b.score
      )
      .slice(0, ROUTE_BEAM_WIDTH);
  }

  return beam[0]?.days ?? emptyDays;
}

export function recalculateRouteDay(options: {
  day: PlannedRouteDay;
  dailyStartMinutes: number;
  dailyEndMinutes: number;
  tempo: TravelTempo;
  stayOverrides: Record<string, number>;
  currentLocation: RouteStartLocation | null;
}) {
  const {
    day,
    dailyStartMinutes,
    dailyEndMinutes,
    tempo,
    stayOverrides,
    currentLocation,
  } = options;
  let currentMinutes = dailyStartMinutes;
  let previousPlace: MapSheetPlace | null = null;
  const startLocation = day.startLocation ?? currentLocation;

  return {
    ...day,
    items: day.items.map((item) => {
      const travelStart = previousPlace ?? startLocation;
      const travelMinutes = travelStart
        ? estimateTravelMinutes(travelStart, item.place)
        : 0;
      const recommendedStayMinutes = getRecommendedStayMinutes(item.place, tempo);
      const stayMinutes =
        stayOverrides[item.place.id] ?? item.stayMinutes ?? recommendedStayMinutes;
      const startMinutes = currentMinutes + travelMinutes;
      const endMinutes = startMinutes + stayMinutes;
      const nextItem: PlannedRouteItem = {
        ...item,
        stayMinutes,
        recommendedStayMinutes,
        startMinutes,
        endMinutes,
        travelMinutesFromPrevious: travelMinutes,
        isOverSchedule: endMinutes > dailyEndMinutes,
      };

      currentMinutes = endMinutes;
      previousPlace = item.place;
      return nextItem;
    }),
  };
}

export function recalculateRoutePlanDays(options: {
  routePlan: PlannedRouteDay[];
  dailyStartMinutes: number;
  dailyEndMinutes: number;
  tempo: TravelTempo;
  stayOverrides: Record<string, number>;
  currentLocation: RouteStartLocation | null;
}) {
  return options.routePlan.map((day) =>
    recalculateRouteDay({
      day,
      dailyStartMinutes: options.dailyStartMinutes,
      dailyEndMinutes: options.dailyEndMinutes,
      tempo: options.tempo,
      stayOverrides: options.stayOverrides,
      currentLocation: options.currentLocation,
    })
  );
}
