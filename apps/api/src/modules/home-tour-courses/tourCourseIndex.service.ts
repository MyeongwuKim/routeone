import { GANGWON_ONLY } from "../../serviceScope.js";
import { UserFacingError } from "../../graphql/userFacingError.js";
import { FESTIVAL_AREAS } from "../notifications/festivalRegions.js";
import { findTourCourseRegions, getTourCourseSearchCircle, loadTourCourseBoundaries } from "./tourCourseRegions.js";
import { fetchOfficialTourCourses } from "./tourCourseSource.js";

const PAGE_SIZE = 50;
const MAX_CACHE_ENTRIES = 1000;
type SourcePage = Awaited<ReturnType<typeof fetchOfficialTourCourses>>;
let boundariesPromise: ReturnType<typeof loadTourCourseBoundaries> | undefined;
const inFlight = new Map<string, Promise<SourcePage>>();
const CACHE_TTL_MS = 60 * 60 * 1000;
const pageCache = new Map<string, { expiresAt: number; value: Awaited<ReturnType<typeof fetchOfficialTourCourses>> }>();

type CoursePageInput = {
  areaCode: string;
  sigunguCode?: string | null;
  sigunguCodes?: string[] | null;
  page: number;
};

/** 같은 지역·페이지의 첫 조회는 함께 기다리고, 만료된 결과가 있으면 즉시 반환하면서 한 번만 갱신한다. */
async function loadPage(areaCode: string, regionCode: string, page: number): Promise<SourcePage> {
  const key = `${areaCode}:${regionCode}:${page}`;
  const cached = pageCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.value;
  // 직전 페이지의 유효한 캐시로 소진 여부를 알 수 있으면 불필요한 요청을 생략한다.
  const previous = page > 1 ? pageCache.get(`${areaCode}:${regionCode}:${page - 1}`) : undefined;
  if (previous && previous.expiresAt > Date.now() && (page - 1) * PAGE_SIZE >= previous.value.totalCount) {
    return { courses: [], totalCount: previous.value.totalCount };
  }
  const pending = inFlight.get(key);
  if (pending) return cached?.value ?? pending;
  boundariesPromise ??= loadTourCourseBoundaries().catch((error: unknown) => {
    boundariesPromise = undefined;
    throw error;
  });
  const request = boundariesPromise.then(async (boundaries) => {
    const selected = boundaries.filter((boundary) => boundary.areaCode === areaCode &&
      (!regionCode || boundary.sigunguCode === regionCode));
    const result = await fetchOfficialTourCourses(getTourCourseSearchCircle(selected), page);
    // 원형 조회에 포함된 인접 지역은 대표 좌표를 행정 경계와 비교해 제외한다.
    const courses = result.courses.filter((course) => findTourCourseRegions(
      { ...course, areaCode: "", sigunguCode: "", adminCode: "" }, selected,
    ).length > 0);
    return { ...result, courses };
  })
    .then((value) => {
      pageCache.delete(key);
      pageCache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
      if (pageCache.size > MAX_CACHE_ENTRIES) pageCache.delete(pageCache.keys().next().value!);
      return value;
    })
    .catch((error: unknown) => {
      if (cached) {
        // 갱신 실패 후 1분 동안은 직전 성공 결과만 제공해 연속 재시도를 막는다.
        cached.expiresAt = Date.now() + 60_000;
        return cached.value;
      }
      throw error;
    })
    .finally(() => inFlight.delete(key));
  inFlight.set(key, request);
  return cached?.value ?? request;
}

/** 선택한 지역의 요청 페이지만 관광공사에서 조회한다. */
export async function getHomeTourCoursePage({ areaCode, sigunguCode, sigunguCodes, page }: CoursePageInput) {
  const regionCodes = [...new Set([...(sigunguCodes ?? []), ...(sigunguCode == null ? [] : [sigunguCode])])];
  const area = FESTIVAL_AREAS.find((candidate) => candidate.areaCode === areaCode);
  if (!area || (GANGWON_ONLY && areaCode !== "32") || regionCodes.some((code) => !area.regions.some((region) => region[1] === code))) {
    throw new UserFacingError("여행 코스 지역이 올바르지 않아요.");
  }
  if (!Number.isSafeInteger(page) || page < 1) {
    throw new UserFacingError("여행 코스 페이지가 올바르지 않아요.");
  }

  const regions = regionCodes.length ? regionCodes : [""];
  const results = await Promise.all(regions.map((regionCode) => loadPage(areaCode, regionCode, page)));
  const unique = new Map(results.flatMap(({ courses }) => courses.map((course) => [course.id, course] as const)));
  return {
    courses: [...unique.values()].map(({ id, title, image }) => ({ id, title, image })),
    totalCount: results.reduce((total, result) => total + result.totalCount, 0),
    hasNextPage: results.some((result) => page * PAGE_SIZE < result.totalCount),
  };
}
