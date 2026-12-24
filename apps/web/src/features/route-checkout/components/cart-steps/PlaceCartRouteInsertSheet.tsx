/**
 * 추천 일정의 두 지점 사이에 넣을 장소 후보를 검색어·카테고리로 좁히고 우회 거리 기준으로 정렬한다.
 * 이미 일정에 포함된 장소는 제외하며 영어 화면에서는 후보 제목·주소를 번역한 뒤 선택 결과를 삽입 요청과 함께 전달한다.
 */
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { LuCoffee, LuMapPin, LuSearch, LuUtensils, LuX } from "react-icons/lu";
import { AppLoadingCard } from "@/components/feedback/AppLoadingOverlay";
import SelectablePillButton from "@/components/inputs/SelectablePillButton";
import { calculateDistanceMeters } from "@/lib/gangwonBoundaryUtils";
import {
  getRoutePlaceCategory,
  type RoutePlaceCategory,
} from "@/lib/placeCategory";
import { localizeTourPlaces } from "@/lib/placeLocalization";
import { hasDuplicatePlace } from "@/lib/placeDuplicate";
import { localizePlaceCategoryLabel, useUiText } from "@/lib/uiText";
import { useAppLanguageStore } from "@/stores/appLanguageStore";
import type { MapSheetPlace } from "@/types/place";
import type { RouteInsertRequest } from "../../models/routePlanTypes";

type InsertFilter = "all" | RoutePlaceCategory;

type PlaceCartRouteInsertSheetProps = {

  request: RouteInsertRequest;

  candidatePlaces: MapSheetPlace[];

  excludedPlaceKeys: string[];

  onClose: () => void;

  onSelectPlace: (place: MapSheetPlace, request: RouteInsertRequest) => void;

  onRequestSearchPlace: () => void;
};

const FILTERS: Array<{ key: InsertFilter }> = [
  { key: "all" },
  { key: "tourist" },
  { key: "food" },
  { key: "cafe" },
];

type InsertCandidateLocalizationSource = {
  id: string;
  contentTypeId: string;
  title: string;
  address: string;
};

function getFilterIcon(filter: InsertFilter) {
  if (filter === "food") {
    return <LuUtensils />;
  }

  if (filter === "cafe") {
    return <LuCoffee />;
  }

  return <LuMapPin />;
}

function calculateDistanceKm(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number }
) {
  return calculateDistanceMeters(from, to) / 1000;
}

function formatDistance(distanceKm: number) {
  if (distanceKm >= 10) {
    return `${Math.round(distanceKm)}km`;
  }

  return `${distanceKm.toFixed(1)}km`;
}

function getSegmentFitScore(place: MapSheetPlace, request: RouteInsertRequest) {
  const fromDistance = calculateDistanceKm(request.from, place);
  const toDistance = calculateDistanceKm(place, request.to);
  const directDistance = calculateDistanceKm(request.from, request.to);
  const detourDistance = Math.max(0, fromDistance + toDistance - directDistance);

  return {
    fromDistance,
    toDistance,
    detourDistance,
    score: detourDistance * 1.4 + Math.min(fromDistance, toDistance) * 0.25,
  };
}

function getCandidateLocalizationSources(candidatePlaces: MapSheetPlace[]) {
  const sourceByContentId = new Map<string, InsertCandidateLocalizationSource>();

  candidatePlaces.forEach((place) => {
    const contentId = place.contentId.trim();
    const contentTypeId = place.contentTypeId.trim();
    const title = place.title.trim();

    if (!contentId || !contentTypeId || !title || sourceByContentId.has(contentId)) {
      return;
    }

    sourceByContentId.set(contentId, {
      id: contentId,
      contentTypeId,
      title,
      address: place.address.trim(),
    });
  });

  return [...sourceByContentId.values()];
}

function getCandidateLocalizationKey(
  sources: InsertCandidateLocalizationSource[]
) {
  return sources
    .map(
      (source) =>
        `${source.id}:${source.contentTypeId}:${source.title}:${source.address}`
    )
    .join("|");
}

function localizeCandidatePlaces(
  candidatePlaces: MapSheetPlace[],
  localizedSources: InsertCandidateLocalizationSource[]
) {
  if (localizedSources.length === 0) {
    return candidatePlaces;
  }

  const localizedByContentId = new Map(
    localizedSources.map((source) => [source.id, source])
  );

  return candidatePlaces.map((place) => {
    const localized = localizedByContentId.get(place.contentId);

    if (!localized) {
      return place;
    }

    const title = localized.title || place.title;
    const address = localized.address || place.address;

    if (title === place.title && address === place.address) {
      return place;
    }

    return {
      ...place,
      title,
      address,
      touristTrendName:
        place.touristTrendName === place.title ? title : place.touristTrendName,
    };
  });
}

