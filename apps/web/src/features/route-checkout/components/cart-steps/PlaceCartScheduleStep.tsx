/** 달력, 하루 시간대와 여행 속도를 한 화면에서 정하고 선택에 맞는 여행 일수를 추천한다. */
import TripDateRange from "./TripDateRange";
import PlaceCartTempoStep from "./PlaceCartTempoStep";
import { isPastTodayStartTime, isTodayStartSchedule } from "../../models/routeCheckoutFlow";
import { useMemo, useState } from "react";
import { LuPencil } from "react-icons/lu";
import { TimeWheelInput } from "@/components/inputs";
import { useUiText } from "@/lib/uiText";
import type { SavedPlaceItem } from "@/stores/placeCartStore";
import { useRouteCheckout } from "../../hooks/useRouteCheckout";
import { recommendTripDuration } from "../../utils/tripDurationRecommendation";

type PlaceCartScheduleStepProps = {
  /** 새 코스의 기간을 추천할 때 사용할 장소. 공유 코스 가져오기와 DAY 추가에서는 생략한다. */
  recommendationPlaces?: readonly SavedPlaceItem[];
};

function PlaceCartScheduleStep({ recommendationPlaces }: PlaceCartScheduleStepProps) {
  const text = useUiText();
  const {
    travelStartDate,
    tripDays,
    setTripDays,
    dailyStartTime,
    setDailyStartTime,
    dailyStartMinutes,
    scheduleEndTime,
    setScheduleEndTime,
    scheduleEndMinutes,
    tempo,
    isScheduleValid,
    scheduleValidationMessage,
  } = useRouteCheckout();
  const [isCustomTripDaysOpen, setIsCustomTripDaysOpen] = useState(false);
  const [customTripDaysInput, setCustomTripDaysInput] = useState(String(tripDays));

  const recommendationTempo = tempo ?? "balanced";
  const recommendation = useMemo(
    () =>
      recommendationPlaces
        ? recommendTripDuration({
            savedPlaces: recommendationPlaces,
            dailyStartMinutes,
            dailyEndMinutes: scheduleEndMinutes,
            tempo: recommendationTempo,
          })
        : null,
    [recommendationPlaces, dailyStartMinutes, scheduleEndMinutes, recommendationTempo],
  );
  const recommendationLength = recommendation
    ? recommendation.days === 1
      ? text.myRouteCard.dayTrip
      : text.myRouteCard.nightTrip(recommendation.days - 1, recommendation.days)
    : "";
  const customTripDaysValue = Number(customTripDaysInput);
  const canSaveCustomTripDays =
    Number.isSafeInteger(customTripDaysValue) && customTripDaysValue >= 1;
  const openCustomTripDays = () => {
    setCustomTripDaysInput(String(tripDays));
    setIsCustomTripDaysOpen(true);
  };

  return (
    <>
      <div className="space-y-4">
        <div className="border-b border-brand-100 pb-3 dark:border-white/10">
          <TripDateRange />
          <div className="mt-1 flex flex-wrap items-center justify-between gap-x-2 px-1 text-[13px]">
            <button
              type="button"
              onClick={openCustomTripDays}
              className="flex min-h-11 items-center gap-1 font-semibold text-brand-700 dark:text-brand-100"
            >
              {text.cart.dayCount(tripDays)} · {text.cart.customTripDaysButton}{" "}
              <LuPencil aria-hidden="true" />
            </button>
            {recommendation && recommendationPlaces ? (
              <button
                aria-live="polite"
                type="button"
                aria-pressed={
                  recommendation.fitsDailyHours ? tripDays === recommendation.days : undefined
                }
                onClick={
                  recommendation.fitsDailyHours
                    ? () => setTripDays(recommendation.days)
                    : openCustomTripDays
                }
                className="min-h-11 text-right font-bold text-brand-700 underline decoration-brand-300 underline-offset-4 dark:text-brand-100"
                title={
                  recommendation.fitsDailyHours
                    ? text.cart.tripDurationReason(recommendationPlaces.length, recommendation.days)
                    : text.cart.tripDurationTightReason(recommendationPlaces.length)
                }
              >
                {recommendation.fitsDailyHours
                  ? text.cart.tripDurationRecommended(recommendationLength)
                  : text.cart.tripDurationTight(recommendationLength)}
              </button>
            ) : null}
          </div>
          {isTodayStartSchedule(travelStartDate) &&
            isPastTodayStartTime(travelStartDate, dailyStartTime) && (
              <p className="mb-2 rounded-xl bg-amber-50 p-3 text-[13px] font-semibold text-amber-800 dark:bg-amber-950 dark:text-amber-200">
                {text.cart.todayPastWarning}
              </p>
            )}
        </div>
        <div className="grid grid-cols-2 gap-3 border-b border-brand-100 pb-6 dark:border-white/10">
          <div className="flex min-w-0 flex-col justify-end">
            <p className="mb-2 text-sm font-bold text-brand-900 dark:text-brand-100">
              {text.cart.dailyStartTimeLabel}
            </p>
            <TimeWheelInput
              value={dailyStartTime}
              title={text.cart.dailyStartTimeTitle}
              description={text.cart.dailyStartTimeDescription}
              onChange={setDailyStartTime}
            />
          </div>

          <div className="flex min-w-0 flex-col justify-end">
            <p className="mb-2 text-sm font-bold text-brand-900 dark:text-brand-100">
              {text.cart.scheduleEndTimeLabel}
            </p>
            <TimeWheelInput
              value={scheduleEndTime}
              title={text.cart.scheduleEndTimeTitle}
              description={text.cart.scheduleEndTimeDescription}
              onChange={setScheduleEndTime}
            />
          </div>
        </div>
        <PlaceCartTempoStep />
        {travelStartDate && !isScheduleValid ? (
          <p role="alert" className="text-[13px] text-rose-600">{scheduleValidationMessage}</p>
        ) : null}
      </div>

      {isCustomTripDaysOpen ? (
        <div className="center-modal-backdrop-enter fixed inset-0 z-[1800] flex items-center justify-center bg-slate-900/45 px-4">
          <div className="center-modal-panel-enter max-h-[85dvh] overflow-y-auto overscroll-contain w-full max-w-[340px] rounded-3xl bg-paper p-5 shadow-xl dark:bg-slate-950">
            <p className="text-lg font-bold text-brand-900 dark:text-brand-100">
              {text.cart.customTripDaysTitle}
            </p>
            <p className="mt-1 text-sm text-slate-500">{text.cart.customTripDaysDescription}</p>

            <input
              type="number"
              aria-label={text.cart.customTripDaysTitle}
              inputMode="numeric"
              min={1}
              step={1}
              value={customTripDaysInput}
              onChange={(event) => setCustomTripDaysInput(event.target.value)}
              className="mt-3 w-full rounded-2xl border border-brand-200 px-3 py-2.5 text-base text-slate-800 focus:border-brand-600"
              placeholder={text.cart.customTripDaysPlaceholder}
            />

            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setIsCustomTripDaysOpen(false)}
                className="min-h-12 rounded-2xl border border-brand-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-600"
              >
                {text.common.cancel}
              </button>
              <button
                type="button"
                disabled={!canSaveCustomTripDays}
                onClick={() => {
                  if (!canSaveCustomTripDays) {
                    return;
                  }
                  setTripDays(Math.floor(customTripDaysValue));
                  setIsCustomTripDaysOpen(false);
                }}
                className="min-h-12 rounded-2xl bg-brand-800 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-40"
              >
                {text.cart.apply}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

export default PlaceCartScheduleStep;
