/** 공유 경로 목록에서 태그·지역·장소 후보를 중복 없이 만들고 AND 조건으로 일치하는 경로만 반환한다. */
import {
  getDisplayPlaceOptions,
  getDisplayRegionNames,
  getDisplayShareTags,
  type SharedRoute,
  type SharedRouteFilterCandidate,
  type SharedRoutePlaceFilterOption,
} from "./sharedRouteCardModel";
import {
  getServiceArea,
  resolveServiceRegion,
  type ServiceArea,
  type ServiceAreaId,
  type ServiceRegion,
} from "@/data/serviceAreas";
import type { HomeSelection } from "@/features/home/recommendations/homeRecommendations";
import {
  cacheTourCategoryLocalizationMap,
  localizeTourPlaces,
  readCachedTourCategoryLocalizationMap,
} from "@/lib/placeLocalization";
import {
  CAFE_LCLS_CODE,
  getPlaceCategoryLabel,
} from "@/lib/placeCategory";
import {
  fetchTourFestivals,
  fetchLclsSystemNameMap,
  fetchTourAttractions,
  type GangwonAttraction,
} from "@/lib/visitKoreaTourApi";
import {
  localizePlaceCategoryLabel,
  type UiText,
} from "@/lib/uiText";
import type { AppLanguage } from "@/stores/appLanguageStore";

const TOUR_API_SERVICE_KEY = import.meta.env.VITE_VISITKOREA_SERVICE_KEY;

export type SharedRouteFilters = {
  /** 4는 4일 이상을 한 번에 찾는 조건이다. */
  duration?: 1 | 2 | 3 | 4;

  tags: string[];
  regions: string[];
  places: SharedRoutePlaceFilterOption[];
};

export type SharedRouteFilterOptions = {
  /** 공유 경로 필터에서 선택할 수 있는 태그 목록 */
  tags: string[];

  placeRegions: Array<{
    region: string;
    categories: Array<{
      category: string;
      places: string[];
    }>;
  }>;
};

export const EMPTY_SHARED_ROUTE_FILTERS: SharedRouteFilters = {
  tags: [],
  regions: [],
  places: [],
};

export const SHARED_ROUTE_FILTER_PLACE_SOURCE_ENABLED = Boolean(
  TOUR_API_SERVICE_KEY
);

const PLACE_CATEGORY_ORDER = [
  "관광지",
  "카페",
  "음식점",
  "축제",
  "문화시설",
  "레포츠",
  "쇼핑",
  "기타",
] as const;

function getPlaceCategorySortRank(category: string) {
  const matchedIndex = PLACE_CATEGORY_ORDER.findIndex((orderedCategory) =>
    category.includes(orderedCategory)
  );

  return matchedIndex === -1 ? PLACE_CATEGORY_ORDER.length : matchedIndex;
}

/** 필터의 지역명을 지정된 시·도에서 찾고, 시·도가 없으면 전국에서 이름이 유일한 지역만 반환한다. */
export function resolveSharedRouteFilterRegion(regionLabel: string, areaId?: ServiceAreaId): {
  serviceArea: ServiceArea;
  region: ServiceRegion;
} | null {
  if (!areaId) {
    // 전체 지역에서는 시·군·구 이름만으로 한 곳을 확인할 수 있을 때 조회한다.
    const match = resolveServiceRegion(regionLabel);
    return match ? { serviceArea: match.area, region: match.region } : null;
  }

  const serviceArea = getServiceArea(areaId);
  const region = serviceArea.regions.find(
    (candidate) => candidate.label === regionLabel
  );
  return region ? { serviceArea, region } : null;
}

/** 추천 홈이 조회할 한 시·도를 정하고, 그 안에서 선택된 시·군·구를 모두 넘긴다. */
export function getSharedRouteRecommendationSelection(areaId: ServiceAreaId, regionLabels: readonly string[]): HomeSelection {
  const matches = regionLabels.flatMap((label) => {
    const match = resolveSharedRouteFilterRegion(label, areaId) ?? resolveSharedRouteFilterRegion(label);
    return match ? [match] : [];
  });
  const firstAreaId = matches[0]?.serviceArea.id;
  const recommendationAreaId = firstAreaId && matches.every(({ serviceArea }) => serviceArea.id === firstAreaId)
    ? firstAreaId : areaId;
  return {
    areaId: recommendationAreaId,
    regionCodes: matches
      .filter(({ serviceArea }) => serviceArea.id === recommendationAreaId)
      .map(({ region }) => region.sigunguCode),
  };
}

