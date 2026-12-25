import { getServiceArea, isServiceAreaId, SERVICE_REGION_LIST, type ServiceAreaId } from "@/data/serviceAreas";
import type { HomeTourCoursesQuery } from "@/generated/graphql";
import type { AppLanguage } from "@/stores/appLanguageStore";

/** 홈 추천에서 시·도의 모든 시·군·구를 조회하는 값. */
export const ALL_HOME_REGIONS = "all";

/** 공유 루트에서 홈의 추천 결과로 바로 이동하는 앵커. */
export const HOME_RECOMMENDATIONS_ANCHOR = "recommendations";

export type HomeSelection = {
  areaId: ServiceAreaId;
  /** 선택한 관광공사 시·군·구 코드. 빈 배열은 시·도 전체다. */
  regionCodes: string[];
};

export type HomeTourCourse = HomeTourCoursesQuery["homeTourCourses"]["courses"][number] & {
  sourcePage?: number;
  district?: string;
  scenery?: number[];
};

/** 목록에서 방문지를 조회하지 않고 코스 제목으로 풍경을 분류한다. */
export function courseScenery(names: string) {
  return [/바다|해변|해수욕장|항구|해안|동해|등대|해돋이|물회|서핑/, /숲|산림|자연휴양|목장|산책로|수목원|국립공원|설악산|오대산|고원|등산/, /강변|호수|호반|계곡|폭포|소양강|경포호|강물|한강|동강|한탄강/]
    .flatMap((pattern, index) => pattern.test(names) ? [index + 1] : []);
}

const ENGLISH_COURSE_UNITS: Record<string, string> = {
  킬로미터: "km",
  미터: "m",
  "㎞": "km",
  시간: "hr",
  분: "min",
  초: "sec",
};

/** 영어 모드에서는 숫자 뒤에 붙은 단위를 변환한다. 문장에 남은 한국어는 번역 요청에서 처리한다. */
export function formatTourCourseMeasurement(value: string, language: AppLanguage) {
  if (language === "ko") return value;

  return value
    .replace(/^약\s*(?=\d)/u, "About ")
    .replaceAll(/(\d)\s*(킬로미터|미터|㎞|시간|분|초)\s*/gu, (_, digit: string, unit: string) => {
      return digit + " " + ENGLISH_COURSE_UNITS[unit] + " ";
    })
    .trim();
}

const COURSE_WINDOW_SIZE = 8;

export type CourseCursor = number | { page: number; offset: number };
type CoursePage = HomeTourCoursesQuery["homeTourCourses"];

/** 원본 목록을 여덟 개씩 표시한다. 행정 경계 필터로 비어 있는 페이지는 건너뛴다. */
export async function loadAvailableHomeCoursePage(
  cursor: CourseCursor,
  loadPage: (page: number) => Promise<CoursePage>,
  signal: AbortSignal,
) {
  let page = typeof cursor === "number" ? cursor : cursor.page;
  let offset = typeof cursor === "number" ? 0 : cursor.offset;
  while (true) {
    signal.throwIfAborted();
    const source = await loadPage(page);
    signal.throwIfAborted();
    const courses = source.courses.slice(offset, offset + COURSE_WINDOW_SIZE);
    const end = offset + courses.length;
    if (courses.length || !source.hasNextPage) {
      const nextPage = end < source.courses.length
        ? { page, offset: end }
        : source.hasNextPage ? page + 1 : undefined;
      return { courses: courses.map(course => ({ ...course, sourcePage: page })), nextPage };
    }
    page++;
    offset = 0;
  }
}

/** 기존 단일 region과 여러 region 값에서 조회 범위를 복원하고, 같은 조합은 지역 순서로 정규화한다. */
export function readHomeSelection(params: URLSearchParams): HomeSelection | null {
  const areaId = params.get("area");
  if (!isServiceAreaId(areaId)) return null;
  const requestedCodes = new Set(params.getAll("region").filter((code) => code && code !== ALL_HOME_REGIONS));
  const regionCodes = getServiceArea(areaId).regions.map(({ sigunguCode }) => sigunguCode)
    .filter((code) => requestedCodes.has(code));
  if (regionCodes.length !== requestedCodes.size) return null;
  return { areaId, regionCodes };
}

/** 추천 홈과 지도 복귀 링크에 같은 시·도 및 시·군·구 선택을 남긴다. */
export function createHomeSelectionParams({ areaId, regionCodes }: HomeSelection) {
  const params = new URLSearchParams({ area: areaId });
  for (const code of regionCodes.length ? regionCodes : [ALL_HOME_REGIONS]) {
    params.append("region", code);
  }
  return params;
}

/** 법정동 코드 또는 관광공사 시·도와 시·군·구 코드 쌍으로 등록 지역을 찾는다. */
export function findTourCourseRegion({ adminCode, areaCode, sigunguCode }: { adminCode: string; areaCode: string; sigunguCode: string }) {
  return SERVICE_REGION_LIST.find(({ region }) => region.adminCode === adminCode) ??
    SERVICE_REGION_LIST.find(({ area, region }) => area.tourAreaCode === areaCode && region.sigunguCode === sigunguCode);
}
