/** 날짜별 식사 충돌과 영업 정보를 확인하고 사용자가 고른 후보만 편집 초안에 넣는다. */
import { LuCoffee, LuPlus, LuRefreshCw, LuTimer, LuUtensils } from "react-icons/lu";
import { useAppLanguageStore } from "@/stores/appLanguageStore";
import { useState, type ReactNode } from "react";
import { useQueries } from "@tanstack/react-query";
import { getRoutePlaceCategory } from "@/lib/placeCategory";
import { useUiText } from "@/lib/uiText";
import type { MapSheetPlace } from "@/types/place";
import { hoursQuery, useRouteBreakPlaces } from "../../hooks/useRouteBreakPlaces";
import { useRouteCheckout } from "../../hooks/useRouteCheckout";
import { formatRouteClock } from "../../models/routeDayCardModel";
import type { PlannedRouteDay, RouteInsertRequest, TravelTempo } from "../../models/routePlanTypes";
import { findBreaks, type BreakKind, type BreakSlot } from "../../utils/routeBreaks";
import { mealConflicts } from "../../utils/routeDrivingReview";
import { routeOpening } from "../../utils/routeOpening";

type Props = {
  day: PlannedRouteDay;
  hidden: boolean;
  candidates: MapSheetPlace[];
  excluded: string[];
  onInsert: (request: RouteInsertRequest, place: MapSheetPlace) => void;
  onSearch: (request: RouteInsertRequest) => void;
};

const link = "inline-flex items-center gap-1 min-h-11 px-1 text-[13px] font-semibold text-brand-700 dark:text-brand-200";

function useCheckedPlaces(batch: ReturnType<typeof useRouteBreakPlaces>["places"], date: string) {
  const hours = useQueries({ queries: batch.map(({ place }) => hoursQuery(place)) });
  const options = batch.map((option, i) => ({
    ...option,
    status: routeOpening({ ...option.place, ...hours[i].data }, date, option.arrival, option.arrival + option.stay),
  })).filter((option) => option.status !== "closed")
    .sort((a, b) => Number(b.status === "open") - Number(a.status === "open"));
  return { options, pending: hours.some((query) => query.isLoading) };
}

function Suggestion({ slot, day, candidates, excluded, tempo, end, onInsert, onSkip, onSearch }: Props & {
  slot: BreakSlot; tempo: TravelTempo; end: number; onSkip: () => void;
}) {
  const text = useUiText().cart.routeBreak;
  const english = useAppLanguageStore(state => state.language === "en");
  const [index, setIndex] = useState(0);
  const { places, nearby } = useRouteBreakPlaces(slot, day, tempo, candidates, excluded);
  const [offset, setOffset] = useState(0);
  const batch = places.slice(offset, offset + 3);
  const first = useCheckedPlaces(batch, day.date);
  // 첫 세 곳이 모두 닫혀 있으면 다음 후보도 살핀다. 한 번에 조회하는 수는 세 곳으로 제한한다.
  const fallback = !first.pending && first.options.length === 0 && !nearby.isLoading;
  const next = useCheckedPlaces(fallback ? places.slice(offset + 3, offset + 6) : [], day.date);
  const { options, pending: checking } = fallback ? next : first;
  const advance = offset + (fallback ? 6 : 3);
  const hasMore = places.length > advance;
  const current = options[index] ?? options[0];
  const pending = nearby.isLoading || checking;
  const showNext = () => {
    if (index + 1 < options.length) setIndex(index + 1);
    else {
      setIndex(0);
      setOffset(hasMore ? advance : 0);
    }
  };
  const point = (place: MapSheetPlace) => ({
    title: place.title, subtitle: place.address, lat: place.lat, lng: place.lng,
  });
  const request: RouteInsertRequest = {
    day: day.day, insertIndex: slot.index,
    from: point(slot.before?.place ?? slot.anchor), to: point(slot.after?.place ?? slot.anchor),
  };
  const add = () => current && onInsert(request, current.place);
  return (
    <div className="rounded-2xl bg-brand-100/70 px-4 pb-3 pt-1 [overflow-wrap:anywhere] text-brand-800 dark:bg-slate-800 dark:text-brand-100">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-2 text-[13px] font-bold">
          {slot.kind === "cafe" ? <LuCoffee aria-hidden size={18} /> : <LuUtensils aria-hidden size={18} />}
          {text[slot.kind]}
        </span>
        <button className={link + " shrink-0"} type="button" onClick={onSkip}>{text.skip}</button>
      </div>
      {pending ? <p role="status" className="pb-3 text-xs">{text.loading}</p> : current ? (
        <>
          <div aria-live="polite" aria-atomic="true">
            <div key={current.place.id} data-route-break-place>
              <p className="text-base font-bold">{current.place.title}</p>
              <p className="mt-1 text-[13px] leading-5 text-slate-600 dark:text-slate-300">
                {english ? "From " : ""}{slot.anchor.title}{english ? "" : "에서"} {(current.distance / 1000).toFixed(1)} km
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold tabular-nums">
                <span>{text.estimated} {formatRouteClock(current.arrival)}</span>
                <span className="inline-flex items-center gap-1">
                  <LuTimer aria-hidden size={14} />{english ? "Stay" : "체류"} {current.stay}{text.minute}
                </span>
                <span>{english ? "New finish" : "추가 시 종료"} {formatRouteClock(day.items[day.items.length - 1].endMinutes + current.delay)}</span>
              </div>
              {current.status === "unknown" && <p className="mt-1 text-xs leading-5">{text.hours}</p>}
              {day.items[day.items.length - 1].endMinutes + current.delay > end &&
                <p className="text-xs leading-5 text-amber-800 dark:text-amber-300">{text.overflow}</p>}
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button type="button" className="inline-flex min-h-12 flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-2xl bg-brand-800 px-3 text-sm font-bold text-white dark:ring-1 dark:ring-brand-400" onClick={add}>
              <LuPlus aria-hidden size={16} />{text.add}
            </button>
            {(options.length > 1 || hasMore || offset > 0) && <button type="button" className={link} onClick={showNext}><LuRefreshCw />{text.another}</button>}
          </div>
        </>
      ) : (
        <div className="text-xs">{text.empty} <button type="button" className={link} onClick={() => onSearch(request)}>{text.search}</button>
          {(hasMore || offset > 0) &&
            <button type="button" className={link} onClick={showNext}><LuRefreshCw />{text.another}</button>}
          {nearby.isError && <button type="button" className={link} onClick={() => void nearby.refetch()}>{text.retry}</button>}
        </div>
      )}
    </div>
  );
}