function getAttractionCategoryName(
  attraction: GangwonAttraction,
  lclsNameByCode: Record<string, string>
) {
  return (
    lclsNameByCode[attraction.lclsSystm3] ||
    lclsNameByCode[attraction.lclsSystm2] ||
    lclsNameByCode[attraction.lclsSystm1] ||
    getPlaceCategoryLabel(attraction)
  );
}

function shouldHideFilterAttraction(
  attraction: GangwonAttraction,
  lclsNameByCode: Record<string, string>
) {
  const categoryText = [
    lclsNameByCode[attraction.lclsSystm1] || "",
    lclsNameByCode[attraction.lclsSystm2] || "",
    lclsNameByCode[attraction.lclsSystm3] || "",
  ].join(" ");
  const targetText = `${attraction.title} ${categoryText}`;

  return /화장실|공중.?화장실|주차장|공영주차장|parking|교회|성당|대성당|사찰|절|암자|성지|성지순례|cathedral|church|temple/i.test(
    targetText
  );
}

function dedupeAttractionsByPlace(attractions: GangwonAttraction[]) {
  const unique = new Map<string, GangwonAttraction>();

  attractions.forEach((attraction) => {
    const key = `${attraction.title.trim().toLowerCase()}|${attraction.address
      .trim()
      .toLowerCase()}`;

    if (!unique.has(key)) {
      unique.set(key, attraction);
    }
  });

  return [...unique.values()];
}

function createFilterPlaceOptionFromAttraction(
  attraction: GangwonAttraction,
  region: string,
  lclsNameByCode: Record<string, string>
): SharedRoutePlaceFilterOption {
  const categoryName = getAttractionCategoryName(attraction, lclsNameByCode);

  return {
    name: attraction.title,
    region,
    category: getPlaceCategoryLabel(attraction, categoryName),
  };
}

function groupPlaceOptionsByCategory(
  placeOptions: SharedRoutePlaceFilterOption[]
) {
  const placeOptionsByCategory = new Map<string, Set<string>>();

  placeOptions.forEach((placeOption) => {
    const places =
      placeOptionsByCategory.get(placeOption.category) ?? new Set<string>();

    places.add(placeOption.name);
    placeOptionsByCategory.set(placeOption.category, places);
  });

  return Array.from(placeOptionsByCategory.entries())
    .sort(
      ([leftCategory], [rightCategory]) =>
        getPlaceCategorySortRank(leftCategory) -
          getPlaceCategorySortRank(rightCategory) ||
        leftCategory.localeCompare(rightCategory, "ko")
    )
    .map(([category, places]) => ({
      category,
      places: Array.from(places).sort((left, right) =>
        left.localeCompare(right, "ko")
      ),
    }));
}

export function mergePlaceCategories(
  ...categoryGroups: Array<
    SharedRouteFilterOptions["placeRegions"][number]["categories"]
  >
) {
  const mergedPlaceOptionsByCategory = new Map<string, Set<string>>();

  categoryGroups.flat().forEach(({ category, places }) => {
    const mergedPlaces =
      mergedPlaceOptionsByCategory.get(category) ?? new Set<string>();

    places.forEach((place) => mergedPlaces.add(place));
    mergedPlaceOptionsByCategory.set(category, mergedPlaces);
  });

  return Array.from(mergedPlaceOptionsByCategory.entries())
    .sort(
      ([leftCategory], [rightCategory]) =>
        getPlaceCategorySortRank(leftCategory) -
          getPlaceCategorySortRank(rightCategory) ||
        leftCategory.localeCompare(rightCategory, "ko")
    )
    .map(([category, places]) => ({
      category,
      places: Array.from(places).sort((left, right) =>
        left.localeCompare(right, "ko")
      ),
    }));
}

