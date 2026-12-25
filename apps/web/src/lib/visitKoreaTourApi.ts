
import { GANGWON_ONLY, resolveServiceRegion } from "@/data/serviceAreas";
import { resolveTourCourseStops } from "./tourCourseStopOverrides";
import type { AppLanguage } from "@/stores/appLanguageStore";
import {
  applyTourCategoryEnglishOverrides,
} from "@/lib/tourCategoryEnglishOverrides";
import {
  GANGWON_AREA_CODE,
  GANGWON_REGIONS,
  GANGWON_REGION_LABELS,
  GANGWON_SIGUNGU_CODE_BY_LABEL,
} from "@/data/gangwonRegions";
import {
  getDefaultTourContentTypeIds,
  getTourContentTypeId,
  isTourContentTypeId,
  localizeTourContentTypeId,
} from "@/lib/tourContentType";

const TOUR_TATS_CONCENTRATION_BASE_URL =
  "/tour-api/B551011/TatsCnctrRateService/tatsCnctrRatedList";
const TOUR_RELATED_TOURIST_KEYWORD_BASE_URL =
  "/tour-api/B551011/TarRlteTarService1/searchKeyword1";

const TOUR_SERVICE_NAME_BY_LANGUAGE: Record<AppLanguage, string> = {
  ko: "KorService2",
  en: "EngService2",
};

function getTourApiUrl(language: AppLanguage, operation: string) {
  return `/tour-api/B551011/${TOUR_SERVICE_NAME_BY_LANGUAGE[language]}/${operation}`;
}

type TourApiItem = {
  title?: string;
  mapx?: string;
  mapy?: string;
  addr1?: string;
  contentid?: string;
  contenttypeid?: string;
  areacode?: string;
  lclsSystm1?: string;
  lclsSystm2?: string;
  lclsSystm3?: string;
  firstimage?: string;
  firstimage2?: string;
  eventstartdate?: string;
  eventenddate?: string;
  eventStartDate?: string;
  eventEndDate?: string;
  sigungucode?: string;
  lDongRegnCd?: string;
  lDongSignguCd?: string;
  overview?: string;
  originimgurl?: string;
  smallimageurl?: string;
};

type TourApiResponse<TItem = TourApiItem> = {
  response?: {
    header?: {
      resultCode?: string;
      resultMsg?: string;
    };
    body?: {
      totalCount?: string | number;
      items?: {
        item?: TItem[] | TItem;
      };
    };
  };
};

type TourCourseStopItem = {
  subnum?: string;
  subname?: string;
  subcontentid?: string;
  subdetailimg?: string;
  subdetailoverview?: string;
};

type TourCourseIntroItem = {
  contentid?: string;
  distance?: string;
  taketime?: string;
  theme?: string;
};

type TourCourseStopPlace = {
  attraction: GangwonAttraction;
  areaCode: string;
  sigunguCode: string;
  adminCode: string;
};

type LclsSystemItem = {
  lclsSystm1Cd?: string;
  lclsSystm1Nm?: string;
  lclsSystm2Cd?: string;
  lclsSystm2Nm?: string;
  lclsSystm3Cd?: string;
  lclsSystm3Nm?: string;
};

type LclsSystemResponse = {
  response?: {
    header?: {
      resultCode?: string;
      resultMsg?: string;
    };
    body?: {
      items?: {
        item?: LclsSystemItem[] | LclsSystemItem;
      };
    };
  };
};

export type GangwonAttraction = {
  id: string;
  title: string;
  address: string;
  lat: number;
  lng: number;
  contentTypeId: string;
  lclsSystm1: string;
  lclsSystm2: string;
  lclsSystm3: string;
  firstImage: string;
  secondImage: string;
  eventStartDate: string;
  eventEndDate: string;
  isTodayFestival: boolean;
  tourApiSigunguCode: string;
};

/** 동반 조건과 편의시설을 분리해 시설 유무가 입장 허용으로 해석되지 않게 한다. */
export type TourVisitNote = {
  kind: "pets" | "petRules" | "stroller" | "kidsFacility" | "family" | "companions";
  value: string;
};

export type TourPlaceDetail = {
  introUnavailable: boolean;
  visitNotes: TourVisitNote[];
  overview: string;
  images: string[];
  operatingHours: string;
  restDate: string;
  infoCenter: string;
};

export type TourPlaceBasicInfo = {
  title: string;
  address: string;
};

export type TouristConcentrationPoint = {
  touristName: string;
  baseYmd: string;
  concentrationRate: number;
  areaCode: string;
  signguCode: string;
};

export type RelatedTouristPlace = {
  id: string;
  name: string;
  category: string;
  rank: number | null;
  relationScore: number | null;
  keyword: string;
  areaCode: string;
  signguCode: string;
  baseYm: string;
};

export type NearbyTouristPlace = {
  areaCode?: string;
  signguCode?: string;
  id: string;
  title: string;
  address: string;
  lat: number;
  lng: number;
  contentTypeId: string;
  lclsSystm1: string;
  lclsSystm2: string;
  lclsSystm3: string;
  categoryName?: string;
  firstImage: string;
  secondImage: string;
  distanceM: number | null;
};

type FetchTourAttractionsOptions = {

  areaCode?: string;

  sigunguCode?: string;

  contentTypeIds?: string[];
};

type FetchTourFestivalsOptions = {
  areaCode?: string;

  sigunguCode?: string;

  today?: Date;

  lookAheadDays?: number;
};

type FetchTouristConcentrationOptions = {

  areaCode: string;

  signguCode: string;

  touristName?: string;

  numOfRows?: number;

  pageNo?: number;
};

type FetchRelatedTouristPlacesOptions = {

  areaCode: string;

  signguCode: string;

  keyword: string;

  baseYm?: string;

  numOfRows?: number;

  pageNo?: number;
};

type FetchNearbyTouristPlacesOptions = {

  lat: number;

  lng: number;

  radiusM?: number;

  numOfRows?: number;

  pageNo?: number;

  contentTypeIds?: string[];

  excludeContentId?: string;
};

type TourApiListPage<TItem = TourApiItem> = {
  items: TItem[];
  totalCount: number;
};

function normalizeServiceKey(serviceKey: string) {
  try {
    return decodeURIComponent(serviceKey);
  } catch {
    return serviceKey;
  }
}

const lclsSystemNameMapPromiseByServiceKey = new Map<
  string,
  Promise<Record<string, string>>
>();

function toArray<T>(value: T | T[] | undefined) {
  if (!value) {
    return [];
  }

  return Array.isArray(value) ? value : [value];
}

function stripHtml(htmlText?: string) {
  if (!htmlText) {
    return "";
  }

  return htmlText
    .replaceAll(/<br\s*\/?>/gi, "\n")
    .replaceAll(/<[^>]*>/g, " ")
    .replaceAll(/\s+/g, " ")
    .trim();
}

function readIntroText(
  source: Record<string, unknown> | null | undefined,
  keys: string[]
) {
  if (!source) {
    return "";
  }

  for (const key of keys) {
    const rawValue = source[key];
    if (typeof rawValue !== "string" && typeof rawValue !== "number") {
      continue;
    }

    const value = stripHtml(String(rawValue));
    if (value) {
      return value;
    }
  }

  return "";
}

