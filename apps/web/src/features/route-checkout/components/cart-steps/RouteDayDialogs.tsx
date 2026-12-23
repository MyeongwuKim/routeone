/** 추천 일정의 장소 체류시간을 조정하고, 장소 상세·삭제·DAY 간 이동 동작을 제공하는 편집 팝업을 묶는다. */
import { useAppLanguageStore } from "@/stores/appLanguageStore";
import { useState } from "react";
import { LuCarFront, LuClock3, LuMinus, LuPlus, LuTimer, LuTrash2, LuX } from "react-icons/lu";
import { MIN_PLACE_STAY_SUMMARY_VISIT_COUNT } from "@/lib/routePlaceSnapshot";
import { UI_LAYER_CLASS } from "@/lib/uiLayers";
import { localizePlaceCategoryLabel, useUiText } from "@/lib/uiText";
import {
  clampStayMinutes,
  formatRouteClock,
  getRouteDurationText,
  type PlaceStaySummaryPreview,
} from "../../models/routeDayCardModel";
import type {
  PlannedRouteDay,
  PlannedRouteItem,
} from "../../models/routePlanTypes";

// 브라우저가 편집 중 배경 포커스를 막고 닫을 때 원래 버튼으로 돌려보낸다.
function openEditor(dialog: HTMLDialogElement | null) {
  if (!dialog) return;
  dialog.showModal();
  return () => dialog.close();
}

export function StayMinutesPopup({
  item,
  onClose,
  onApply,
}: {
  item: PlannedRouteItem;
  onClose: () => void;
  onApply: (placeId: string, minutes: number) => void;
}) {
  const text = useUiText();
  const [draftMinutes, setDraftMinutes] = useState(item.stayMinutes);
  const updateDraftMinutes = (nextMinutes: number) => {
    setDraftMinutes(clampStayMinutes(nextMinutes));
  };

  return (
    <dialog
      ref={openEditor}
      aria-label={item.place.title}
      onCancel={event => {
        event.preventDefault();
        onClose();
      }}
      className={`m-0 h-dvh max-h-none w-full max-w-none border-0 p-0 text-inherit backdrop:bg-transparent center-modal-backdrop-enter fixed inset-0 ${UI_LAYER_CLASS.routeCheckoutDialog} flex items-center justify-center bg-slate-950/35 px-4`}
    >
      <button
        type="button"
        aria-label={text.cart.stayEditCloseAria}
        tabIndex={-1}
        className="absolute inset-0 cursor-default"
        onClick={onClose}
      />
      <section className="center-modal-panel-enter relative w-full max-w-[340px] max-h-[90dvh] overflow-y-auto rounded-3xl bg-paper dark:bg-slate-900 p-4 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="truncate text-lg font-bold text-brand-900">
              {item.place.title}
            </h3>
            <p className="mt-1 text-[13px] text-slate-600 dark:text-slate-300">
              {text.cart.stayTimeDescription}
            </p>
          </div>
          <button
            type="button"
            aria-label={text.common.close}
            onClick={onClose}
            className="grid size-11 shrink-0 place-items-center text-xl text-brand-700"
          >
            <LuX />
          </button>
        </div>

        <div className="mt-5 flex items-center justify-center gap-3">
          <button
            type="button"
            aria-label={`-5${text.cart.minuteUnit}`}
            onClick={() => updateDraftMinutes(draftMinutes - 5)}
            className="flex size-11 items-center justify-center shrink-0 rounded-full bg-brand-100 dark:bg-slate-800 text-brand-700"
          >
            <LuMinus />
          </button>
          <label className="flex min-w-0 items-center justify-center gap-1 px-2 py-3">
            <input
              aria-label={text.cart.stayMinuteInputAria}
              type="number"
              min={15}
              max={360}
              step={5}
              value={draftMinutes}
              onChange={(event) => updateDraftMinutes(Number(event.target.value))}
              className="w-16 bg-transparent text-center text-2xl font-bold text-brand-900 outline-none"
            />
            <span className="text-sm font-bold text-slate-500">
              {text.cart.minuteUnit}
            </span>
          </label>
          <button
            type="button"
            aria-label={`+5${text.cart.minuteUnit}`}
            onClick={() => updateDraftMinutes(draftMinutes + 5)}
            className="flex size-11 items-center justify-center shrink-0 rounded-full bg-brand-100 dark:bg-slate-800 text-brand-700"
          >
            <LuPlus />
          </button>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-12 rounded-2xl bg-brand-100 px-4 py-3 text-sm font-bold text-brand-700 dark:bg-slate-800"
          >
            {text.common.cancel}
          </button>
          <button
            type="button"
            onClick={() => {
              onApply(item.place.id, draftMinutes);
              onClose();
            }}
            className="min-h-12 rounded-2xl bg-brand-800 px-4 py-3 text-sm font-bold text-white"
          >
            {text.cart.apply}
          </button>
        </div>
      </section>
    </dialog>
  );
}