export async function fetchRegionFilterPlaceCategories(
  region: string,
  language: AppLanguage,
  areaId?: ServiceAreaId
) {
  const serviceRegion = resolveSharedRouteFilterRegion(region, areaId);

  if (!TOUR_API_SERVICE_KEY || !serviceRegion) {
    return [];
  }

  const { serviceArea, region: matchedRegion } = serviceRegion;

  const lclsNameByCode = await fetchLclsSystemNameMap(
    TOUR_API_SERVICE_KEY,
    language
  )
    .then((codeNameMap) => {
      void cacheTourCategoryLocalizationMap(codeNameMap, language);
      return codeNameMap;
    })
    .catch(async (error) => {
      const cachedCodeNameMap =
        await readCachedTourCategoryLocalizationMap(language);

      if (Object.keys(cachedCodeNameMap).length > 0) {
        return cachedCodeNameMap;
      }

      throw error;
    });
  lclsNameByCode[CAFE_LCLS_CODE] =
    lclsNameByCode[CAFE_LCLS_CODE] || (language === "en" ? "Cafe" : "카페");
  void cacheTourCategoryLocalizationMap(lclsNameByCode, language);

  const [attractions, festivals] = await Promise.all([
    fetchTourAttractions(
      TOUR_API_SERVICE_KEY,
      {
        areaCode: serviceArea.tourAreaCode,
        sigunguCode: matchedRegion.sigunguCode,
        contentTypeIds: ["12", "39"],
      },
      "ko"
    ),
    serviceArea.hasFestivalSource
      ? fetchTourFestivals(
          TOUR_API_SERVICE_KEY,
          {
            areaCode: serviceArea.tourAreaCode,
            sigunguCode: matchedRegion.sigunguCode,
            lookAheadDays: 90,
          },
          "ko"
        ).catch(() => [] as GangwonAttraction[])
      : Promise.resolve([] as GangwonAttraction[]),
  ]);

  const filteredAttractions = dedupeAttractionsByPlace([
    ...attractions,
    ...festivals,
  ]).filter(
    (attraction) => !shouldHideFilterAttraction(attraction, lclsNameByCode)
  );
  const displayAttractions = await localizeTourPlaces(
    filteredAttractions,
    language,
    { waitForFresh: true }
  );

  return groupPlaceOptionsByCategory(
    displayAttractions.map((attraction) =>
      createFilterPlaceOptionFromAttraction(
        attraction,
        region,
        lclsNameByCode
      )
    )
  );
}

export function getFilterLabel(
  filter: SharedRouteFilterCandidate,
  text: UiText
) {
  if (filter.type === "tag") {
    return text.sharedRoute.filterTagLabel(filter.value);
  }

  if (filter.type === "region") {
    return text.sharedRoute.filterRegionLabel(
      getLocalizedRegionName(filter.value, text)
    );
  }

  return text.sharedRoute.filterPlaceLabel(filter.value);
}

export function getLocalizedRegionName(regionName: string, text: UiText) {
  return text.labels.regions[regionName] ?? regionName;
}

export function getLocalizedPlaceCategory(category: string, text: UiText) {
  return localizePlaceCategoryLabel(category, text);
}

function isSamePlaceFilter(
  left: Pick<SharedRoutePlaceFilterOption, "name" | "region">,
  right: Pick<SharedRoutePlaceFilterOption, "name" | "region">
) {
  return left.name === right.name && left.region === right.region;
}

export function hasFilterCandidate(
  filters: SharedRouteFilters,
  filter: SharedRouteFilterCandidate
) {
  if (filter.type === "tag") {
    return filters.tags.includes(filter.value);
  }

  if (filter.type === "region") {
    return filters.regions.includes(filter.value);
  }

  return filters.places.some((place) =>
    isSamePlaceFilter(place, {
      name: filter.value,
      region: filter.region,
    })
  );
}

export function addFilterCandidate(
  filters: SharedRouteFilters,
  filter: SharedRouteFilterCandidate
): SharedRouteFilters {
  if (hasFilterCandidate(filters, filter)) {
    return filters;
  }

  if (filter.type === "tag") {
    return { ...filters, tags: [...filters.tags, filter.value] };
  }

  if (filter.type === "region") {
    return { ...filters, regions: [...filters.regions, filter.value] };
  }

  return {
    ...filters,
    regions: filters.regions.includes(filter.region)
      ? filters.regions
      : [...filters.regions, filter.region],
    places: [
      ...filters.places,
      { name: filter.value, region: filter.region, category: "기타" },
    ],
  };
}