function getTourIntroFields(
  source: Record<string, unknown> | null | undefined,
  contentTypeId?: string
) {
  const commonOperatingHourKeys = [
    "usetime",
    "usetimeculture",
    "usetimeleports",
    "opentime",
    "opentimefood",
    "playtime",
    "usetimefestival",
  ];
  const commonRestDateKeys = [
    "restdate",
    "restdateculture",
    "restdateleports",
    "restdateshopping",
    "restdatefood",
  ];
  const commonInfoCenterKeys = [
    "infocenter",
    "infocenterculture",
    "infocenterleports",
    "infocentershopping",
    "infocenterfood",
    "sponsor1tel",
    "sponsor2tel",
  ];

  const operatingHourKeysByType: Record<string, string[]> = {
    "12": ["usetime"],
    "14": ["usetimeculture"],
    "15": ["playtime", "usetimefestival"],
    "28": ["usetimeleports"],
    "38": ["opentime"],
    "39": ["opentimefood"],
  };
  const restDateKeysByType: Record<string, string[]> = {
    "12": ["restdate"],
    "14": ["restdateculture"],
    "28": ["restdateleports"],
    "38": ["restdateshopping"],
    "39": ["restdatefood"],
  };
  const infoCenterKeysByType: Record<string, string[]> = {
    "12": ["infocenter"],
    "14": ["infocenterculture"],
    "15": ["sponsor1tel", "sponsor2tel"],
    "28": ["infocenterleports"],
    "38": ["infocentershopping"],
    "39": ["infocenterfood"],
  };

  return {
    operatingHours: readIntroText(source, [
      ...(contentTypeId ? (operatingHourKeysByType[contentTypeId] ?? []) : []),
      ...commonOperatingHourKeys,
    ]),
    restDate: readIntroText(source, [
      ...(contentTypeId ? (restDateKeysByType[contentTypeId] ?? []) : []),
      ...commonRestDateKeys,
    ]),
    infoCenter: readIntroText(source, [
      ...(contentTypeId ? (infoCenterKeysByType[contentTypeId] ?? []) : []),
      ...commonInfoCenterKeys,
    ]),
  };
}

function canonicalizeImageUrl(rawUrl: string) {
  try {
    const url = new URL(rawUrl);
    return `${url.origin}${url.pathname}`;
  } catch {
    return rawUrl.split("?")[0].split("#")[0];
  }
}

function dedupeImageUrls(urls: string[]) {
  const unique = new Map<string, string>();

  urls.forEach((imageUrl) => {
    const trimmed = imageUrl.trim();
    if (!trimmed) {
      return;
    }
    const key = canonicalizeImageUrl(trimmed);
    if (!unique.has(key)) {
      unique.set(key, trimmed);
    }
  });

  return [...unique.values()];
}

export async function fetchTourPlaceImageUrls(
  serviceKey: string,
  contentId: string,
  language: AppLanguage = "ko"
) {
  if (!serviceKey || !contentId) {
    return [];
  }

  const imageQuery = new URLSearchParams({
    serviceKey: normalizeServiceKey(serviceKey),
    MobileOS: "ETC",
    MobileApp: "RouteOne",
    _type: "json",
    contentId,
    imageYN: "Y",
    numOfRows: "50",
    pageNo: "1",
  });

  const imageResponse = await fetch(
    `${getTourApiUrl(language, "detailImage2")}?${imageQuery.toString()}`
  );

  if (!imageResponse.ok) {
    return [];
  }

  const imageData = (await imageResponse.json()) as TourApiResponse;
  const imageCode = imageData.response?.header?.resultCode;

  if (imageCode && imageCode !== "0000") {
    return [];
  }

  return dedupeImageUrls(
    toArray(imageData.response?.body?.items?.item)
      .map((item) => item.originimgurl ?? "")
      .filter((image): image is string => Boolean(image))
  );
}

function normalizeYmd(rawValue: unknown) {
  if (typeof rawValue !== "string" && typeof rawValue !== "number") {
    return null;
  }

  const digitsOnly = String(rawValue).replaceAll(/\D/g, "");
  if (digitsOnly.length !== 8) {
    return null;
  }

  return digitsOnly;
}

function formatTourApiYmd(date: Date) {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  const day = `${date.getDate()}`.padStart(2, "0");

  return `${year}${month}${day}`;
}

function addDateDays(date: Date, days: number) {
  const nextDate = new Date(date);
  nextDate.setDate(nextDate.getDate() + days);
  return nextDate;
}

function isYmdInRange(ymd: string, startYmd: string, endYmd: string) {
  if (!ymd || !startYmd) {
    return false;
  }

  const resolvedEndYmd = endYmd || startYmd;
  return startYmd <= ymd && ymd <= resolvedEndYmd;
}

function inferGangwonSigunguCode(address?: string) {
  if (!address || !/강원/.test(address)) {
    return "";
  }

  const matchedName = GANGWON_REGION_LABELS.find((name) =>
    new RegExp(`${name}(시|군)`).test(address)
  );

  return matchedName ? GANGWON_SIGUNGU_CODE_BY_LABEL[matchedName] : "";
}

function isGangwonTourApiItem(item: TourApiItem) {
  if (item.lDongRegnCd) return item.lDongRegnCd === "51";
  return (
    item.areacode === GANGWON_AREA_CODE ||
    Boolean(inferGangwonSigunguCode(item.addr1))
  );
}

function readNumberFromUnknown(
  source: Record<string, unknown>,
  keys: string[]
) {
  for (const key of keys) {
    const rawValue = source[key];
    if (rawValue == null) {
      continue;
    }
    const parsed = Number(rawValue);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }
  return null;
}

function readStringFromUnknown(
  source: Record<string, unknown>,
  keys: string[]
) {
  for (const key of keys) {
    const rawValue = source[key];
    if (typeof rawValue === "string" && rawValue.trim()) {
      return rawValue.trim();
    }
  }
  return "";
}

function parseGangwonAttraction(
  item: TourApiItem,
  contentTypeId: string,
  index: number,
  options?: {
    todayYmd?: string;
    forceTodayFestival?: boolean;
  }
) {
  const lat = Number(item.mapy);
  const lng = Number(item.mapx);

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return null;
  }

  const eventStartDate =
    normalizeYmd(item.eventstartdate) ?? normalizeYmd(item.eventStartDate) ?? "";
  const eventEndDate =
    normalizeYmd(item.eventenddate) ?? normalizeYmd(item.eventEndDate) ?? "";
  const resolvedContentTypeId = item.contenttypeid ?? contentTypeId;
  const isTodayFestival =
    isTourContentTypeId(resolvedContentTypeId, "festival") &&
    (options?.forceTodayFestival ||
      Boolean(
        options?.todayYmd &&
          isYmdInRange(options.todayYmd, eventStartDate, eventEndDate)
      ));

  return {
    id:
      item.contentid ??
      `${item.title ?? "spot"}-${resolvedContentTypeId}-${index}`,
    title: item.title ?? "이름 없음",
    address: item.addr1 ?? "주소 정보 없음",
    lat,
    lng,
    contentTypeId: resolvedContentTypeId,
    lclsSystm1: item.lclsSystm1 ?? "",
    lclsSystm2: item.lclsSystm2 ?? "",
    lclsSystm3: item.lclsSystm3 ?? "",
    firstImage: item.firstimage ?? "",
    secondImage: item.firstimage2 ?? "",
    eventStartDate,
    eventEndDate,
    isTodayFestival,
    tourApiSigunguCode: item.sigungucode || inferGangwonSigunguCode(item.addr1),
  } satisfies GangwonAttraction;
}

