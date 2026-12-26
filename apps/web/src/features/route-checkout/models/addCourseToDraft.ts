import { createPlaceDuplicateKeySet, getPlaceDuplicateKeys, hasDuplicatePlace } from "@/lib/placeDuplicate";
import type { SavedPlaceItem } from "@/stores/placeCartStore";
import { getRecommendedStayMinutes, recalculateRouteDay } from "../utils/routePlanBuilder";
import type { RouteCheckoutDraft } from "./routeCheckoutDraft";
import { toTimeMinutes } from "./routeCheckoutFlow";
import type { PlannedRouteDay } from "./routePlanTypes";
import { resolveRouteEditorSnapshot, type RouteEditSnapshot } from "./routeResultEditorState";

function planPlaces(plan: PlannedRouteDay[] | null) {
  return plan?.flatMap(day => day.items.map(item => item.place)) ?? [];
}

/** 카트 밖에서 직접 삽입한 장소도 중복 검사에 포함한다. 이미 뺀 카트 장소는 다시 살리지 않는다. */
function getNewVisits(draft: RouteCheckoutDraft, additions: SavedPlaceItem[]) {
  const keys = createPlaceDuplicateKeySet([
    ...draft.savedPlaces.map(item => item.place),
    ...planPlaces(draft.initialRoutePlan),
    ...[draft.editor?.applied, draft.editor?.draft].flatMap(snapshot =>
      snapshot ? [...planPlaces(snapshot.routePlanOverride), ...snapshot.manualInsertions.map(item => item.place)] : []
    ),
  ]);
  return additions.filter(({ place }) => {
    const placeKeys = getPlaceDuplicateKeys(place);
    if (placeKeys.some(key => keys.has(key))) return false;
    placeKeys.forEach(key => keys.add(key));
    return true;
  });
}

/**
 * 기존 일정에 추천 코스를 한 번만 추가한다. 자동 배치는 담은 장소에서 다시 계산한다.
 * 직접 편집한 일정은 적용·취소·실행 취소 중 어느 쪽으로 돌아가도 새 장소가 마지막 날에 남도록 한다.
 */
export function addCourseToDraft(draft: RouteCheckoutDraft, additions: SavedPlaceItem[]): RouteCheckoutDraft {
  const added = getNewVisits(draft, additions);
  if (!added.length) return draft;

  const { form, editor } = draft;
  const tempo = form.tempo ?? "balanced";
  const schedule = {
    dailyStartMinutes: toTimeMinutes(form.dailyStartTime),
    dailyEndMinutes: toTimeMinutes(form.scheduleEndTime),
    currentLocation: form.startLocationSelection?.location ?? null,
    tempo,
  };

  function appendToPlan(plan: PlannedRouteDay[] | null, stayOverrides: Record<string, number> = {}) {
    if (!plan) return null;
    // 실행 취소 대상에는 현재 일정에서 지웠던 방문지가 남아 있을 수 있다.
    const keys = createPlaceDuplicateKeySet(planPlaces(plan));
    const visits = added.filter(({ place }) => !hasDuplicatePlace(place, keys));
    if (!visits.length) return plan;

    // 일수를 바꾼 뒤 결과를 다시 열기 전에도 현재 일정의 마지막 날에 추가한다.
    const days = resolveRouteEditorSnapshot(
      { routePlanOverride: plan, stayOverrides, removedPlaceIds: [], manualInsertions: [] },
      { ...schedule, savedPlaces: draft.savedPlaces, travelStartDate: form.travelStartDate, tripDays: form.tripDays, isScheduleValid: true },
    );
    const lastDay = days[days.length - 1];
    const items = visits.map(({ place }) => {
      const recommendedStayMinutes = getRecommendedStayMinutes(place, tempo);
      return {
        id: place.id, place, recommendedStayMinutes, stayMinutes: recommendedStayMinutes,
        startMinutes: 0, endMinutes: 0, travelMinutesFromPrevious: 0, isOverSchedule: false,
      };
    });
    days[days.length - 1] = recalculateRouteDay({
      ...schedule, stayOverrides, day: { ...lastDay, items: [...lastDay.items, ...items] },
    });
    return days;
  }

  const appendToSnapshot = (snapshot: RouteEditSnapshot) => ({
    ...snapshot,
    routePlanOverride: appendToPlan(snapshot.routePlanOverride, snapshot.stayOverrides),
  });

  return {
    ...draft,
    savedPlaces: [...draft.savedPlaces, ...added],
    initialRoutePlan: appendToPlan(draft.initialRoutePlan),
    editor: editor && {
      applied: appendToSnapshot(editor.applied),
      draft: appendToSnapshot(editor.draft),
      ...(editor.previous && { previous: appendToSnapshot(editor.previous) }),
    },
    createAttempt: null,
  };
}
