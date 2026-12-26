import type { QueryClient, QueryKey } from "@tanstack/react-query";
import { fetchTourAttractions, type TouristConcentrationPoint } from "@/lib/visitKoreaTourApi";
import type { HomeAttractionQueryData } from "./homeAttractionModel";

type Sources = {
  serviceKey: string;
  areaCode: string;
  sigunguCode: string;
  categories: () => Promise<Record<string, string>>;
  trends: () => Promise<TouristConcentrationPoint[]>;
};

/** 같은 지역·날짜·언어에서 성공한 요청은 잠시 재사용하고 실패한 요청만 한 번 더 시도한다. */
export async function loadHomeAttractionSources(client: QueryClient, key: QueryKey, sources: Sources) {
  const previous = client.getQueryData<HomeAttractionQueryData>(key);
  const failedTypes = new Set<string>();
  let incomplete = false;
  async function load<T>(part: string, request: () => Promise<T>, fallback: T): Promise<T> {
    try {
      return await client.fetchQuery({
        queryKey: ["map-source", ...key, part],
        queryFn: request,
        staleTime: 5 * 60_000,
        gcTime: 5 * 60_000,
        retry: 1,
        retryDelay: 750,
      });
    } catch {
      incomplete = true;
      return fallback;
    }
  }

  const [lclsNameByCode, attractions, concentrationPoints] = await Promise.all([
    load("categories", sources.categories, previous?.lclsNameByCode ?? {}),
    fetchTourAttractions(sources.serviceKey, {
      areaCode: sources.areaCode,
      sigunguCode: sources.sigunguCode || undefined,
      contentTypeIds: ["12", "39"],
      loadPage: async (type, page, request) => {
        const result = await load(`${type}-${page}`, request, null);
        if (result) return result;
        failedTypes.add(type);
        return { items: [], totalCount: 0 };
      },
    }),
    load("trends", sources.trends, []),
  ]);

  // 이전 스냅샷에는 페이지 구분이 없다. 실패한 분류에서 이번에 받지 못한 장소만 보충한다.
  if (previous && failedTypes.size) {
    const seen = new Set(attractions.map(item => `${item.contentTypeId}:${item.id}`));
    for (const item of previous.sourceAttractions) {
      if (failedTypes.has(item.contentTypeId) && !seen.has(`${item.contentTypeId}:${item.id}`)) {
        attractions.push(item);
      }
    }
  }
  return { lclsNameByCode, attractions, concentrationPoints, incomplete };
}