export function RouteBreakPanel({ children, ...props }: Props & {
  children: (suggestion?: { index: number; card: ReactNode }) => ReactNode;
}) {
  const english = useAppLanguageStore(state => state.language === "en");
  const { day } = props;
  const text = useUiText().cart.routeBreak;
  const { tempo, dailyStartMinutes, scheduleEndMinutes } = useRouteCheckout();
  const [skipped, setSkipped] = useState<BreakKind[]>([]);
  const dining = day.items.filter((item) => getRoutePlaceCategory(item.place) !== "tourist");
  const hours = useQueries({ queries: dining.map((item) => hoursQuery(item.place)) });
  if (!tempo || props.hidden) return children();
  const slots = findBreaks(day, dailyStartMinutes, scheduleEndMinutes, tempo);
  const slot = slots.find((item) => !skipped.includes(item.kind));
  const suggestion = slot && {
    index: slot.index,
    card: <Suggestion key={slot.kind + slot.index + slot.anchor.id} {...props} slot={slot} tempo={tempo}
      end={scheduleEndMinutes} onSkip={() => setSkipped([...skipped, slot.kind])} />,
  };
  const conflicts = mealConflicts(day);
  return (
    <>
      {children(suggestion)}
      {slots.some(item => skipped.includes(item.kind)) && (
        <button type="button" className={link} onClick={() => setSkipped([])}>
          <LuRefreshCw /> {english ? "Show skipped suggestions" : "건너뛴 추천 다시 보기"}
        </button>
      )}
      {conflicts.length > 0 && <p className="mt-3 text-xs leading-5 text-amber-800 dark:text-amber-300">
        {conflicts.map((item) => formatRouteClock(item.startMinutes) + " " + item.place.title).join(", ")} · {text.adjust}
      </p>}
      {dining.map((item, i) => {
        const status = routeOpening({ ...item.place, ...hours[i].data }, day.date, item.startMinutes, item.endMinutes);
        if (hours[i].isLoading || status === "open") return null;
        return <p key={item.id} className="mt-2 text-xs leading-5 text-amber-800 dark:text-amber-300">
          {item.place.title} · {status === "closed" ? text.closed : text.hours}
        </p>;
      })}

    </>
  );
}