function normalizeTouristName(rawName: string) {
  return rawName
    .toLowerCase()
    .replaceAll(/\([^)]*\)/g, "")
    .replaceAll(/[\s·\-_,./]/g, "")
    .trim();
}

function formatBaseYm(date: Date) {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, "0");
  return `${year}${month}`;
}

function buildBaseYmCandidates(explicitBaseYm?: string) {
  if (explicitBaseYm && /^\d{6}$/.test(explicitBaseYm)) {
    return [explicitBaseYm];
  }

  const now = new Date();
  const candidates: string[] = [];

  for (let offset = 0; offset < 6; offset += 1) {
    const date = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    candidates.push(formatBaseYm(date));
  }

  return candidates;
}

function parseRelatedTouristPlaces(
  rawItems: Record<string, unknown>[],
  fallback: {
    areaCode: string;
    signguCode: string;
    keyword: string;
    baseYm: string;
  }
) {
  return rawItems
    .map((rawItem, index): RelatedTouristPlace | null => {
      const name = readStringFromUnknown(rawItem, [
        "rlteAtsNm",
        "relatedTouristNm",
        "touristNm",
        "tAtsNm",
      ]);
      if (!name) {
        return null;
      }

      const category = readStringFromUnknown(rawItem, [
        "rlteAtsKndNm",
        "rlteAtsTypeNm",
        "category",
      ]);
      const rankValue = readNumberFromUnknown(rawItem, [
        "rlteRk",
        "rank",
        "rlteAtsRk",
        "seq",
      ]);
      const relationScore = readNumberFromUnknown(rawItem, [
        "cnctRate",
        "cnctRto",
        "score",
        "rlteScore",
      ]);
      const keyword = readStringFromUnknown(rawItem, [
        "keyword",
        "tAtsNm",
        "touristNm",
      ]);
      const areaCode =
        readStringFromUnknown(rawItem, ["areaCd", "areaCode"]) ||
        fallback.areaCode;
      const signguCode =
        readStringFromUnknown(rawItem, ["signguCd", "signguCode"]) ||
        fallback.signguCode;

      return {
        id: `related-${normalizeTouristName(name)}-${rankValue ?? index}-${
          fallback.baseYm
        }`,
        name,
        category,
        rank: rankValue != null ? Math.max(1, Math.round(rankValue)) : null,
        relationScore,
        keyword: keyword || fallback.keyword,
        areaCode,
        signguCode,
        baseYm: fallback.baseYm,
      };
    })
    .filter((item): item is RelatedTouristPlace => item !== null)
    .sort(sortRelatedTouristPlaces);
}

function sortRelatedTouristPlaces(
  a: RelatedTouristPlace,
  b: RelatedTouristPlace
) {
  if (a.rank != null && b.rank != null) {
    return a.rank - b.rank;
  }
  if (a.rank != null) {
    return -1;
  }
  if (b.rank != null) {
    return 1;
  }
  return (b.relationScore ?? -1) - (a.relationScore ?? -1);
}

function pickBetterRelatedTouristPlace(
  current: RelatedTouristPlace,
  incoming: RelatedTouristPlace
) {
  const rankingOrder = sortRelatedTouristPlaces(current, incoming);

  if (rankingOrder <= 0) {
    return {
      ...current,
      category: current.category || incoming.category,
      relationScore:
        current.relationScore ??
        incoming.relationScore ??
        current.relationScore,
    };
  }

  return {
    ...incoming,
    category: incoming.category || current.category,
    relationScore:
      incoming.relationScore ?? current.relationScore ?? incoming.relationScore,
  };
}

function mergeRelatedTouristPlaces(
  bucket: Map<string, RelatedTouristPlace>,
  places: RelatedTouristPlace[]
) {
  places.forEach((place) => {
    const normalizedName = normalizeTouristName(place.name);
    if (!normalizedName) {
      return;
    }

    const current = bucket.get(normalizedName);
    if (!current) {
      bucket.set(normalizedName, place);
      return;
    }

    bucket.set(normalizedName, pickBetterRelatedTouristPlace(current, place));
  });
}

async function requestRelatedTouristPlaces(
  endpoint: string,
  params: URLSearchParams
) {
  const response = await fetch(`${endpoint}?${params.toString()}`);
  if (!response.ok) {
    return [] as Record<string, unknown>[];
  }

  const data = (await response.json()) as TourApiResponse;
  const resultCode = data.response?.header?.resultCode;
  if (resultCode && resultCode !== "0000") {
    return [] as Record<string, unknown>[];
  }

  return toArray(data.response?.body?.items?.item) as Record<string, unknown>[];
}

async function requestTourApiListPage<TItem = TourApiItem>(
  endpoint: string,
  params: URLSearchParams,
  errorPrefix: string,
  signal?: AbortSignal
): Promise<TourApiListPage<TItem>> {
  const response = await fetch(`${endpoint}?${params.toString()}`, signal ? { signal } : undefined);

  if (!response.ok) {
    const errorText = (await response.text()).trim();
    throw new Error(
      `${errorPrefix} request failed: ${response.status}${
        errorText ? ` (${errorText})` : ""
      }`
    );
  }

  const data = (await response.json()) as TourApiResponse<TItem>;
  const resultCode = data.response?.header?.resultCode;

  if (resultCode && resultCode !== "0000") {
    const resultMsg = data.response?.header?.resultMsg ?? "Unknown error";
    throw new Error(`${errorPrefix} API error: ${resultCode} ${resultMsg}`);
  }

  return {
    items: toArray(data.response?.body?.items?.item),
    totalCount: Number(data.response?.body?.totalCount ?? 0),
  };
}

function resolveKnownTotalPages(
  totalCount: number,
  pageSize: number,
  maxPagesSafetyLimit: number
) {
  if (!Number.isFinite(totalCount) || totalCount <= 0) {
    return null;
  }

  return Math.min(maxPagesSafetyLimit, Math.ceil(totalCount / pageSize));
}

function getPageNumbers(startPage: number, endPage: number) {
  if (endPage < startPage) {
    return [];
  }

  return Array.from(
    { length: endPage - startPage + 1 },
    (_, index) => startPage + index
  );
}

const TOUR_COURSE_CONTENT_TYPE = "25";
const TOUR_COURSE_PAGE_SIZE = 200;
const TOUR_COURSE_REQUEST_TIMEOUT_MS = 12_000;

/** 코스 상세 요청마다 제한 시간을 적용하고 호출자의 취소 신호를 전달한다. */
async function requestTourCoursePage<TItem = TourApiItem>(
  serviceKey: string,
  operation: string,
  options: Record<string, string>,
  signal?: AbortSignal
) {
  const controller = new AbortController();
  const abortFromCaller = () => controller.abort(signal?.reason);
  if (signal?.aborted) abortFromCaller();
  else signal?.addEventListener("abort", abortFromCaller, { once: true });
  const timeout = globalThis.setTimeout(() => controller.abort(), TOUR_COURSE_REQUEST_TIMEOUT_MS);
  try {
    return await requestTourApiListPage<TItem>(getTourApiUrl("ko", operation), new URLSearchParams({
      serviceKey: normalizeServiceKey(serviceKey),
      MobileOS: "ETC",
      MobileApp: "RouteOne",
      _type: "json",
      pageNo: "1",
      numOfRows: `${TOUR_COURSE_PAGE_SIZE}`,
      ...options,
    }), "Tour course", controller.signal);
  } finally {
    globalThis.clearTimeout(timeout);
    signal?.removeEventListener("abort", abortFromCaller);
  }
}

