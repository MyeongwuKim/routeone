/** 시간순으로 방문지와 이동 구간을 표시하고, 추천 장소는 실제로 추가될 위치에 끼워 넣는다. */
import { useLayoutEffect, useRef, type ReactNode } from "react";
import { LuCarFront, LuChevronRight, LuPencil, LuPlus, LuTimer } from "react-icons/lu";
import { useAppLanguageStore } from "@/stores/appLanguageStore";
import { RouteStopImage } from "./RouteStopImage";
import { localizePlaceCategoryLabel, useUiText } from "@/lib/uiText";
import {
  formatRouteClock, getAverageStaySummaryLabel, getRouteDurationText,
  type PlaceStaySummaryPreview,
} from "../../models/routeDayCardModel";
import type { PlannedRouteDay, PlannedRouteItem, RouteInsertRequest } from "../../models/routePlanTypes";

type Props = {
  day: PlannedRouteDay;
  placeStaySummaryByPlaceId: Map<string, PlaceStaySummaryPreview>;
  onRequestStayMinutesEdit: (item: PlannedRouteItem) => void;
  onSelectItem: (item: PlannedRouteItem) => void;
  onRequestInsertPlace: (request: RouteInsertRequest) => void;
  suggestion?: { index: number; card: ReactNode };
};

function point(item: PlannedRouteItem) {
  const { title, address, lat, lng } = item.place;
  return { title, subtitle: address, lat, lng };
}

export function RouteDayTimeline({
  day, placeStaySummaryByPlaceId, onRequestStayMinutesEdit, onSelectItem,
  onRequestInsertPlace, suggestion,
}: Props) {
  const text = useUiText();
  const english = useAppLanguageStore(state => state.language === "en");
  const list = useRef<HTMLOListElement>(null);
  const previous = useRef(new Map<string, number>());
  // 같은 장소가 이동한 거리만큼만 애니메이션을 적용해 스크롤 위치를 유지한다.
  const order = JSON.stringify(day.items.map(item => item.id));
  useLayoutEffect(() => {
    const rows = Array.from(list.current?.querySelectorAll<HTMLElement>("[data-stop-id]") ?? []);
    const top = list.current?.getBoundingClientRect().top ?? 0;
    const positions = new Map(rows.map(row => [row.dataset.stopId!, row.getBoundingClientRect().top - top]));
    if (previous.current.size && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      for (const row of rows) {
        const id = row.dataset.stopId!;
        const from = previous.current.get(id);
        const shift = from === undefined ? 8 : from - positions.get(id)!;
        if (shift && Math.abs(shift) < 360) row.animate?.([
          { transform: `translateY(${shift}px)`, opacity: from === undefined ? 0 : 1 },
          { transform: "translateY(0)", opacity: 1 },
        ], { duration: 180, easing: "ease-out" });
      }
    }
    previous.current = positions;
  }, [order, suggestion?.index]);

  const card = suggestion && (
    <div className="relative py-3 min-[370px]:pl-[82px]">
      {suggestion.index < day.items.length && (suggestion.index > 0 || day.startLocation) && (
        <span aria-hidden className="absolute inset-y-0 left-[57px] hidden border-l border-dashed border-brand-300 min-[370px]:block" />
      )}
      {suggestion.card}
    </div>
  );
  return (
    <ol ref={list} className="relative">
      {day.items.map((item, index) => {
        const from = index ? point(day.items[index - 1]) : day.startLocation && {
          ...day.startLocation, title: text.cart.startLocationLabel, subtitle: text.dayRoute.start,
        };
        const average = getAverageStaySummaryLabel(placeStaySummaryByPlaceId.get(item.place.id), text);
        return (
          <li key={item.id} className="relative">
            {suggestion?.index === index && card}
            {from && (
              <div className="relative flex min-h-11 items-center gap-1.5 pl-[78px] text-[13px] tabular-nums text-slate-600 dark:text-slate-300">
                <span aria-hidden className="absolute inset-y-0 left-[57px] border-l border-dashed border-brand-300" />
                <LuCarFront aria-hidden size={16} /><span>{text.cart.travelTime} {getRouteDurationText(item.travelMinutesFromPrevious, text)}</span>
                <button type="button" aria-label={`${text.cart.addSegmentAria} · ${from.title} → ${item.place.title}`}
                  className="ml-auto grid size-11 place-items-center text-brand-700"
                  onClick={() => onRequestInsertPlace({day: day.day, insertIndex: index, from, to: point(item)})}>
                  <LuPlus className="size-7 rounded-full bg-brand-100 p-1.5 dark:bg-slate-800" />
                </button>
              </div>
            )}
            <div data-stop-id={item.id} className="grid grid-cols-[46px_24px_minmax(0,1fr)] items-center">
              <time className={`text-sm font-bold tabular-nums ${item.isOverSchedule ? "text-amber-800 dark:text-amber-300" : "text-brand-800"}`}>
                {formatRouteClock(item.startMinutes)}
              </time>
              <div className="relative grid h-full place-items-center">
                <span aria-hidden className={`absolute left-[11px] border-l border-brand-200 ${from ? "top-0" : "top-1/2"} ${index === day.items.length - 1 ? "bottom-1/2" : "bottom-0"}`} />
                <span className="relative grid size-6 place-items-center rounded-full bg-brand-800 text-xs font-bold text-white">{index+1}</span>
              </div>
              <div className="ml-2 flex min-w-0 items-center gap-2 min-[370px]:ml-3 min-[370px]:gap-3">
                <button type="button" aria-label={`${text.cart.placeEditTitle} · ${item.place.title}`} onClick={() => onSelectItem(item)}>
                  <RouteStopImage place={item.place} />
                </button>
                <div className="min-w-0 flex-1">
                  <button type="button" className="flex min-h-11 w-full items-center justify-between gap-1 text-left text-[16px] leading-5 font-bold break-keep text-brand-900"
                    onClick={() => onSelectItem(item)}>
                    <span className="min-w-0">
                      <span className="block truncate text-xs font-medium text-slate-500 dark:text-slate-300">
                        {localizePlaceCategoryLabel(item.place.contentTypeLabel, text)}
                      </span>
                      <span className="line-clamp-2 [overflow-wrap:anywhere]">{item.place.title}</span>
                    </span>
                    <LuChevronRight aria-hidden className="shrink-0 text-sm text-brand-500" />
                  </button>
                  <button type="button" className="flex min-h-11 items-center gap-1 text-left text-[13px] font-semibold tabular-nums text-brand-700"
                    aria-label={`${item.place.title} · ${text.cart.stayMinuteInputAria} · ${item.stayMinutes}`}
                    onClick={() => onRequestStayMinutesEdit(item)}>
                    <LuTimer aria-hidden size={15} />
                    {english ? "Stay" : "체류"} {item.stayMinutes}{text.cart.minuteUnit}
                    <LuPencil aria-hidden size={12} />
                  </button>
                  {average && <p className="text-xs text-slate-500 dark:text-slate-300">{average}</p>}
                </div>
              </div>
            </div>
          </li>
        );
      })}
      {suggestion?.index === day.items.length && <li>{card}</li>}
    </ol>
  );
}
