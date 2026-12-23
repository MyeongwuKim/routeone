/** 일정과 순서 편집에서 같은 장소 사진을 쓰고 이미지가 없거나 깨지면 유형별 아이콘을 표시한다. */
import { useState } from "react";
import { LuCoffee, LuMapPin, LuUtensils } from "react-icons/lu";
import { getRoutePlaceCategory } from "@/lib/placeCategory";
import type { MapSheetPlace } from "@/types/place";

export function RouteStopImage({ place, thumbnail, compact }: { place: MapSheetPlace; thumbnail?: string; compact?: boolean }) {
  const [failed, setFailed] = useState<string>();
  const photo = thumbnail || place.images?.find(Boolean);
  const category = getRoutePlaceCategory(place);
  const Icon = category === "food" ? LuUtensils : category === "cafe" ? LuCoffee : LuMapPin;
  const size = compact ? "h-[54px] w-14 max-[360px]:w-11" : "size-14 min-[370px]:size-[68px]";
  return (
    <span className={`grid shrink-0 place-items-center overflow-hidden rounded-2xl bg-brand-100 text-2xl text-brand-700 dark:bg-slate-800 ${size}`}>
      {photo && failed !== photo ? (
        <img
          key={photo}
          draggable={false}
          className="size-full object-cover"
          src={photo}
          loading="lazy"
          decoding="async"
          alt=""
          onLoad={event => event.currentTarget.classList.add("photo-loaded")}
          onError={() => setFailed(photo)}
        />
      ) : <Icon aria-hidden />}
    </span>
  );
}