function getTourCourseLocation(item: TourApiItem) {
  const lat = Number(item.mapy);
  const lng = Number(item.mapx);
  return lat >= 32 && lat <= 40 && lng >= 123 && lng <= 133 ? { lat, lng } : null;
}

/** HTML과 원문에 문자로 들어간 줄바꿈 표기를 정리한다. */
function readTourCourseDescription(text?: string) {
  return stripHtml(text?.replaceAll(/\\[rn]/g, " "));
}

// 목록 표지와 상세에서 사용하는 코스 구성 요청을 페이지 단위로 두 건씩 처리한다.
let availableItinerarySlots = 2;
const itineraryWaiters: Array<() => void> = [];

async function acquireItinerarySlot() {
  if (availableItinerarySlots === 0) return new Promise<void>(resolve => itineraryWaiters.push(resolve));
  availableItinerarySlots--;
}

async function requestItineraryPage(serviceKey: string, courseId: string, pageNo: number, signal?: AbortSignal) {
  await acquireItinerarySlot();
  try {
    // 지역이나 테마 변경으로 사라진 카드의 대기 요청은 보내지 않는다.
    signal?.throwIfAborted();
    return await requestTourCoursePage<TourCourseStopItem>(serviceKey, "detailInfo2", {
      contentId: courseId,
      contentTypeId: TOUR_COURSE_CONTENT_TYPE,
      pageNo: String(pageNo),
    }, signal);
  } finally {
    const next = itineraryWaiters.shift();
    if (next) next();
    else availableItinerarySlots++;
  }
}

/** 관광공사 코스의 방문 순서와 설명을 복원한다. 장소 상세 ID가 없는 항목도 목록에 남긴다. */
export async function fetchTourCourseStops(serviceKey: string, courseId: string, signal?: AbortSignal) {
  const getPage = (pageNo: number) => requestItineraryPage(serviceKey, courseId, pageNo, signal);
  const firstPage = await getPage(1);
  const totalPages = resolveKnownTotalPages(firstPage.totalCount, TOUR_COURSE_PAGE_SIZE, 100) ?? 1;
  const remainingPages = await Promise.all(getPageNumbers(2, totalPages).map(getPage));
  const items = [firstPage, ...remainingPages].flatMap((page) => page.items);
  const stops = items.map((item, index) => ({
    order: item.subnum?.trim() && Number.isFinite(Number(item.subnum)) ? Number(item.subnum) : index,
    contentId: item.subcontentid?.trim() ?? "",
    title: stripHtml(item.subname),
    image: item.subdetailimg?.trim() ?? "",
    description: readTourCourseDescription(item.subdetailoverview),
  })).sort((left, right) => left.order - right.order);
  return resolveTourCourseStops(courseId, stops);
}

/** 관광공사 공통 상세에서 같은 ID의 여행 코스 소개를 일반 텍스트로 읽는다. 소개가 없으면 빈 문자열을 반환한다. */
export async function fetchTourCourseOverview(serviceKey: string, courseId: string, signal?: AbortSignal) {
  const { items } = await requestTourCoursePage(serviceKey, "detailCommon2", { contentId: courseId, numOfRows: "1" }, signal);
  const course = items.find((item) => item.contentid === courseId && item.contenttypeid === TOUR_COURSE_CONTENT_TYPE);
  return readTourCourseDescription(course?.overview);
}

