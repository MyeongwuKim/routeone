import { useState } from "react";
import { useUiText } from "@/lib/uiText";
import { resolveRoutePosterPhotoSource } from "../routeCompletionPoster";
import { LuImages } from "react-icons/lu";
import { getSelectableRouteDay, isVisitedStop } from "../routeDisplay";
import type { MyRoute, MyRouteDay } from "../types";
import { getHistoryCoverPhotos } from "./historyCoverPhotos";

type Props = {
  route: MyRoute;
  compact: boolean;
  onSelect: (route: MyRoute, day: MyRouteDay, stopId?: string) => void;
};

/** 사진을 누르면 해당 방문지로 이동한다. 읽지 못한 사진은 다음 후보로 대체한다. */
export default function MyRouteHistoryCover({ route, compact, onSelect }: Props) {
  const text = useUiText();
  const [failed, setFailed] = useState<Set<string>>(() => new Set());
  const photos = getHistoryCoverPhotos(route, failed);

  const size = compact ? "aspect-[2.6]" : "aspect-[1.74]";

  if (!photos.length) {
    const day = getSelectableRouteDay(route);
    return (
      <button
        type="button"
        data-history-cover="landscape"
        disabled={!day}
        onClick={() => day && onSelect(route, day)}
        aria-label={text.routeHistory.themeJournal}
        className={`relative block w-full overflow-hidden rounded-[17px] bg-[#eee8d5] dark:bg-[#183c35] ${size}`}
      >
        <svg viewBox="0 0 240 80" preserveAspectRatio="none"
          aria-hidden className="absolute inset-0 size-full">
          <circle cx="175" cy="27" r="16" fill="#dc955d" />
          <path d="M0 80Q50 64 98 27T240 70V80Z" fill="#97aa8b" />
          <path d="M40 80Q90 44 122 51T200 29T240 18V80Z" fill="#47725e" />
          <path d="M110 80Q143 55 173 59T240 39V80Z" fill="#103f34" />
        </svg>
      </button>
    );
  }

  // 축소하거나 표지 세 장을 초과해도 배지에는 중복과 로딩 실패를 뺀 전체 수를 표시한다.
  const urls = new Set<string>();
  for (const day of route.days) {
    for (const stop of day.stops) {
      const url = stop.verificationPhotoUrl?.trim();
      if (url && isVisitedStop(stop) && !failed.has(url)) urls.add(url);
    }
  }
  const visible = compact ? photos.slice(0, 1) : photos;
  return (
    <div data-history-cover="photos"
      className={`relative grid w-full grid-rows-2 gap-[3px] overflow-hidden rounded-[17px] ${size} ${
        visible.length === 1 ? "grid-cols-1" : "grid-cols-[1.87fr_1fr]"
      }`}>
      {visible.map(({ url, day, stopId, title }, index) => (
        <button
          key={stopId}
          type="button"
          aria-label={`${text.routeHistory.themeJournal} · DAY ${day.dayIndex} · ${title}`}
          onClick={() => onSelect(route, day, stopId)}
          className={`relative min-w-0 overflow-hidden bg-brand-900 text-left text-white focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-white ${
            index === 0 || visible.length === 2 ? "row-span-2" : ""
          }`}
        >
          <img
            src={resolveRoutePosterPhotoSource(url)}
            alt=""
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setFailed(previous => new Set(previous).add(url))}
            className="absolute inset-0 h-full w-full object-cover"
          />
        </button>
      ))}
      <span className="pointer-events-none absolute right-2 bottom-2 flex items-center gap-1 rounded-full bg-[#0b201c]/70 px-2 py-1 text-xs font-semibold text-white">
        <LuImages aria-hidden className="text-sm" />{urls.size}
      </span>
    </div>
  );
}