export function removeFilterCandidate(
  filters: SharedRouteFilters,
  filter: SharedRouteFilterCandidate
): SharedRouteFilters {
  if (filter.type === "tag") {
    return {
      ...filters,
      tags: filters.tags.filter((tag) => tag !== filter.value),
    };
  }

  if (filter.type === "region") {
    return {
      ...filters,
      regions: filters.regions.filter((region) => region !== filter.value),
      places: filters.places.filter((place) => place.region !== filter.value),
    };
  }

  return {
    ...filters,
    places: filters.places.filter(
      (place) =>
        !isSamePlaceFilter(place, {
          name: filter.value,
          region: filter.region,
        })
    ),
  };
}

export function toggleFilterCandidate(
  filters: SharedRouteFilters,
  filter: SharedRouteFilterCandidate
): SharedRouteFilters {
  return hasFilterCandidate(filters, filter)
    ? removeFilterCandidate(filters, filter)
    : addFilterCandidate(filters, filter);
}

export function getActiveFilterCount(filters: SharedRouteFilters) {
  return filters.tags.length + filters.regions.length + filters.places.length + Number(Boolean(filters.duration));
}

export function routeMatchesFilters(
  route: SharedRoute,
  filters: SharedRouteFilters,
  text: UiText
) {
  if (getActiveFilterCount(filters) === 0) {
    return true;
  }

  if (filters.duration && Math.min(route.tripDays, 4) !== filters.duration) return false;

  const routeTags = getDisplayShareTags(route, text);
  const routeRegions = getDisplayRegionNames(route);
  const routePlaces = getDisplayPlaceOptions(route, text);
  const matchesRegions =
    filters.regions.length === 0 ||
    filters.regions.some((region) => routeRegions.includes(region));
  const matchesTags =
    filters.tags.length === 0 ||
    filters.tags.every((tag) => routeTags.includes(tag));
  const matchesPlaces =
    filters.places.length === 0 ||
    filters.places.some((selectedPlace) =>
      routePlaces.some((routePlace) =>
        isSamePlaceFilter(routePlace, selectedPlace)
      )
    );

  return matchesTags && matchesRegions && matchesPlaces;
}

export function getSharedRouteFilterOptions(
  routes: SharedRoute[],
  text: UiText,
  regionOrder: readonly string[] = []
): SharedRouteFilterOptions {
  const tagOptions = new Set<string>();
  const placeOptionsByRegion = new Map<string, Map<string, Set<string>>>();

  routes.forEach((route) => {
    getDisplayShareTags(route, text).forEach((tag) => tagOptions.add(tag));
    getDisplayPlaceOptions(route, text).forEach((place) => {
      const categoryOptionsByRegion =
        placeOptionsByRegion.get(place.region) ?? new Map<string, Set<string>>();
      const categoryPlaces =
        categoryOptionsByRegion.get(place.category) ?? new Set<string>();

      categoryPlaces.add(place.name);
      categoryOptionsByRegion.set(place.category, categoryPlaces);
      placeOptionsByRegion.set(place.region, categoryOptionsByRegion);
    });
  });

  const placeRegionNames = Array.from(placeOptionsByRegion.keys());
  const orderedRegionNames = [
    ...regionOrder,
    ...placeRegionNames.filter((region) => !regionOrder.includes(region)),
  ];

  return {
    tags: Array.from(tagOptions).sort((left, right) =>
      left.localeCompare(right, "ko")
    ),
    placeRegions: orderedRegionNames.map((region) => {
      const categories =
        placeOptionsByRegion.get(region) ?? new Map<string, Set<string>>();

      return {
        region,
        categories: Array.from(categories.entries())
          .sort(
            ([leftCategory], [rightCategory]) =>
              getPlaceCategorySortRank(leftCategory) -
                getPlaceCategorySortRank(rightCategory) ||
              leftCategory.localeCompare(rightCategory, "ko")
          )
          .map(([category, places]) => ({
            category,
            places: Array.from(places).sort((left, right) =>
              left.localeCompare(right, "ko")
            ),
          })),
      };
    }),
  };
}
