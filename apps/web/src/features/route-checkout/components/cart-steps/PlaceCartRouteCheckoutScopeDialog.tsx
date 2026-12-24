import { useEffect, useRef } from "react";
import { LuCheck, LuX } from "react-icons/lu";
import type { UiText } from "@/lib/uiText";
import type { PlannedRouteDay } from "../../models/routePlanTypes";

type CheckoutDayOption = {
  id: string;
  label: string;
  summary: string;
  day: PlannedRouteDay;
};

type PlaceCartRouteCheckoutScopeDialogProps = {

  text: UiText;

  dayOptions: CheckoutDayOption[];

  routePlanLength: number;
  /** 전체 경로에 포함된 장소 수 */
  placeCount: number;
  /** 담기에 포함할 DAY ID 집합 */
  selectedDayIdSet: ReadonlySet<string>;
  /** 선택한 DAY들로 구성될 일정의 DAY 수 */
  selectedRoutePlanLength: number;
  /** 선택한 DAY들에 포함된 장소 수 */
  selectedPlaceCount: number;

  isAllSelected: boolean;

  currentDayOptionId: string | null;

  onClose: () => void;

  onToggleDay: (dayId: string) => void;

  onToggleAll: () => void;

  onConfirm: () => void;
};

function PlaceCartRouteCheckoutScopeDialog({
  text,
  dayOptions,
  routePlanLength,
  placeCount,
  selectedDayIdSet,
  selectedRoutePlanLength,
  selectedPlaceCount,
  isAllSelected,
  currentDayOptionId,
  onClose,
  onToggleDay,
  onToggleAll,
  onConfirm,
}: PlaceCartRouteCheckoutScopeDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  const labels = text.dayRoute;
  const row = "flex min-h-14 w-full items-center justify-between gap-4 border-b border-brand-700/10 py-3 text-left font-semibold dark:border-white/10";
  const check = (selected: boolean) => (
    <span aria-hidden className={`grid size-5 shrink-0 place-items-center rounded-full ${
      selected ? "bg-brand-800 text-white dark:bg-brand-200 dark:text-brand-900" : "border border-slate-400"
    }`}>
      {selected && <LuCheck className="text-sm" />}
    </span>
  );

  return (
    <dialog
      ref={ref}
      aria-label={labels.checkoutScopeAria}
      onCancel={onClose}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}
      className="route-checkout-bottom-sheet-enter fixed inset-x-0 bottom-0 top-auto mx-auto my-0 max-h-[90dvh] w-full max-w-lg rounded-t-3xl bg-paper p-0 text-brand-900 backdrop:bg-slate-950/40 dark:bg-[#102925] dark:text-brand-100"
    >
      <section className="app-safe-area-footer flex max-h-[90dvh] flex-col px-5 pb-5 pt-3">
        <div className="flex shrink-0 items-center justify-between">
          <h2 className="text-xl font-bold tracking-tight">{labels.checkoutScopeTitle}</h2>
          <button type="button" aria-label={labels.checkoutScopeCloseAria} onClick={onClose}
            className="-mr-2 grid size-11 place-items-center text-xl">
            <LuX aria-hidden />
          </button>
        </div>
        <div className="min-h-0 overflow-y-auto overscroll-contain">
          {dayOptions.length > 1 && (
            <button type="button" className={row} aria-pressed={isAllSelected} onClick={onToggleAll}>
              <span>{labels.importAll}
                <span className="sr-only">{labels.daySchedule(routePlanLength)} · {labels.placeCount(placeCount)}</span>
              </span>
              {check(isAllSelected)}
            </button>
          )}
          {dayOptions.map(option => {
            const selected = selectedDayIdSet.has(option.id);
            return (
              <button key={option.id} type="button" className={row} aria-pressed={selected}
                onClick={() => onToggleDay(option.id)}>
                <span className="min-w-0">
                  {labels.importDay(option.day.day)}
                  {option.id === currentDayOptionId && <span className="sr-only">{labels.currentViewingDaySr}</span>}
                  <span className="mt-1 block break-words text-sm font-normal leading-5 text-slate-600 dark:text-slate-300">
                    {option.day.items.map(item => item.place.title).join(" → ") || option.summary}
                  </span>
                </span>
                {check(selected)}
              </button>
            );
          })}
        </div>
        <p className="my-4 shrink-0 text-sm text-slate-600 dark:text-slate-300">{labels.importHint}</p>
        <button type="button" onClick={onConfirm} disabled={!selectedPlaceCount || !selectedRoutePlanLength}
          className="min-h-12 shrink-0 rounded-2xl bg-brand-800 font-semibold text-white disabled:opacity-40 dark:bg-brand-200 dark:text-brand-900">
          {selectedPlaceCount ? labels.addPlacesSummary(selectedPlaceCount) : labels.importEmpty}
        </button>
      </section>
    </dialog>
  );
}

export default PlaceCartRouteCheckoutScopeDialog;