/** 코스의 거리·시간·테마를 읽고 미등록 값과 테마 칸의 기관 분류값을 비운다. */
export async function fetchTourCourseFacts(serviceKey: string, courseId: string, signal?: AbortSignal) {
  const { items } = await requestTourCoursePage<TourCourseIntroItem>(serviceKey, "detailIntro2", {
    contentId: courseId,
    contentTypeId: TOUR_COURSE_CONTENT_TYPE,
    numOfRows: "1",
  }, signal);
  const course = items.find((item) => item.contentid === courseId);
  const readFact = (text?: string) => {
    const value = readTourCourseDescription(text?.replaceAll(/&(?:nbsp|#160|#xa0);/gi, " "));
    return /^(?:[-–—]+|없음|미정|정보\s*없음|n\/a)$/i.test(value) ? "" : value;
  };
  const theme = readFact(course?.theme);
  return {
    distance: readFact(course?.distance),
    duration: readFact(course?.taketime),
    theme: /^(?:지자체|local government)$/i.test(theme) ? "" : theme,
  };
}

/** ID에 대응하는 상세가 없는 경우와 좌표만 빠진 경우를 구분해 방문 순서에 안내한다. */
export async function fetchTourCourseStopPlace(
  serviceKey: string,
  contentId: string,
  signal?: AbortSignal,
): Promise<TourCourseStopPlace | { unavailable: "location"; title: string; address?: string } | null> {
  const { items } = await requestTourCoursePage(serviceKey, "detailCommon2", { contentId, numOfRows: "1" }, signal);
  const item = items.find(candidate => candidate.contentid === contentId);
  if (!item?.contenttypeid || item.contenttypeid === TOUR_COURSE_CONTENT_TYPE) return null;
  if (!getTourCourseLocation(item)) {
    return { unavailable: "location", title: stripHtml(item.title), address: item.addr1?.trim() };
  }
  const attraction = parseGangwonAttraction(item, item.contenttypeid, 0);
  return attraction ? {
    attraction,
    areaCode: item.areacode?.trim() ?? "",
    sigunguCode: item.sigungucode?.trim() ?? "",
    adminCode: `${item.lDongRegnCd ?? ""}${item.lDongSignguCd ?? ""}`,
  } : null;
}

export async function fetchTourAttractions(
  serviceKey: string,
  options: FetchTourAttractionsOptions = {},
  language: AppLanguage = "ko"
) {
  if (!serviceKey) {
    throw new Error("VisitKorea service key is missing.");
  }

  const requestedContentTypeIds =
    options.contentTypeIds && options.contentTypeIds.length > 0
      ? options.contentTypeIds
      : getDefaultTourContentTypeIds(language);
  const contentTypeIds = [
    ...new Set(
      requestedContentTypeIds.map((contentTypeId) =>
        localizeTourContentTypeId(contentTypeId, language)
      )
    ),
  ];

  const pageSize = 200;
  const maxPagesSafetyLimit = 100;
  const queryBase: Record<string, string> = {
    serviceKey: normalizeServiceKey(serviceKey),
    MobileOS: "ETC",
    MobileApp: "RouteOne",
    _type: "json",
    numOfRows: `${pageSize}`,
    pageNo: "1",
    arrange: "Q",
    areaCode: options.areaCode || GANGWON_AREA_CODE,
  };

  // 강원은 기존 관광 코드만으로 조회하면 법정동 코드로 등록된 장소가 빠진다.
  const district = queryBase.areaCode === GANGWON_AREA_CODE
    ? GANGWON_REGIONS.find(region => region.sigunguCode === options.sigunguCode)
    : undefined;
  if (district) {
    delete queryBase.areaCode;
    queryBase.lDongRegnCd = district.adminCode.slice(0, 2);
    queryBase.lDongSignguCd = district.adminCode.slice(2);
  } else if (options.sigunguCode) {
    queryBase.sigunguCode = options.sigunguCode;
  }

  const results = await Promise.all(
    contentTypeIds.map(async (contentTypeId) => {
      const createQuery = (pageNo: number) =>
        new URLSearchParams({
          ...queryBase,
          pageNo: `${pageNo}`,
          contentTypeId,
        });

      const firstPage = await requestTourApiListPage(
        getTourApiUrl(language, "areaBasedList2"),
        createQuery(1),
        "Tour API"
      );

      if (firstPage.items.length === 0) {
        return [] as GangwonAttraction[];
      }

      const knownTotalPages = resolveKnownTotalPages(
        firstPage.totalCount,
        pageSize,
        maxPagesSafetyLimit
      );

      let remainingPages: TourApiListPage[] = [];

      if (knownTotalPages) {
        remainingPages = await Promise.all(
          getPageNumbers(2, knownTotalPages).map((pageNo) =>
            requestTourApiListPage(
              getTourApiUrl(language, "areaBasedList2"),
              createQuery(pageNo),
              "Tour API"
            )
          )
        );
      } else {
        for (let pageNo = 2; pageNo <= maxPagesSafetyLimit; pageNo += 1) {
          const page = await requestTourApiListPage(
            getTourApiUrl(language, "areaBasedList2"),
            createQuery(pageNo),
            "Tour API"
          );
          if (page.items.length === 0) {
            break;
          }
          remainingPages.push(page);
          if (page.items.length < pageSize) {
            break;
          }
        }
      }

      return [firstPage, ...remainingPages]
        .flatMap((page) => page.items)
        .map((item, index): GangwonAttraction | null => {
          const place = parseGangwonAttraction(item, contentTypeId, index);
          return place && district ? { ...place, tourApiSigunguCode: district.sigunguCode } : place;
        })
        .filter((item): item is GangwonAttraction => item !== null);
    })
  );

  const unique = new Map<string, GangwonAttraction>();
  results.flat().forEach((attraction) => {
    const uniqueKey = `${attraction.id}-${attraction.contentTypeId}`;
    if (!unique.has(uniqueKey)) {
      unique.set(uniqueKey, attraction);
    }
  });

  return [...unique.values()];
}

export const fetchGangwonAttractions = fetchTourAttractions;

/** 권역별 축제를 조회하고 오늘부터 lookAheadDays 안에 기간이 겹치는 축제만 반환한다. */
export async function fetchTourFestivals(
  serviceKey: string,
  options: FetchTourFestivalsOptions = {},
  language: AppLanguage = "ko"
) {
  if (!serviceKey) {
    throw new Error("VisitKorea service key is missing.");
  }

  const areaCode = options.areaCode ?? GANGWON_AREA_CODE;
  const today = options.today ?? new Date();
  const todayYmd = formatTourApiYmd(today);
  const lookAheadDays = Math.max(0, Math.min(366, options.lookAheadDays ?? 90));
  const rangeEndYmd = formatTourApiYmd(addDateDays(today, lookAheadDays));
  const searchStartYmd = formatTourApiYmd(addDateDays(today, -366));
  const pageSize = 200;
  const maxPagesSafetyLimit = 20;
  const createQuery = (pageNo: number) =>
    new URLSearchParams({
      serviceKey: normalizeServiceKey(serviceKey),
      MobileOS: "ETC",
      MobileApp: "RouteOne",
      _type: "json",
      numOfRows: `${pageSize}`,
      pageNo: `${pageNo}`,
      arrange: "A",
      eventStartDate: searchStartYmd,
      areaCode,
    });

  const firstPage = await requestTourApiListPage(
    getTourApiUrl(language, "searchFestival2"),
    createQuery(1),
    "Tour festival"
  );
  const knownTotalPages = resolveKnownTotalPages(
    firstPage.totalCount,
    pageSize,
    maxPagesSafetyLimit
  );
  let remainingPages: TourApiListPage[] = [];

  if (firstPage.items.length > 0) {
    if (knownTotalPages) {
      remainingPages = await Promise.all(
        getPageNumbers(2, knownTotalPages).map((pageNo) =>
          requestTourApiListPage(
            getTourApiUrl(language, "searchFestival2"),
            createQuery(pageNo),
            "Tour festival"
          )
        )
      );
    } else {
      for (let pageNo = 2; pageNo <= maxPagesSafetyLimit; pageNo += 1) {
        const page = await requestTourApiListPage(
          getTourApiUrl(language, "searchFestival2"),
          createQuery(pageNo),
          "Tour festival"
        );
        if (page.items.length === 0) {
          break;
        }
        remainingPages.push(page);
        if (page.items.length < pageSize) {
          break;
        }
      }
    }
  }

  const unique = new Map<string, GangwonAttraction>();
  [firstPage, ...remainingPages]
    .flatMap((page) => page.items)
    .filter(item => areaCode === GANGWON_AREA_CODE ? isGangwonTourApiItem(item) : item.areacode === areaCode)
    .map((item, index) =>
      parseGangwonAttraction(
        item,
        getTourContentTypeId(language, "festival"),
        index,
        {
          todayYmd,
          forceTodayFestival: false,
        }
      )
    )
    .filter((item): item is GangwonAttraction => item !== null)
    .filter((festival) => {
      if (!festival.eventStartDate) {
        return false;
      }

      const eventEndDate = festival.eventEndDate || festival.eventStartDate;
      return festival.eventStartDate <= rangeEndYmd && eventEndDate >= todayYmd;
    })
    .filter(
      (festival) =>
        !options.sigunguCode ||
        festival.tourApiSigunguCode === options.sigunguCode
    )
    .forEach((festival) => {
      const uniqueKey = `${festival.id}-${festival.contentTypeId}`;
      if (!unique.has(uniqueKey)) {
        unique.set(uniqueKey, {
          ...festival,
          isTodayFestival: isYmdInRange(
            todayYmd,
            festival.eventStartDate,
            festival.eventEndDate
          ),
        });
      }
    });

  return [...unique.values()];
}

export async function fetchLclsSystemNameMap(
  serviceKey: string,
  language: AppLanguage = "ko"
) {
  if (!serviceKey) {
    throw new Error("VisitKorea service key is missing.");
  }

  const normalizedServiceKey = normalizeServiceKey(serviceKey);
  const cacheKey = `${language}:${normalizedServiceKey}`;
  const cachedPromise =
    lclsSystemNameMapPromiseByServiceKey.get(cacheKey);

  if (cachedPromise) {
    return cachedPromise;
  }

  const requestPromise = (async () => {
    const query = new URLSearchParams({
      serviceKey: normalizedServiceKey,
      MobileOS: "ETC",
      MobileApp: "RouteOne",
      _type: "json",
      numOfRows: "1000",
      pageNo: "1",
      lclsSystmListYn: "Y",
    });

    const response = await fetch(
      `${getTourApiUrl(language, "lclsSystmCode2")}?${query.toString()}`
    );

    if (!response.ok) {
      const errorText = (await response.text()).trim();
      throw new Error(
        `Lcls code request failed: ${response.status}${
          errorText ? ` (${errorText})` : ""
        }`
      );
    }

    const data = (await response.json()) as LclsSystemResponse;
    const resultCode = data.response?.header?.resultCode;

    if (resultCode && resultCode !== "0000") {
      const resultMsg = data.response?.header?.resultMsg ?? "Unknown error";
      throw new Error(`Lcls code API error: ${resultCode} ${resultMsg}`);
    }

    const items = toArray(data.response?.body?.items?.item);
    const codeNameMap: Record<string, string> = {};

    items.forEach((item) => {
      if (item.lclsSystm1Cd && item.lclsSystm1Nm) {
        codeNameMap[item.lclsSystm1Cd] = item.lclsSystm1Nm;
      }
      if (item.lclsSystm2Cd && item.lclsSystm2Nm) {
        codeNameMap[item.lclsSystm2Cd] = item.lclsSystm2Nm;
      }
      if (item.lclsSystm3Cd && item.lclsSystm3Nm) {
        codeNameMap[item.lclsSystm3Cd] = item.lclsSystm3Nm;
      }
    });

    return applyTourCategoryEnglishOverrides(codeNameMap, language);
  })().catch((error) => {
    lclsSystemNameMapPromiseByServiceKey.delete(cacheKey);
    throw error;
  });

  lclsSystemNameMapPromiseByServiceKey.set(
    cacheKey,
    requestPromise
  );

  return requestPromise;
}

/** 일정 검토는 이미지와 개요를 받지 않고 영업 정보가 담긴 소개만 조회한다. */
export async function fetchRouteHours(contentId: string, contentTypeId: string, signal: AbortSignal) {
  const serviceKey = import.meta.env.VITE_VISITKOREA_SERVICE_KEY;
  if (!serviceKey || !/^\d+$/.test(contentId)) return null;
  const query = new URLSearchParams({
    serviceKey: normalizeServiceKey(serviceKey), MobileOS: "ETC", MobileApp: "RouteOne",
    _type: "json", contentId, contentTypeId: localizeTourContentTypeId(contentTypeId, "ko"),
  });
  const response = await fetch(`${getTourApiUrl("ko", "detailIntro2")}?${query}`, { signal });
  if (!response.ok) throw new Error("Tour hours unavailable");
  const data = (await response.json()) as TourApiResponse;
  const intro = toArray(data.response?.body?.items?.item)[0];
  return getTourIntroFields(intro as Record<string, unknown> | undefined, contentTypeId);
}

function visitNote(kind: TourVisitNote["kind"], value: string): TourVisitNote[] {
  if (!value || /^(?:[-–—.]+|미상|미제공|정보\s*(?:없음|미제공|미등록)|해당\s*없음|미등록|미확인|null|n\/a|\d+)$/i.test(value)) return [];
  return [{ kind, value }];
}

function readIntroVisitNotes(item: Record<string, unknown> | undefined) {
  return [
    ...visitNote("pets", readIntroText(item, [
      "chkpet", "chkpetculture", "chkpetleports", "chkpetshopping", "chkpetfood",
    ])),
    ...visitNote("stroller", readIntroText(item, [
      "chkbabycarriage", "chkbabycarriageculture", "chkbabycarriageleports", "chkbabycarriageshopping",
    ])),
    ...visitNote("kidsFacility", readIntroText(item, ["kidsfacility"])),
  ];
}

// 반복 정보는 항목명과 본문을 함께 보존한다. 일반 시설 설명에서 입장 정책을 추출하지 않는다.
function readExtraVisitNotes(item: Record<string, unknown>): TourVisitNote[] {
  const name = readIntroText(item, ["infoname"]);
  const value = readIntroText(item, ["infotext"]);
  const subject = [name, value].map(part => part.replace(/\s/g, "")).join(" ");
  const pets = /반려(?:동물|견|묘)|애완(?:동물|견)|강아지|펫동반/.test(subject);
  const family = /영유아|유아|아기(?!자기)|영아|(?:아동|어린이)(?:동반|입장|출입)|유모차|수유실|기저귀|노키즈|키즈존/.test(subject);
  if (!pets && !family) return [];
  const kind = pets && family ? "companions" : pets ? "pets" : "family";
  return visitNote(kind, value).map(note => ({
    ...note, value: name ? `${name} · ${value}` : value,
  }));
}

/** 장소별 부가 정보를 조회한다. 조회 실패는 별도 쿼리에서 처리해 기본 상세와 다른 출처를 유지한다. */
export async function fetchTourVisitNotes(
  serviceKey: string,
  contentId: string,
  contentTypeId: string,
  operation: "detailPetTour2" | "detailInfo2",
  signal?: AbortSignal
): Promise<TourVisitNote[]> {
  if (!serviceKey || !contentId) return [];
  const query = new URLSearchParams({
    serviceKey: normalizeServiceKey(serviceKey),
    MobileOS: "ETC",
    MobileApp: "RouteOne",
    _type: "json",
    contentId,
    numOfRows: "100",
    pageNo: "1",
  });
  if (operation === "detailInfo2") {
    query.set("contentTypeId", localizeTourContentTypeId(contentTypeId, "ko"));
  }
  const { items } = await requestTourApiListPage<Record<string, unknown>>(
    getTourApiUrl("ko", operation), query, "Tour visit notes", signal
  ).catch(() => {
    // 외부 응답 본문이나 요청 주소를 쿼리 오류에 남기지 않는다.
    throw new Error("Tour visit notes unavailable.");
  });
  return items.flatMap(item => {
    if (item.contentid != null && String(item.contentid) !== contentId) return [];
    if (operation === "detailInfo2") return readExtraVisitNotes(item);
    return [
      ...visitNote("pets", readIntroText(item, ["acmpyTypeCd"])),
      ...visitNote("pets", readIntroText(item, ["acmpyPsblCpam"])),
      ...visitNote("petRules", readIntroText(item, ["acmpyNeedMtr"])),
      ...visitNote("petRules", readIntroText(item, ["etcAcmpyInfo"])),
    ];
  });
}

export async function fetchTourPlaceDetail(
  serviceKey: string,
  contentId: string,
  contentTypeId?: string,
  language: AppLanguage = "ko"
) {
  if (!serviceKey || !contentId) {
    throw new Error("Tour place detail params are missing.");
  }

  const commonQuery = new URLSearchParams({
    serviceKey: normalizeServiceKey(serviceKey),
    MobileOS: "ETC",
    MobileApp: "RouteOne",
    _type: "json",
    contentId,
    numOfRows: "10",
    pageNo: "1",
  });

  const imageQuery = new URLSearchParams({
    serviceKey: normalizeServiceKey(serviceKey),
    MobileOS: "ETC",
    MobileApp: "RouteOne",
    _type: "json",
    contentId,
    imageYN: "Y",
    numOfRows: "50",
    pageNo: "1",
  });

  const introQuery = new URLSearchParams({
    serviceKey: normalizeServiceKey(serviceKey),
    MobileOS: "ETC",
    MobileApp: "RouteOne",
    _type: "json",
    contentId,
    contentTypeId: contentTypeId
      ? localizeTourContentTypeId(contentTypeId, language)
      : "",
    numOfRows: "10",
    pageNo: "1",
  });

  const [commonResponse, imageResponse, introResponse] = await Promise.all([
    fetch(
      `${getTourApiUrl(language, "detailCommon2")}?${commonQuery.toString()}`
    ),
    fetch(
      `${getTourApiUrl(language, "detailImage2")}?${imageQuery.toString()}`
    ),
    fetch(
      `${getTourApiUrl(language, "detailIntro2")}?${introQuery.toString()}`
    ).catch(() => null),
  ]);

  if (!commonResponse.ok) {
    const errorText = (await commonResponse.text()).trim();
    throw new Error(
      `Tour detail request failed: ${commonResponse.status}${
        errorText ? ` (${errorText})` : ""
      }`
    );
  }

  const commonData = (await commonResponse.json()) as TourApiResponse;
  const commonCode = commonData.response?.header?.resultCode;

  if (commonCode && commonCode !== "0000") {
    const resultMsg = commonData.response?.header?.resultMsg ?? "Unknown error";
    throw new Error(`Tour detail API error: ${commonCode} ${resultMsg}`);
  }

  const commonItem = toArray(commonData.response?.body?.items?.item)[0];

  let detailImageUrls: string[] = [];
  if (imageResponse.ok) {
    const imageData = (await imageResponse.json()) as TourApiResponse;
    const imageCode = imageData.response?.header?.resultCode;
    if (!imageCode || imageCode === "0000") {
      detailImageUrls = toArray(imageData.response?.body?.items?.item)
        .map((item) => item.originimgurl ?? "")
        .filter((image): image is string => Boolean(image));
    }
  }

  let visitNotes: TourVisitNote[] = [];
  let introFields = {
    operatingHours: "",
    restDate: "",
    infoCenter: "",
  };
  let introUnavailable = true;
  if (introResponse?.ok) {
    const introData = (await introResponse.json().catch(() => null)) as TourApiResponse | null;
    const introCode = introData?.response?.header?.resultCode;
    if (introData?.response && (!introCode || introCode === "0000")) {
      introUnavailable = false;
      const introItem = toArray(introData.response?.body?.items?.item)[0] as
        | Record<string, unknown>
        | undefined;
      introFields = getTourIntroFields(introItem, contentTypeId);
      visitNotes = readIntroVisitNotes(introItem);
    }
  }

  const commonImageUrls = [
    commonItem?.firstimage ?? "",
    commonItem?.firstimage2 ?? "",
  ].filter(Boolean);
  const images = dedupeImageUrls([...commonImageUrls, ...detailImageUrls]);

  return {
    overview: stripHtml(commonItem?.overview),
    images,
    visitNotes,
    introUnavailable,
    ...introFields,
  } satisfies TourPlaceDetail;
}

export async function fetchTourPlaceBasicInfo(
  serviceKey: string,
  contentId: string,
  language: AppLanguage = "ko"
) {
  if (!serviceKey || !contentId) {
    throw new Error("Tour place basic info params are missing.");
  }

  const query = new URLSearchParams({
    serviceKey: normalizeServiceKey(serviceKey),
    MobileOS: "ETC",
    MobileApp: "RouteOne",
    _type: "json",
    contentId,
    numOfRows: "10",
    pageNo: "1",
  });
  const response = await fetch(
    `${getTourApiUrl(language, "detailCommon2")}?${query.toString()}`
  );

  if (!response.ok) {
    const errorText = (await response.text()).trim();
    throw new Error(
      `Tour basic info request failed: ${response.status}${
        errorText ? ` (${errorText})` : ""
      }`
    );
  }

  const data = (await response.json()) as TourApiResponse;
  const resultCode = data.response?.header?.resultCode;

  if (resultCode && resultCode !== "0000") {
    const resultMsg = data.response?.header?.resultMsg ?? "Unknown error";
    throw new Error(`Tour basic info API error: ${resultCode} ${resultMsg}`);
  }

  const item = toArray(data.response?.body?.items?.item)[0];
  const title = stripHtml(item?.title);
  const address = stripHtml(item?.addr1);

  if (!title && !address) {
    throw new Error("Tour place basic info is empty.");
  }

  return {
    title,
    address,
  } satisfies TourPlaceBasicInfo;
}

export async function fetchNearbyTouristPlaces(
  serviceKey: string,
  options: FetchNearbyTouristPlacesOptions,
  language: AppLanguage = "ko"
) {
  if (!serviceKey) {
    throw new Error("VisitKorea service key is missing.");
  }

  if (!Number.isFinite(options.lat) || !Number.isFinite(options.lng)) {
    throw new Error("주변 장소 조회 좌표가 올바르지 않습니다.");
  }

  const maxCount = Math.max(1, Math.min(30, options.numOfRows ?? 12));
  const radiusM = Math.max(100, Math.min(20000, Math.round(options.radiusM ?? 5000)));
  const requestedContentTypeIds =
    options.contentTypeIds && options.contentTypeIds.length > 0
      ? options.contentTypeIds
      : ["12", "14", "15", "28", "38"];
  const contentTypeIds = [
    ...new Set(
      requestedContentTypeIds.map((contentTypeId) =>
        localizeTourContentTypeId(contentTypeId, language)
      )
    ),
  ];

  const unique = new Map<string, NearbyTouristPlace>();

  for (const contentTypeId of contentTypeIds) {
    const query = new URLSearchParams({
      serviceKey: normalizeServiceKey(serviceKey),
      MobileOS: "ETC",
      MobileApp: "RouteOne",
      _type: "json",
      pageNo: `${options.pageNo ?? 1}`,
      numOfRows: `${maxCount}`,
      arrange: "E",
      mapX: `${options.lng}`,
      mapY: `${options.lat}`,
      radius: `${radiusM}`,
      contentTypeId,
    });

    const response = await fetch(
      `${getTourApiUrl(language, "locationBasedList2")}?${query.toString()}`
    );

    if (!response.ok) {
      const errorText = (await response.text()).trim();
      throw new Error(
        `Tour nearby request failed: ${response.status}${
          errorText ? ` (${errorText})` : ""
        }`
      );
    }

    const data = (await response.json()) as TourApiResponse;
    const resultCode = data.response?.header?.resultCode;

    if (resultCode && resultCode !== "0000") {
      const resultMsg = data.response?.header?.resultMsg ?? "Unknown error";
      throw new Error(`Tour nearby API error: ${resultCode} ${resultMsg}`);
    }

    const items = toArray(data.response?.body?.items?.item);
    items.forEach((item, index) => {
      if (GANGWON_ONLY && !isGangwonTourApiItem(item)) return;
      const lat = Number(item.mapy);
      const lng = Number(item.mapx);

      if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
        return;
      }

      const parsedDistance = readNumberFromUnknown(item as Record<string, unknown>, [
        "dist",
        "distance",
      ]);

      // 시군 경계를 넘은 후보도 기준 방문지와 별개로 실제 지역을 보존한다.
      const district = resolveServiceRegion(
        `${item.areacode || (isGangwonTourApiItem(item) ? GANGWON_AREA_CODE : "")}:${item.sigungucode || inferGangwonSigunguCode(item.addr1)}`,
        `${item.lDongRegnCd ?? ""}${item.lDongSignguCd ?? ""}`
      );
      const parsed: NearbyTouristPlace = {
        areaCode: district?.area.tatsAreaCode ?? "",
        signguCode: district?.region.adminCode ?? "",
        id: item.contentid ?? `${item.title ?? "spot"}-${contentTypeId}-${index}`,
        title: item.title ?? "이름 없음",
        address: item.addr1 ?? "주소 정보 없음",
        lat,
        lng,
        contentTypeId: item.contenttypeid ?? contentTypeId,
        lclsSystm1: item.lclsSystm1 ?? "",
        lclsSystm2: item.lclsSystm2 ?? "",
        lclsSystm3: item.lclsSystm3 ?? "",
        firstImage: item.firstimage ?? "",
        secondImage: item.firstimage2 ?? "",
        distanceM: parsedDistance,
      };

      const uniqueKey = `${parsed.id}-${parsed.contentTypeId}`;
      const existing = unique.get(uniqueKey);
      if (!existing) {
        unique.set(uniqueKey, parsed);
        return;
      }

      const existingDistance = existing.distanceM ?? Number.POSITIVE_INFINITY;
      const nextDistance = parsed.distanceM ?? Number.POSITIVE_INFINITY;
      if (nextDistance < existingDistance) {
        unique.set(uniqueKey, parsed);
      }
    });
  }

  return [...unique.values()]
    .filter((place) => place.id !== options.excludeContentId)
    .sort((a, b) => {
      const distanceA = a.distanceM ?? Number.POSITIVE_INFINITY;
      const distanceB = b.distanceM ?? Number.POSITIVE_INFINITY;
      if (distanceA !== distanceB) {
        return distanceA - distanceB;
      }
      return a.title.localeCompare(b.title, "ko");
    })
    .slice(0, maxCount);
}

export async function fetchTouristConcentrationPoints(
  serviceKey: string,
  options: FetchTouristConcentrationOptions
) {
  if (!serviceKey) {
    throw new Error("VisitKorea service key is missing.");
  }

  if (!options.areaCode || !options.signguCode) {
    throw new Error("지역 코드를 찾을 수 없습니다.");
  }

  const query = new URLSearchParams({
    serviceKey: normalizeServiceKey(serviceKey),
    MobileOS: "ETC",
    MobileApp: "RouteOne",
    _type: "json",
    pageNo: `${options.pageNo ?? 1}`,
    numOfRows: `${options.numOfRows ?? 300}`,
    areaCd: options.areaCode,
    signguCd: options.signguCode,
  });

  if (options.touristName) {
    query.set("tAtsNm", options.touristName);
  }

  const response = await fetch(
    `${TOUR_TATS_CONCENTRATION_BASE_URL}?${query.toString()}`
  );

  if (!response.ok) {
    const errorText = (await response.text()).trim();
    throw new Error(
      `Tour trend request failed: ${response.status}${
        errorText ? ` (${errorText})` : ""
      }`
    );
  }

  const data = (await response.json()) as TourApiResponse;
  const resultCode = data.response?.header?.resultCode;

  if (resultCode && resultCode !== "0000") {
    const resultMsg = data.response?.header?.resultMsg ?? "Unknown error";
    throw new Error(`Tour trend API error: ${resultCode} ${resultMsg}`);
  }

  const rawItems = toArray(data.response?.body?.items?.item) as Record<
    string,
    unknown
  >[];

  const parsed = rawItems
    .map((rawItem): TouristConcentrationPoint | null => {
      const touristName = readStringFromUnknown(rawItem, [
        "tAtsNm",
        "touristName",
        "touristNm",
        "atsNm",
      ]);
      const baseYmd =
        normalizeYmd(rawItem.baseYmd) ||
        normalizeYmd(rawItem.predYmd) ||
        normalizeYmd(rawItem.fcstYmd) ||
        normalizeYmd(rawItem.cnctrYmd) ||
        normalizeYmd(rawItem.ymd);
      const concentrationRate = readNumberFromUnknown(rawItem, [
        "cnctrRate",
        "cnctrRto",
        "predVal",
        "cnctrVal",
        "score",
      ]);

      if (!touristName || !baseYmd || concentrationRate == null) {
        return null;
      }

      return {
        touristName,
        baseYmd,
        concentrationRate,
        areaCode:
          readStringFromUnknown(rawItem, ["areaCd", "areaCode"]) ||
          options.areaCode,
        signguCode:
          readStringFromUnknown(rawItem, ["signguCd", "signguCode"]) ||
          options.signguCode,
      };
    })
    .filter((item): item is TouristConcentrationPoint => item !== null)
    .sort((a, b) => a.baseYmd.localeCompare(b.baseYmd));

  return parsed;
}

export function buildLatestConcentrationMap(
  points: TouristConcentrationPoint[]
) {
  const latestByTourist = new Map<string, TouristConcentrationPoint>();

  points.forEach((point) => {
    const key = normalizeTouristName(point.touristName);
    const current = latestByTourist.get(key);
    if (!current || current.baseYmd < point.baseYmd) {
      latestByTourist.set(key, point);
    }
  });

  return latestByTourist;
}

export function toWeeklyAndMonthlySeries(points: TouristConcentrationPoint[]) {
  const sortedPoints = [...points].sort((a, b) =>
    a.baseYmd.localeCompare(b.baseYmd)
  );
  const monthly = sortedPoints.slice(-30);
  const weekly = sortedPoints.slice(-7);

  return {
    weekly,
    monthly,
  };
}

export async function fetchRelatedTouristPlaces(
  serviceKey: string,
  options: FetchRelatedTouristPlacesOptions
) {
  if (!serviceKey) {
    throw new Error("VisitKorea service key is missing.");
  }

  if (!options.areaCode || !options.signguCode || !options.keyword.trim()) {
    throw new Error("연관 관광지 조회 필수값이 누락되었습니다.");
  }

  const baseYmCandidates = buildBaseYmCandidates(options.baseYm);
  const maxCount = Math.max(1, Math.min(20, options.numOfRows ?? 10));
  const uniqueRelatedPlaces = new Map<string, RelatedTouristPlace>();

  for (const baseYm of baseYmCandidates) {
    const baseParams = new URLSearchParams({
      serviceKey: normalizeServiceKey(serviceKey),
      MobileOS: "ETC",
      MobileApp: "RouteOne",
      _type: "json",
      pageNo: `${options.pageNo ?? 1}`,
      numOfRows: `${options.numOfRows ?? 10}`,
      areaCd: options.areaCode,
      signguCd: options.signguCode,
      baseYm,
    });

    const keywordParams = new URLSearchParams(baseParams);
    keywordParams.set("keyword", options.keyword.trim());

    const keywordItems = await requestRelatedTouristPlaces(
      TOUR_RELATED_TOURIST_KEYWORD_BASE_URL,
      keywordParams
    );
    const keywordParsed = parseRelatedTouristPlaces(keywordItems, {
      areaCode: options.areaCode,
      signguCode: options.signguCode,
      keyword: options.keyword.trim(),
      baseYm,
    });

    mergeRelatedTouristPlaces(uniqueRelatedPlaces, keywordParsed);

    if (uniqueRelatedPlaces.size >= maxCount) {
      return [...uniqueRelatedPlaces.values()]
        .sort(sortRelatedTouristPlaces)
        .slice(0, maxCount);
    }

  }

  return [...uniqueRelatedPlaces.values()]
    .sort(sortRelatedTouristPlaces)
    .slice(0, maxCount);
}

export function normalizeTouristPlaceNameForMatch(placeName: string) {
  return normalizeTouristName(placeName);
}
