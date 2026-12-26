import { useEffectEvent, useLayoutEffect, useState } from "react";
import { LuCalendarDays, LuCalendarPlus, LuChevronRight, LuListPlus, LuListRestart, LuMapPin } from "react-icons/lu";
import BottomSheet from "@/components/feedback/BottomSheet";
import { resolveServiceRegion } from "@/data/serviceAreas";
import type { RouteCheckoutDraft } from "@/features/route-checkout/models/routeCheckoutDraft";
import { lockHistoryNavigation } from "@/lib/historyNavigationGuard";
import { getUiText } from "@/lib/uiText";
import type { AppLanguage } from "@/stores/appLanguageStore";
import type { HomeRecommendationText } from "./homeRecommendationText";

type Props = {
  draft: RouteCheckoutDraft | null;
  savedCount: number;
  language: AppLanguage;
  text: HomeRecommendationText;
  onChoose: (action: "add" | "replace") => void;
  onClose: () => void;
};

/** 직접 편집한 방문 순서가 있으면 그 목록을 쓰고, 자동 일정에서는 빼거나 추가한 장소를 반영한다. */
function getDraftVisits(draft: RouteCheckoutDraft) {
  const edit = draft.editor?.draft;
  const plan = edit ? edit.routePlanOverride : draft.initialRoutePlan;
  if (plan) return plan.flatMap(day => day.items.map(item => item.place));
  const removed = new Set(edit?.removedPlaceIds);
  return [
    ...draft.savedPlaces.filter(item => !removed.has(item.place.id)).map(item => item.place),
    ...(edit?.manualInsertions.map(item => item.place) ?? []),
  ];
}

/** 첫 여행 날짜와 방문지 수를 요약한다. 한 지역에 모인 일정이면 지역명도 표시한다. */
function describeDraft(draft: RouteCheckoutDraft, language: AppLanguage, text: HomeRecommendationText) {
  const [year, month, day] = draft.form.travelStartDate.split("-").map(Number);
  const date = new Date(year, month - 1, day).toLocaleDateString(language === "ko" ? "ko-KR" : "en-US", {
    month: "short", day: "numeric",
  });
  const visits = getDraftVisits(draft);
  const regions = new Set(visits.map(place =>
    resolveServiceRegion(`${place.areaCode}:${place.signguCode}`, place.signguCode)?.region.label
  ));
  const [region] = regions;
  const trip = language === "ko" && regions.size === 1 && region ? `${region} 여행` : null;
  const count = language === "ko" ? `${visits.length}곳` : text.courseStopCount(visits.length);
  return [date, trip, count].filter(Boolean).join(" · ");
}

/** 장바구니는 한 번에 선택하고, 날짜가 있는 일정을 지울 때만 한 번 더 확인한다. */
export default function CourseDraftSheet({ draft, savedCount, language, text, onChoose, onClose }: Props) {
  const [confirming, setConfirming] = useState(false);
  const copy = draft ? text.draftChoice : text.cartChoice;
  const SummaryIcon = draft ? LuCalendarDays : LuMapPin;
  const goBack = () => confirming ? setConfirming(false) : onClose();
  const handleBack = useEffectEvent(goBack);

  useLayoutEffect(() => lockHistoryNavigation(() => handleBack()), []);

  return (
    <BottomSheet
      title={confirming ? text.draftChoice.confirmTitle : copy.title}
      closeLabel={confirming ? text.draftChoice.back : getUiText(language).common.close}
      onClose={goBack}
      description={confirming ? text.draftChoice.confirmHint : (
        <span className="flex items-center gap-1.5">
          <SummaryIcon aria-hidden />
          {draft ? describeDraft(draft, language, text) : text.cartChoice.summary(savedCount)}
        </span>
      )}
    >
      {confirming ? (
        <div className="grid grid-cols-2 gap-2 text-sm font-bold">
          <button type="button" className="min-h-12 rounded-xl bg-current/5 dark:bg-white/10" onClick={goBack}>
            {text.draftChoice.back}
          </button>
          <button type="button" className="min-h-12 rounded-xl bg-[#af352f] text-white dark:bg-[#ffb4a9] dark:text-[#571911]" onClick={() => onChoose("replace")}>
            {text.draftChoice.confirm}
          </button>
        </div>
      ) : (
        <div className="grid gap-2">
          {(["add", "replace"] as const).map(action => {
            const Icon = action === "add" ? LuListPlus : draft ? LuCalendarPlus : LuListRestart;
            return (
              <button
                key={action}
                type="button"
                className="flex min-h-[76px] items-center gap-3 rounded-2xl border border-current/15 px-3 py-3 text-left hover:bg-current/5 min-[370px]:px-4"
                onClick={() => action === "replace" && draft ? setConfirming(true) : onChoose(action)}
              >
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#e4f0e9] text-xl dark:bg-[#23463d] dark:text-[#cee8d6]">
                  <Icon aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-bold">{copy[action]}</span>
                  <span className="mt-0.5 block text-[13px] text-[#526863] dark:text-[#b8cfc8]">
                    {action === "add" ? copy.addHint : copy.replaceHint}
                  </span>
                </span>
                <LuChevronRight aria-hidden className="shrink-0 text-lg opacity-60" />
              </button>
            );
          })}
          <button type="button" className="min-h-12 rounded-xl text-sm font-semibold hover:bg-current/5" onClick={onClose}>
            {getUiText(language).common.cancel}
          </button>
        </div>
      )}
    </BottomSheet>
  );
}