/**
 * 경로 생성 결과의 장소를 다른 일차로 이동하거나 제거하는 시트를 표시한다.
 */
export function PlaceCartRouteItemSheet({
  item,
  currentDay,
  routePlan,
  averageStaySummary,
  onClose,
  onRemove,
  onMovePlaceToDay,
}: {
  item: PlannedRouteItem;
  currentDay: number;
  routePlan: PlannedRouteDay[];
  averageStaySummary?: PlaceStaySummaryPreview;
  onClose: () => void;
  onRemove: (placeId: string) => void;
  onMovePlaceToDay: (
    placeId: string,
    targetDayNumber: number,
    position: "first" | "last"
  ) => void;
}) {
  const text = useUiText();
  const english = useAppLanguageStore(state => state.language === "en");
  const movableDays = routePlan.filter((day) => day.day !== currentDay);
  const contentTypeLabel = localizePlaceCategoryLabel(
    item.place.contentTypeLabel,
    text
  );
  const categoryName = localizePlaceCategoryLabel(
    item.place.categoryName,
    text
  );
  const averageStayMinutesLabel =
    averageStaySummary?.averageActualStayMinutes &&
    averageStaySummary.visitCount >= MIN_PLACE_STAY_SUMMARY_VISIT_COUNT
      ? getRouteDurationText(
          averageStaySummary.averageActualStayMinutes,
          text
        )
      : null;
  const averageStayEmptyLabel =
    (averageStaySummary?.visitCount ?? 0) === 0
      ? text.placeSheet.stayEmpty
      : text.placeSheet.staySamplePending(MIN_PLACE_STAY_SUMMARY_VISIT_COUNT);

  return (
    <dialog
      ref={openEditor}
      aria-label={item.place.title}
      onCancel={event => {
        event.preventDefault();
        onClose();
      }}
      className={`m-0 h-dvh max-h-none w-full max-w-none border-0 p-0 text-inherit backdrop:bg-transparent fixed inset-0 ${UI_LAYER_CLASS.routeCheckout} flex items-end bg-slate-950/30`}
    >
      <button
        type="button"
        aria-label={text.cart.placeEditCloseAria}
        tabIndex={-1}
        className="absolute inset-0 cursor-default"
        onClick={onClose}
      />
      <section className="route-checkout-bottom-sheet-enter relative mx-auto w-full max-w-xl max-h-[85dvh] overflow-y-auto overscroll-contain rounded-t-[28px] bg-paper px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 shadow-2xl dark:border-brand-400/30 dark:bg-slate-950">
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-slate-200 dark:bg-slate-700" />
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-medium text-sm text-brand-700 dark:text-brand-200">
              {text.cart.placeEditTitle}
            </p>
            <h3 className="mt-2 truncate text-lg font-bold text-brand-900 dark:text-white">
              {item.place.title}
            </h3>
            <p className="mt-1 text-sm font-semibold text-brand-700 dark:text-brand-100">
              {contentTypeLabel}
              {item.place.categoryName !== item.place.contentTypeLabel
                ? ` · ${categoryName}`
                : ""}
            </p>
          </div>
          <button
            type="button"
            aria-label={text.common.close}
            onClick={onClose}
            className="grid size-11 shrink-0 place-items-center text-xl text-brand-700"
          >
            <LuX />
          </button>
        </div>

        <div className="mt-1">
          <p className="truncate text-xs leading-5 text-slate-500 dark:text-slate-300" title={item.place.address}>
            {item.place.address || text.cart.noAddress}
          </p>
          <div className="mt-4 grid grid-cols-3 gap-2 border-y border-brand-100 py-4">
            <div>
              <p className="flex items-center gap-1 text-xs font-semibold text-slate-500 dark:text-slate-300">
                <LuClock3 className="text-brand-600 dark:text-brand-200" />
                {text.cart.arrivalTime}
              </p>
              <p className="mt-1 text-base font-bold text-slate-900 dark:text-white">
                {formatRouteClock(item.startMinutes)}
              </p>
            </div>
            <div>
              <p className="flex items-center gap-1 text-xs font-semibold text-slate-500 dark:text-slate-300">
                <LuTimer className="text-brand-600 dark:text-brand-200" />
                {english ? "Stay" : "체류 시간"}
              </p>
              <p className="mt-1 text-base font-bold text-brand-800">
                {getRouteDurationText(item.stayMinutes, text)}
              </p>
            </div>
            <div>
              <p className="flex items-center gap-1 text-xs font-semibold text-slate-500 dark:text-slate-300">
                <LuCarFront className="text-brand-600 dark:text-brand-200" />
                {text.cart.travelTime}
              </p>
              <p className="mt-1 text-base font-bold text-slate-900 dark:text-white">
                {getRouteDurationText(item.travelMinutesFromPrevious, text)}
              </p>
            </div>
          </div>
          <div className="mt-4">
            <p className="flex items-center gap-1 text-xs font-semibold text-slate-500 dark:text-slate-300">
              <LuClock3 className="text-brand-600 dark:text-brand-200" />
              {text.cart.userAverageStay}
            </p>
            {averageStayMinutesLabel && averageStaySummary ? (
              <>
                <p className="mt-1 text-base font-bold text-slate-900 dark:text-white">
                  {text.cart.averageStayLabel(averageStayMinutesLabel)}
                </p>
                <p className="mt-1 text-xs font-semibold text-slate-500 dark:text-slate-300">
                  {text.cart.averageStayVisitBasis(averageStaySummary.visitCount)}
                </p>
              </>
            ) : (
              <p className="mt-1 text-sm font-semibold text-slate-500 dark:text-slate-400">
                {averageStayEmptyLabel}
              </p>
            )}
          </div>
        </div>

        {movableDays.length > 0 ? (
          <section className="mt-4 border-t border-brand-100 pt-4">
            <p className="text-xs font-bold text-slate-500 dark:text-slate-300">
              {text.cart.moveToAnotherDay}
            </p>
            <div className="mt-2 divide-y divide-brand-100 dark:divide-slate-700">
              {movableDays.map((day) => (
                <div
                  key={day.day}
                  className="flex items-center justify-between gap-2 py-1"
                >
                  <span className="font-medium text-sm text-brand-700 dark:text-brand-100">
                    DAY {day.day}
                  </span>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        onMovePlaceToDay(item.place.id, day.day, "first");
                        onClose();
                      }}
                      className="min-h-11 rounded-xl px-3 text-[13px] font-bold text-brand-700 active:bg-brand-100 dark:active:bg-slate-800"
                    >
                      {text.cart.moveFirst}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onMovePlaceToDay(item.place.id, day.day, "last");
                        onClose();
                      }}
                      className="min-h-11 rounded-xl px-3 text-[13px] font-bold text-brand-700 active:bg-brand-100 dark:active:bg-slate-800"
                    >
                      {text.cart.moveLast}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        ) : null}

        <button
          type="button"
          onClick={() => {
            onRemove(item.place.id);
            onClose();
          }}
          className="mt-4 flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border border-red-100 bg-red-50 px-4 py-3 text-sm font-bold text-red-600 dark:border-red-400/30 dark:bg-red-500/10 dark:text-red-200"
        >
          <LuTrash2 />
          {text.cart.removeFromRoute}
        </button>
      </section>
    </dialog>
  );
}
