import { useState } from "react";
import { LuChevronDown, LuTrash2, LuWalletCards } from "react-icons/lu";
import { getAlbumTitle } from "../utils/tripAlbumTitle";
import { useUiText } from "@/lib/uiText";
import {
  getRouteEndDateKey,
  getRouteStartDateKey,
  getSortedRouteDays,
  isVisitedStop,
} from "../routeDisplay";
import { getRouteCompletionPosterStats } from "../routeCompletionPoster";
import type { MyRoute, MyRouteDay } from "../types";
import MyRouteHistoryCover from "./MyRouteHistoryCover";

type AlbumProps = {
  routes: MyRoute[];
  compact: boolean;
  english: boolean;
  onSelectDay: (route: MyRoute, day: MyRouteDay, stopId?: string) => void;
  onRequestDelete: (route: MyRoute) => void;
  canEdit: (route: MyRoute) => boolean;
  createLabel: string;
  onCreate: (route: MyRoute) => void;
};

function getAlbumDate(route: MyRoute, english: boolean) {
  const start = getRouteStartDateKey(route);
  const end = getRouteEndDateKey(route);
  if (!start || !end) return null;
  const format = (key: string) => {
    const [, month, day] = key.split("-").map(Number);
    return english
      ? new Date(key + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" })
      : `${month}. ${day}`;
  };
  if (start === end) return format(start);
  const sameMonth = start.slice(0, 7) === end.slice(0, 7);
  return `${format(start)}–${sameMonth ? Number(end.slice(8)) : format(end)}`;
}

/** 사진은 방문지로 바로 연결하고, 여러 날의 여행은 제목을 펼쳐 사진 없는 날까지 선택한다. */
function AlbumEntry({
  route, compact, english, onSelectDay, onRequestDelete, canEdit, createLabel, onCreate,
}: Omit<AlbumProps, "routes"> & { route: MyRoute }) {
  const text = useUiText();
  const [expanded, setExpanded] = useState(false);
  const days = getSortedRouteDays(route);
  const multiple = days.length > 1;
  const visited = route.stops.filter(isVisitedStop).length;
  const duration = route.tripDays <= 1
    ? text.myRouteCard.dayTrip
    : text.myRouteCard.nightTrip(route.tripDays - 1, route.tripDays);
  const meta = [getAlbumDate(route, english), duration, text.myRouteCard.placeCount(visited)];

  return (
    <article className="history-album-entry">
      <MyRouteHistoryCover route={route} compact={compact} onSelect={onSelectDay} />
      <div className="mt-3.5 flex items-center justify-between gap-2">
        <button
          type="button"
          className="min-w-0 flex-1 text-left"
          disabled={!days.length}
          aria-expanded={multiple ? expanded : undefined}
          onClick={() => multiple ? setExpanded(value => !value) : onSelectDay(route, days[0])}
        >
          <span className="flex items-center gap-1 text-[21px] leading-snug font-bold tracking-[-0.04em] text-brand-900 dark:text-brand-50">
            <span className="truncate">{getAlbumTitle(route, text)}</span>
            {multiple && <LuChevronDown aria-hidden className={`size-4 shrink-0 ${expanded ? "rotate-180" : ""}`} />}
          </span>
          <span className="mt-1 block text-[13px] font-medium text-slate-600 dark:text-slate-300">
            {meta.filter(Boolean).join("  ·  ")}
          </span>
        </button>
        {route.isMine && getRouteCompletionPosterStats(route).canCreate && (
          <button
            type="button"
            onClick={() => onCreate(route)}
            className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full bg-[#ecf3ed] px-3.5 text-[13px] font-bold text-brand-800 hover:bg-brand-100 dark:bg-brand-400/15 dark:text-brand-100"
          >
            <LuWalletCards aria-hidden className="size-4" />{createLabel}
          </button>
        )}
      </div>
      {multiple && expanded && (
        <div className="mt-2 flex flex-wrap gap-2">
          {days.map(day => (
            <button
              key={day.id}
              type="button"
              className="min-h-11 rounded-full bg-brand-50 px-3 text-sm font-semibold text-brand-800 dark:bg-brand-400/15 dark:text-brand-100"
              onClick={() => onSelectDay(route, day)}
            >
              {text.dayRoute.importDay(day.dayIndex)} · {text.myRouteCard.placeCount(day.stops.filter(isVisitedStop).length)}
            </button>
          ))}
        </div>
      )}
      {canEdit(route) && (
        <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">{text.routeHistory.editWindow}</p>
      )}
      {route.isMine && !visited && (
        <button
          type="button"
          onClick={() => onRequestDelete(route)}
          className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-rose-700 dark:text-rose-200"
        >
          <LuTrash2 aria-hidden />{text.routeHistory.deleteRoute}
        </button>
      )}
    </article>
  );
}

/** 추가로 불러온 여행도 시작 월로 묶어 월 제목이 페이지 경계에서 반복되지 않게 한다. */
export default function MyRouteHistoryAlbum({ routes, ...props }: AlbumProps) {
  const text = useUiText();
  const months = new Map<string, MyRoute[]>();
  for (const route of routes) {
    const key = getRouteStartDateKey(route)?.slice(0, 7) ?? "";
    const group = months.get(key);
    if (group) group.push(route);
    else months.set(key, [route]);
  }
  const formatter = new Intl.DateTimeFormat(props.english ? "en-US" : "ko-KR", {
    year: "numeric", month: "long",
  });
  return (
    <div className={props.compact ? "space-y-5" : "space-y-8"}>
      {[...months.keys()].sort().reverse().map(key => (
        <section key={key}>
          <h2 className="mb-3.5 flex items-center gap-3 text-[15px] font-bold text-brand-800 dark:text-brand-200">
            {key ? formatter.format(new Date(key + "-01T00:00:00")) : text.myRoute.unknownDate}
            <span className="h-px flex-1 bg-brand-900/10 dark:bg-white/15" />
          </h2>
          <div className={props.compact ? "space-y-5" : "space-y-8"}>
            {months.get(key)?.map(route => <AlbumEntry key={route.id} route={route} {...props} />)}
          </div>
        </section>
      ))}
    </div>
  );
}
