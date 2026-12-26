import { addCourseToDraft } from "@/features/route-checkout/models/addCourseToDraft";
import { getCheckoutPlacesKey, type RouteCheckoutDraft } from "@/features/route-checkout/models/routeCheckoutDraft";
import type { AppLanguage } from "@/stores/appLanguageStore";
import { useAuthUserStore } from "@/stores/authUserStore";
import { createCoursePlaceItems, usePlaceCartStore } from "@/stores/placeCartStore";
import { useRouteCheckoutDraftStore } from "@/stores/routeCheckoutDraftStore";
import type { MapSheetPlace } from "@/types/place";

type CourseChoice = { action: "add" | "replace"; draft: RouteCheckoutDraft };
export type StartHomeCourse = (places: MapSheetPlace[], choice?: CourseChoice) => void;

/** 날짜를 정한 일정만 선택을 요청한다. 세션이 만료된 계정의 초안은 노출하거나 덮어쓰지 않는다. */
export function courseStartMode(draft: RouteCheckoutDraft | null, userId: string | null) {
  if (draft?.ownerUserId && draft.ownerUserId !== userId) return "locked";
  return draft?.form.travelStartDate && draft.savedPlaces.length ? "choose" : "cart";
}

/** 선택창에서 확인한 초안이 그대로일 때만 반영하고, 지도에서 열 작성 화면을 반환한다. */
export function prepareCourseStart(places: MapSheetPlace[], language: AppLanguage, choice?: CourseChoice) {
  const { draft, saveDraft, clearDraft } = useRouteCheckoutDraftStore.getState();
  const mode = courseStartMode(draft, useAuthUserStore.getState().user?.id ?? null);
  if (!places.length || mode === "locked") return;
  const cart = usePlaceCartStore.getState();
  if (!choice) {
    if (mode !== "cart") return;
    cart.addSavedPlaces(places, language);
    return "cart";
  }
  if (mode !== "choose" || draft !== choice.draft) return;
  const additions = createCoursePlaceItems(places, language);
  if (choice.action === "replace") {
    clearDraft(draft.id);
    cart.replaceSavedPlaces(additions);
    return "cart";
  }

  // 같은 카트로 만든 일정은 이후의 장소 삭제도 카트에 반영한다. 별도로 담은 장소는 건드리지 않는다.
  const sameCart = draft.context.mode === "new" &&
    getCheckoutPlacesKey(cart.savedPlaces) === getCheckoutPlacesKey(draft.savedPlaces);
  const merged = addCourseToDraft(draft, additions);
  if (merged !== draft) {
    saveDraft({ ...merged, updatedAt: Date.now() });
    if (useRouteCheckoutDraftStore.getState().draft === draft) return;
    if (sameCart) cart.replaceSavedPlaces(merged.savedPlaces);
  }
  return sameCart ? "cart" : "resume";
}
