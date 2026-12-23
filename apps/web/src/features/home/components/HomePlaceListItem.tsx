import { useState } from "react";
import { LuCheck, LuImage, LuPlus } from "react-icons/lu";
import { localizePlaceCategoryLabel, useUiText } from "@/lib/uiText";
import type { HomePlaceListItemModel } from "../homePlaceListModel";
import type { HomePlaceListText } from "../homePlaceListText";
import type { HomeSearchResult } from "../homeSearchResults";

/** 장소 사진·이름은 상세 열기로, 담기 버튼은 목록을 유지하는 선택·취소로 연결한다. */
export default function HomePlaceListItem({
  item,
  text,
  onOpen,
  onToggle,
  resultIndex,
  inserting,
}: {
  item: HomePlaceListItemModel;
  resultIndex?: number;
  inserting?: boolean;
  text: HomePlaceListText;
  onOpen: (result: HomeSearchResult) => void;
  onToggle: (item: HomePlaceListItemModel) => void;
}) {
  const ui = useUiText();
  const [loadedPhoto, setLoadedPhoto] = useState<string>();
  const [failedPhoto, setFailedPhoto] = useState<string>();
  const { result, place, isSaved } = item;

  return (
    <li
      className={`flex items-center gap-2 border-b border-brand-900/10 py-3 last:border-0 dark:border-white/10 ${resultIndex !== undefined ? "place-search-result-enter" : ""}`}
      style={
        resultIndex !== undefined
          ? { animationDelay: Math.min(resultIndex, 8) * 28 + "ms" }
          : undefined
      }
    >
      <button
        type="button"
        aria-label={text.details(place.title)}
        onClick={() => onOpen(result)}
        className="flex min-w-0 flex-1 items-center gap-3 rounded-xl text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
      >
        <span className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-brand-100/70 text-xl dark:bg-brand-900/30">
          {result.thumbnailUrl && result.thumbnailUrl !== failedPhoto ? (
            <img
              key={result.thumbnailUrl}
              src={result.thumbnailUrl}
              decoding="async"
              onLoad={() => setLoadedPhoto(result.thumbnailUrl)}
              onError={() => setFailedPhoto(result.thumbnailUrl || undefined)}
              alt=""
              loading="lazy"
              className={`size-full object-cover motion-safe:transition-opacity motion-safe:duration-300 ${loadedPhoto === result.thumbnailUrl ? "opacity-100" : "opacity-0"}`}
            />
          ) : (
            <LuImage aria-hidden className="text-lg text-brand-600/70 dark:text-brand-200" />
          )}
        </span>
        <span className="min-w-0">
          <span className="line-clamp-2 break-words text-[15px] font-bold leading-5 text-brand-900 dark:text-slate-50">
            {place.title}
          </span>
          <span className="mt-1 block text-xs font-medium text-brand-700 dark:text-brand-200">
            {localizePlaceCategoryLabel(place.contentTypeLabel, ui)}
            {result.distanceLabel ? ` · ${result.distanceLabel}` : ""}
            {result.attraction.isTodayFestival
              ? " · " + ui.search.todayFestival
              : result.rank
                ? " · " + ui.search.concentrationRank(result.rank)
                : null}
          </span>
          <span className="mt-1 block truncate text-[13px] text-slate-600 dark:text-slate-400">
            {place.address}
          </span>
        </span>
      </button>
      <button
        type="button"
        aria-label={
          inserting
            ? `${place.title} · ${isSaved ? text.added : ui.cart.routeBreak.add}`
            : text.toggle(place.title)
        }
        disabled={inserting && isSaved}
        aria-pressed={isSaved}
        onClick={() => onToggle(item)}
        className="inline-flex min-h-11 min-w-[5.5rem] shrink-0 items-center justify-center gap-1 rounded-2xl bg-brand-100 px-2 text-sm font-semibold text-brand-800 motion-safe:transition-colors aria-pressed:bg-brand-800 aria-pressed:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 dark:bg-brand-400/15 dark:text-brand-100 dark:aria-pressed:bg-brand-800 dark:aria-pressed:text-white"
      >
        {isSaved ? (
          <LuCheck aria-hidden strokeWidth={3} className="text-base motion-safe:animate-[placeCartAddIconPop_360ms_ease-out]" />
        ) : (
          <LuPlus aria-hidden className="text-base" />
        )}
        {isSaved ? text.added : inserting ? ui.cart.routeBreak.add : text.add}
      </button>
    </li>
  );
}
