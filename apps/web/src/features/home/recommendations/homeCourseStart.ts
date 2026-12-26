import { addCourseToDraft } from "@/features/route-checkout/models/addCourseToDraft";
import { getCheckoutPlacesKey, type RouteCheckoutDraft } from "@/features/route-checkout/models/routeCheckoutDraft";
import type { AppLanguage } from "@/stores/appLanguageStore";
import { useAuthUserStore } from "@/stores/authUserStore";
import { createCoursePlaceItems, uniqueCoursePlaces, usePlaceCartStore } from "@/stores/placeCartStore";
import { useRouteCheckoutDraftStore } from "@/stores/routeCheckoutDraftStore";
import type { MapSheetPlace } from "@/types/place";
import type { HomeRecommendationText } from "./homeRecommendationText";
import type { CourseVisit } from "./useHomeRecommendations";

/** 사용자가 선택창을 열었을 때의 작성본과 장바구니 목록. */
export type CourseStartContext = { draft: RouteCheckoutDraft | null; savedPlaceIds: readonly string[] };
type CourseChoice = CourseStartContext & { action: "add" | "replace" };
export type StartHomeCourse = (selection: ReturnType<typeof getCourseSelection>, choice?: CourseChoice) => void;

/** 상세 화면에서 확인한 장소만 담는다. 같은 장소의 중복은 위치 정보 누락으로 세지 않는다. */
export function getCourseSelection(stops: CourseVisit[], text: HomeRecommendationText) {
  const places = stops.flatMap(({ place }) => place ? [place] : []);
  const skipped = stops.length - places.length;
  if (!places.length || !skipped) {
    return { places, label: skipped ? text.noPlaces : text.startCourse, notice: null };
  }
  const count = uniqueCoursePlaces(places).length;
  const hasRegionIssue = stops.some(stop => stop.unavailable === "region");
  return { places, label: text.addPlaces(count), notice: text.skippedPlaces(skipped, hasRegionIssue) };
}

/** 날짜를 정한 일정이 있으면 일정 선택을 우선하고, 담은 장소까지 비어 있을 때만 바로 담는다. */
export function courseStartMode(draft: RouteCheckoutDraft | null, userId: string | null, savedCount: number) {
  if (draft?.ownerUserId && draft.ownerUserId !== userId) return "locked";
  if (draft?.form.travelStartDate && draft.savedPlaces.length) return "draft";
  return savedCount > 0 ? "cart" : "direct";
}

/** 선택 후 장바구니나 초안이 바뀌었으면 이전 선택을 무시한다. */
export function prepareCourseStart(places: MapSheetPlace[], language: AppLanguage, choice?: CourseChoice) {
  const { draft, saveDraft, clearDraft } = useRouteCheckoutDraftStore.getState();
  const cart = usePlaceCartStore.getState();
  const mode = courseStartMode(draft, useAuthUserStore.getState().user?.id ?? null, cart.savedPlaceIds.length);
  if (!places.length || mode === "locked") return;
  if (choice) {
    if (mode === "direct" || choice.draft !== draft || choice.savedPlaceIds !== cart.savedPlaceIds) return;
  } else if (mode !== "direct") return;

  if (choice?.action === "replace") {
    const additions = createCoursePlaceItems(places, language);
    if (draft) clearDraft(draft.id);
    cart.replaceSavedPlaces(additions);
    return "cart";
  }
  if (mode !== "draft" || !draft) {
    cart.addSavedPlaces(places, language);
    return "cart";
  }

  // 같은 카트로 만든 일정은 이후의 장소 삭제도 카트에 반영한다. 별도로 담은 장소는 건드리지 않는다.
  const sameCart = draft.context.mode === "new" &&
    getCheckoutPlacesKey(cart.savedPlaces) === getCheckoutPlacesKey(draft.savedPlaces);
  const merged = addCourseToDraft(draft, createCoursePlaceItems(places, language));
  if (merged !== draft) {
    saveDraft({ ...merged, updatedAt: Date.now() });
    if (useRouteCheckoutDraftStore.getState().draft === draft) return;
    if (sameCart) cart.replaceSavedPlaces(merged.savedPlaces);
  }
  return sameCart ? "cart" : "resume";
}
