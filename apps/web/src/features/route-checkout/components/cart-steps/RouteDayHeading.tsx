/** 방문지에서 확인되는 지역명과 날짜별 소요 시간을 표시한다. 드래그 중에는 임시 순서를 기준으로 계산한다. */
import { LuCarFront, LuClock3, LuMapPin } from "react-icons/lu";
import { resolveServiceRegion } from "@/data/serviceAreas";
import { useAppLanguageStore } from "@/stores/appLanguageStore";
import { useUiText } from "@/lib/uiText";
import { formatRouteClock, formatRouteDayDate, getRouteDurationText } from "../../models/routeDayCardModel";
import type { PlannedRouteDay } from "../../models/routePlanTypes";

function Coastline() {
  return (
    <svg aria-hidden viewBox="0 0 160 114" fill="none" className="pointer-events-none absolute right-0 top-0 w-[31%] max-w-28 dark:opacity-70">
      <circle cx="94" cy="38" r="16" fill="#edc89d" />
      <path fill="#d5e3d8" d="M0 76Q26 73 46 60T82 57Q101 62 114 48T160 27V79H0Z" />
      <path fill="#94b4a3" d="M37 78L79 66L98 68Q125 49 160 55V79Z" />
      <path fill="#446e5b" d="M82 79Q118 70 127 64L160 60V79Z" />
      <path stroke="#47735e" d="M56 30q5-1 8 3 1-5 7-6M39 39q4-1 6 2 2-4 5-4M8 79h152M57 85h39m7 0h21m-48 5h33m12-1h39M87 96h11m6 0h26m5 4h25M144 45v26m-6-7 6-15 7 15-7-2zM128 54v14m-4-5 4-10 5 10z" />
    </svg>
  );
}

export function RouteDayHeading({ day, start, multiple, preview }: {
  day: PlannedRouteDay; start: number; multiple: boolean; preview: boolean;
}) {
  const text = useUiText();
  const english = useAppLanguageStore(state => state.language === "en");
  const labels = [...new Set(day.items.map(({place}) =>
    resolveServiceRegion(`${place.areaCode}:${place.signguCode}`, place.signguCode)?.region.label
  ).filter(Boolean))];
  const title = !english && labels.length && labels.length <= 2
    ? labels.join(" · ") + " 여행" : text.cart.resultTitle;
  const drive = day.items.reduce((total, item) => total + item.travelMinutesFromPrevious, 0);
  const finish = day.items[day.items.length - 1]?.endMinutes;
  return (
    <header className="relative isolate px-4 pt-4 pb-5 min-[370px]:px-5">
      <Coastline />
      <div className="relative w-[68%]">
        <p className="text-[13px] font-semibold text-brand-600">
          {multiple && `DAY ${day.day} · `}{formatRouteDayDate(day.date)}
        </p>
        <h3 className="mt-2 text-[25px] leading-tight font-bold tracking-tight break-keep text-brand-900">{title}</h3>
      </div>
      {finish !== undefined && (
        <div className="relative mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] font-medium tabular-nums text-brand-800">
          <span className="inline-flex items-center gap-1"><LuClock3 size={16} />{formatRouteClock(start)} – {formatRouteClock(finish)}</span>
          <span className="inline-flex items-center gap-1"><LuMapPin size={16} />{text.cart.placeCount(day.items.length)}</span>
          <span className="inline-flex items-center gap-1"><LuCarFront size={16} />{text.cart.travelTime} {preview && "≈ "}{getRouteDurationText(drive, text)}</span>
        </div>
      )}
    </header>
  );
}