function PlaceCartRouteInsertSheet({
  request,
  candidatePlaces,
  excludedPlaceKeys,
  onClose,
  onSelectPlace,
  onRequestSearchPlace,
}: PlaceCartRouteInsertSheetProps) {
  const text = useUiText();
  const appLanguage = useAppLanguageStore((state) => state.language);
  const [activeFilter, setActiveFilter] = useState<InsertFilter>("all");
  const [keyword, setKeyword] = useState("");
  const excludedKeySet = useMemo(
    () => new Set(excludedPlaceKeys),
    [excludedPlaceKeys]
  );
  const keywordText = keyword.trim().toLowerCase();
  const localizationSources = useMemo(
    () => getCandidateLocalizationSources(candidatePlaces),
    [candidatePlaces]
  );
  const localizationKey = useMemo(
    () => getCandidateLocalizationKey(localizationSources),
    [localizationSources]
  );
  const localizationQuery = useQuery({
    queryKey: ["route-insert-candidate-localizations", appLanguage, localizationKey],
    enabled: appLanguage === "en" && localizationSources.length > 0,
    queryFn: () =>
      localizeTourPlaces(localizationSources, appLanguage, {
        retryUncached: true,
        retryAttempts: 3,
        waitForFresh: true,
      }),
  });
  const displayCandidatePlaces = useMemo(
    () =>
      appLanguage === "en"
        ? localizeCandidatePlaces(candidatePlaces, localizationQuery.data ?? [])
        : candidatePlaces,
    [appLanguage, candidatePlaces, localizationQuery.data]
  );
  const recommendedPlaces = useMemo(
    () =>
      displayCandidatePlaces
        .filter((place) => !hasDuplicatePlace(place, excludedKeySet))
        .filter((place) => {
          if (activeFilter === "all") {
            return true;
          }

          return getRoutePlaceCategory(place) === activeFilter;
        })
        .filter((place) => {
          if (!keywordText) {
            return true;
          }

          return `${place.title} ${place.address} ${place.contentTypeLabel} ${place.categoryName}`
            .toLowerCase()
            .includes(keywordText);
        })
        .map((place) => ({
          place,
          fit: getSegmentFitScore(place, request),
        }))
        .sort((a, b) => a.fit.score - b.fit.score)
        .slice(0, 8),
    [activeFilter, displayCandidatePlaces, excludedKeySet, keywordText, request]
  );

  return (
    <div className="fixed inset-0 z-[2600] flex items-end bg-slate-950/30">
      <button
        type="button"
        aria-label={text.cart.insertSheetCloseAria}
        className="absolute inset-0 cursor-default"
        onClick={onClose}
      />
      <section className="route-checkout-bottom-sheet-enter relative mx-auto flex max-w-xl h-[min(72dvh,780px)] max-h-[calc(100dvh-1rem)] w-full flex-col overflow-hidden rounded-t-[28px] bg-paper px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 shadow-2xl dark:bg-slate-950">
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-slate-200 dark:bg-brand-400/25" />
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="font-medium text-sm text-brand-700 dark:text-brand-200">
              {text.cart.insertSheetTitle}
            </p>
            <div className="mt-2 flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
              <span className="min-w-0 truncate">{request.from.title}</span>
              <span className="text-brand-500 dark:text-brand-200">→</span>
              <span className="min-w-0 truncate">{request.to.title}</span>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-300">
              {text.cart.insertSheetDescription}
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

        <div className="mt-4 flex h-12 shrink-0 items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50/90 px-3 dark:border-brand-400/25 dark:bg-slate-950/40">
          <LuSearch className="shrink-0 text-slate-500 dark:text-slate-300" />
          <input
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            placeholder={text.cart.insertSearchPlaceholder}
            className="min-w-0 flex-1 bg-transparent text-base font-medium text-slate-800 outline-none placeholder:text-slate-400 dark:text-slate-100 dark:placeholder:text-slate-500"
          />
        </div>

        <div className="scrollbar-hide mt-3 flex shrink-0 gap-2 overflow-x-auto">
          {FILTERS.map((filter) => {
            const isActive = activeFilter === filter.key;

            return (
              <SelectablePillButton
                key={filter.key}
                selected={isActive}
                icon={getFilterIcon(filter.key)}
                selectedClassName="border-brand-500 bg-brand-100 text-brand-700 dark:border-brand-300 dark:bg-brand-400/15 dark:text-brand-100"
                idleClassName="border-transparent bg-transparent text-slate-600 dark:border-transparent dark:text-slate-200"
                onClick={() => setActiveFilter(filter.key)}
              >
                {text.search.filters[filter.key]}
              </SelectablePillButton>
            );
          })}
        </div>

        <div className="mt-4 min-h-0 flex-1 divide-y divide-brand-100 overflow-y-auto overscroll-contain dark:divide-slate-700 pb-2 pr-1">
          {recommendedPlaces.length > 0 ? (
            recommendedPlaces.map(({ place, fit }) => (
              <button
                key={place.id}
                type="button"
                onClick={() => onSelectPlace(place, request)}
                className="flex w-full items-center gap-3 py-3 text-left active:bg-brand-100 dark:active:bg-slate-800"
              >
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-100 text-lg text-brand-700 dark:bg-brand-400/15">
                  {getFilterIcon(getRoutePlaceCategory(place))}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] font-bold text-brand-900 dark:text-white">
                    {place.title}
                  </p>
                  <p className="mt-0.5 truncate text-xs font-semibold text-brand-700 dark:text-brand-200">
                    {localizePlaceCategoryLabel(place.contentTypeLabel, text)}
                    {place.categoryName !== place.contentTypeLabel
                      ? ` · ${localizePlaceCategoryLabel(place.categoryName, text)}`
                      : ""}
                  </p>
                  <p className="mt-1 truncate text-xs text-slate-500 dark:text-slate-400">
                    {place.address}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-xs font-bold text-brand-700 dark:text-brand-200">
                    +{formatDistance(fit.detourDistance)}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-300">
                    {text.cart.detour}
                  </p>
                </div>
              </button>
            ))
          ) : (
            <AppLoadingCard
              title={text.cart.insertEmptyTitle}
              description={text.cart.insertEmptyDescription}
              animation="empty"
              emptyIcon={LuMapPin}
              compact
            />
          )}
        </div>

        <button
          type="button"
          onClick={onRequestSearchPlace}
          className="mt-2 min-h-12 w-full shrink-0 rounded-2xl bg-brand-800 px-4 py-3 text-sm font-bold text-white"
        >
          {text.cart.searchDirectly}
        </button>
      </section>
    </div>
  );
}

export default PlaceCartRouteInsertSheet;
