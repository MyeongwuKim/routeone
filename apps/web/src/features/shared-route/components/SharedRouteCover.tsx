/** 방문 순서대로 중복과 로드 실패 사진을 제외하고, 사진 수 버튼으로 한 장씩 넘긴다. */
import { LuImages } from "react-icons/lu";
import { useAppLanguageStore } from "@/stores/appLanguageStore";
import { useState } from "react";
import { isSkippedStop } from "@/features/my-route/routeDisplay";
import { getTourPhoto, type SharedRoute } from "../sharedRouteCardModel";

export default function SharedRouteCover({ route }: { route: SharedRoute }) {
  const [failed, setFailed] = useState<string[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const language = useAppLanguageStore(state => state.language);
  const photos = new Map<string, string>();
  for (const stop of route.stops ?? []) {
    if (isSkippedStop(stop)) continue;
    const url = getTourPhoto(stop.place.imageUrl);
    if (url && !failed.includes(url) && !photos.has(url)) {
      photos.set(url, stop.place.title ?? "");
    }
  }
  const urls = [...photos.keys()];
  const count = urls.length;
  if (!count) return null;

  const index = selected ? Math.max(0, urls.indexOf(selected)) : 0;
  const url = urls[index];
  const badge = (
    <span className="flex h-6 items-center gap-1 rounded-full bg-black/60 px-2 text-xs font-semibold text-white">
      <LuImages aria-hidden size={14} />
      {index ? `${index + 1}/${count}` : count}
    </span>
  );

  return (
    <div className="relative mb-3.5 aspect-[1.76] max-h-96 w-full overflow-hidden rounded-[17px] bg-brand-50 dark:bg-brand-900">
      <img
        key={url}
        src={url}
        alt={photos.get(url)}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailed(previous => [...previous, url])}
        onLoad={event => event.currentTarget.classList.add("photo-loaded")}
        className="size-full object-cover"
      />
      {count > 1 ? (
        <button
          type="button"
          className="absolute bottom-0 left-0 z-10 flex min-h-12 items-center px-3"
          aria-label={language === "en" ? `Next photo, ${index + 1} of ${count}` : `다음 사진, 총 ${count}장 중 ${index + 1}번째`}
          onClick={() => setSelected(urls[(index + 1) % count])}
        >
          {badge}
        </button>
      ) : (
        <span className="absolute bottom-3 left-3">{badge}</span>
      )}
    </div>
  );
}
