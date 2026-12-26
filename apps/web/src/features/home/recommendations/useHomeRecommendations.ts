import { useEffect, useRef, useState } from "react";
import { queryOptions, useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { saveHomeSnapshot, useHomeCacheReady } from "../homePublicCache";
import { useNavigate, useSearchParams } from "react-router-dom";
import { GANGWON_ONLY, getServiceArea, resolveServiceRegion, type ServiceAreaId } from "@/data/serviceAreas";
import { selectExploreRegion } from "@/features/service-area/serviceAreaSelection";
import { findServiceRegionAtLocation } from "@/features/home/map/serviceRegionSelection";
import { HomeTourCoursesByDistrictsDocument, HomeTourCoursesDocument } from "@/generated/graphql";
import { serviceRegionBoundariesQueryOptions } from "@/hooks/useServiceRegionBoundaries";
import { useTourCourseDescription, useTourCourseTitle } from "@/hooks/useTourCourseLocalization";
import { createMapSheetPlaceFromAttraction, resolveMarkerType } from "@/lib/gangwonAttractionMap";
import { requestGraphQL } from "@/lib/graphqlClient";
import { CAFE_LCLS_CODE } from "@/lib/placeCategory";
import { localizeTourPlaces } from "@/lib/placeLocalization";
import { resolveTourCourseStopTitle } from "@/lib/tourCourseStopOverrides";
import { fetchTourCourseFacts, fetchTourCourseOverview, fetchTourCourseStopPlace, fetchTourCourseStops } from "@/lib/visitKoreaTourApi";
import { TOUR_API_SERVICE_KEY } from "@/pages/HomePage.constants";
import { useAppLanguageStore, type AppLanguage } from "@/stores/appLanguageStore";
import { useHomeExploreStore } from "@/stores/homeExploreStore";
import { useMapSheetStore, type MapSheetCourseStopDescription } from "@/stores/mapSheetStore";
import { usePlaceCartStore } from "@/stores/placeCartStore";
import { useRouteEditFlowStore } from "@/stores/routeEditFlowStore";
import { useUiToastStore } from "@/stores/uiToastStore";
import { useEffectiveServiceArea, useServiceAreaStore } from "@/stores/serviceAreaStore";
import type { MapSheetPlace } from "@/types/place";
import { prepareCourseStart, type StartHomeCourse } from "./homeCourseStart";
import {
  courseScenery,
  createHomeSelectionParams,
  findTourCourseRegion,
  formatTourCourseMeasurement,
  loadAvailableHomeCoursePage,
  readHomeSelection,
  type CourseCursor,
  type HomeTourCourse,
} from "./homeRecommendations";

const COURSE_DETAIL_STALE_TIME = 60 * 60 * 1000;
// 방문 순서와 표시명 보정 전의 구성 및 저장된 방문지 목록을 재사용하지 않는다.
const COURSE_STOPS_VERSION = 3;

/** 목록의 대체 사진과 상세의 방문 순서가 코스별 요청과 결과를 공유한다. */
function homeCourseItineraryOptions(courseId: string) {
  return queryOptions<Awaited<ReturnType<typeof fetchTourCourseStops>>>({
    queryKey: ["home-official-tour-course-itinerary", courseId, COURSE_STOPS_VERSION],
    staleTime: query => query.state.data?.length ? COURSE_DETAIL_STALE_TIME : 0,
    retry: false,
    queryFn: ({ signal }) => fetchTourCourseStops(TOUR_API_SERVICE_KEY, courseId, signal),
  });
}

/** 다른 코스에도 등장하는 방문지의 원본을 재사용한다. */
function homeCoursePlaceOptions(contentId: string) {
  return queryOptions<Awaited<ReturnType<typeof fetchTourCourseStopPlace>>>({
    queryKey: ["home-official-tour-course-place", contentId],
    staleTime: query => query.state.data && "attraction" in query.state.data ? COURSE_DETAIL_STALE_TIME : 0,
    retry: false,
    queryFn: ({ signal }) => fetchTourCourseStopPlace(TOUR_API_SERVICE_KEY, contentId, signal),
  });
}

function getCourseStopContentIds(stops: { contentId: string }[]) {
  return [...new Set(stops.map(({ contentId }) => contentId).filter((id) => /^\d+$/.test(id)))];
}

/** 코스 상세에서 방문지의 서비스 지역을 검증한다. 코드가 없을 때만 행정 경계를 조회한다. */
async function loadCoursePlace(client: ReturnType<typeof useQueryClient>, contentId: string) {
  const place = await client.fetchQuery(homeCoursePlaceOptions(contentId));
  if (!place || "unavailable" in place || !GANGWON_ONLY) return place;
  const outside = { unavailable: "region" as const, title: place.attraction.title };
  if (/^\d{5}$/.test(place.adminCode)) return place.adminCode.startsWith("51") ? place : outside;
  if (place.areaCode) return place.areaCode === getServiceArea("gangwon").tourAreaCode ? place : outside;
  const boundaries = await client.ensureQueryData(serviceRegionBoundariesQueryOptions);
  return findServiceRegionAtLocation(place.attraction, boundaries) ? place : outside;
}

/** 관광공사 이미지 서버의 HTTP 주소를 앱에서도 열리는 HTTPS 주소로 바꾼다. */
function normalizeCourseCoverUrl(image?: string) {
  return image?.trim().replace(/^http:\/\/tong\.visitkorea\.or\.kr\//i, "https://tong.visitkorea.or.kr/") ?? "";
}

/** 지역별 목록은 코스 기본 정보만 사용하고, 상세 링크는 원본 페이지에서 선택한 ID를 복원한다. */
export function useHomeRecommendations() {
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const defaultArea = useEffectiveServiceArea();
  const language = useAppLanguageStore(state => state.language);
  const selection = readHomeSelection(params) ?? {
    areaId: defaultArea.id,
    regionCodes: [],
  };
  const { regionCodes } = selection;
  const resultScope = `${selection.areaId}:${regionCodes.join(",")}`;
  const area = getServiceArea(selection.areaId);
  const selectedRegions = area.regions.filter(({ sigunguCode }) => regionCodes.includes(sigunguCode));
  const region = selectedRegions.length === 1 ? selectedRegions[0] : null;
  const exploreRegionCode = useHomeExploreStore(state => state.exploreAreaId === area.id ? state.selectedSigunguCode : null);
  const savedRegionCode = useServiceAreaStore(state => state.selectedAreaId === area.id ? state.selectedRegionCode : null);
  // 지도는 선택 범위 안에서 기존 탐색 지역을 우선하고, 없으면 첫 번째 지역을 연다.
  const mapCandidates = selectedRegions.length ? selectedRegions : area.regions;
  const mapRegion = mapCandidates.find(({ sigunguCode }) =>
    sigunguCode === (exploreRegionCode ?? savedRegionCode)
  ) ?? selectedRegions[0] ?? area.defaultRegion;
  // 방문지를 미리 검증해 일부 코스가 빠진 이전 목록과 구분한다.
  const listKey = ["home-official-tour-courses", "summary", selection.areaId, regionCodes] as const;
  const listReady = useHomeCacheReady(listKey);
  // 같은 원본 페이지에서 여러 묶음을 꺼낼 때 목록과 진행 중인 요청을 공유한다.
  const sourcePageOptions = (page: number) => queryOptions({
    queryKey: ["home-course-source", resultScope, page],
    staleTime: COURSE_DETAIL_STALE_TIME,
    retry: false,
    queryFn: async () => {
      const variables = { areaCode: area.tourAreaCode, page };
      const options = { authToken: null, maxRetryCount: 0 };
      const result = regionCodes.length > 1
        ? await requestGraphQL(HomeTourCoursesByDistrictsDocument, { ...variables, sigunguCodes: regionCodes }, options)
        : await requestGraphQL(HomeTourCoursesDocument, { ...variables, sigunguCode: regionCodes[0] }, options);
      return result.homeTourCourses;
    },
  });
  const loadSource = (page: number) => queryClient.fetchQuery(sourcePageOptions(page));
  const query = useInfiniteQuery({
    queryKey: listKey,
    enabled: listReady,
    initialPageParam: 1 as CourseCursor,
    queryFn: async ({ pageParam, signal }) => {
      const page = await loadAvailableHomeCoursePage(pageParam, loadSource, signal);
      if (pageParam === 1) {
        void saveHomeSnapshot(listKey, { pages: [page], pageParams: [1] });
      }
      return page;
    },
    getNextPageParam: lastPage => lastPage.nextPage,
    staleTime: COURSE_DETAIL_STALE_TIME,
    refetchOnWindowFocus: false,
    gcTime: 0,
    retry: 1,
  });
  const pages = query.data?.pages ?? [];
  const courses = Array.from(new Map(pages.flatMap(({ courses }) =>
    courses.map(course => [course.id, course] as const)
  )).values(), course => ({
    ...course,
    district: region?.label,
    scenery: courseScenery(course.title),
  }));

  // 더 보기에서 연 코스도 원본 페이지 하나만 확인한다.
  const courseId = params.get("course");
  const sourcePage = Number(params.get("coursePage"));
  const current = courses.find(course => course.id === courseId);
  const restored = useQuery({
    queryKey: ["home-course-restore", resultScope, sourcePage, courseId],
    enabled: !!courseId && !current && Number.isSafeInteger(sourcePage) && sourcePage >= 1,
    queryFn: async () => {
      const source = await loadSource(sourcePage);
      const course = source.courses.find(item => item.id === courseId);
      return course ? { ...course, sourcePage } : null;
    },
    staleTime: COURSE_DETAIL_STALE_TIME,
    retry: false,
  });
  const selectedCourse = current ?? restored.data ?? undefined;

  /** 시·도가 바뀌면 새 시·도 전체를 즉시 조회하고 지도의 시작 지역도 맞춘다. */
  const selectArea = (areaId: ServiceAreaId) => {
    if (areaId === area.id) return;
    const saved = useServiceAreaStore.getState();
    const regionCode = saved.selectedAreaId === areaId ? saved.selectedRegionCode : null;
    selectExploreRegion(areaId, regionCode ?? undefined);
    setParams(createHomeSelectionParams({ areaId, regionCodes: [] }), { replace: true });
  };
  /** 같은 시·도 안에서 선택을 바꾸고, 모두 해제하면 시·도 전체를 조회한다. */
  const selectRegions = (nextCodes: string[]) => {
    if (nextCodes.length === regionCodes.length && nextCodes.every((code) => regionCodes.includes(code))) return;
    const nextMapCode = nextCodes.length && !nextCodes.includes(mapRegion.sigunguCode)
      ? nextCodes[0] : mapRegion.sigunguCode;
    selectExploreRegion(area.id, nextMapCode);
    setParams(createHomeSelectionParams({ areaId: area.id, regionCodes: nextCodes }), { replace: true });
  };
  /** 추천 장소의 전체 화면 상세를 열고 해당 코스에서 받은 방문지 설명을 함께 전달한다. */
  const openPlace = (place: MapSheetPlace, courseStopDescription: MapSheetCourseStopDescription) => {
    const origin = region ?? resolveServiceRegion(null, place.signguCode)?.region ?? mapRegion;
    useMapSheetStore.getState().openSheet(place, {
      mode: "full-popup",
      courseStopDescription,
      fallbackDirectionOrigin: { coordinates: origin.center, label: origin.label, isCurrentLocation: false },
    });
  };
  /** 지도에는 시·군·구를 적용하고, URL에는 홈으로 돌아올 때 복원할 추천 범위를 남긴다. */
  const prepareMap = () => selectExploreRegion(area.id, mapRegion.sigunguCode);
  const mapHref = `/home/map?${createHomeSelectionParams(selection)}`;

  /** 현재 카트와 별개로 작성한 일정은 이어서 만들기로 열어 장소와 저장 대상을 유지한다. */
  const startCourse: StartHomeCourse = ({ places, notice }, choice) => {
    const target = prepareCourseStart(places, language, choice);
    if (!target) return;
    const firstStopRegion = area.regions.find(({ adminCode }) => adminCode === places[0]?.signguCode);
    selectExploreRegion(area.id, (region ?? firstStopRegion ?? mapRegion).sigunguCode);
    useRouteEditFlowStore.getState().clearAppendTarget();
    if (target === "cart") usePlaceCartStore.getState().openSavedList();
    navigate(target === "resume" ? `${mapHref}&resumeDraft=1` : mapHref, { replace: params.has("course") });
    if (notice) useUiToastStore.getState().showToast(notice);
  };

  return {
    selection, area, selectedRegions, language, resultScope,
    query, courses, selectedCourse,
    mapHref,
    actions: { selectArea, selectRegions, openPlace, prepareMap, startCourse },
  };
}

/** 공식 사진이 없는 카드만 구성 정보에서 사진을 찾고, 개별 장소 상세는 코스를 열 때까지 조회하지 않는다. */
export function useHomeCourseCover(course: HomeTourCourse, language: AppLanguage, immediate = false) {
  const coverRef = useRef<HTMLSpanElement>(null);
  const [isNearViewport, setIsNearViewport] = useState(() => immediate || typeof IntersectionObserver === "undefined");
  const [failedImages, setFailedImages] = useState<string[]>([]);
  const officialImage = normalizeCourseCoverUrl(course.image);
  const courseImage = failedImages.includes(officialImage) ? "" : officialImage;

  useEffect(() => {
    const cover = coverRef.current;
    if (!cover || isNearViewport) return;

    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      setIsNearViewport(true);
      observer.disconnect();
    }, { rootMargin: "320px 0px" });
    observer.observe(cover);
    return () => observer.disconnect();
  }, [isNearViewport]);

  // 상세에서는 useHomeCourseStops가 같은 쿼리를 실행하므로 여기서는 결과만 구독한다.
  const itinerary = useQuery({
    ...homeCourseItineraryOptions(course.id),
    enabled: !immediate && !courseImage,
    refetchOnWindowFocus: false,
  });
  const image = courseImage || itinerary.data
    ?.map(stop => normalizeCourseCoverUrl(stop.image))
    .find(url => url && !failedImages.includes(url));

  const title = useTourCourseTitle(course.id, course.title, language, isNearViewport);
  return {
    coverRef, title, image, failedImages,
    markImageFailed: (image: string) => setFailedImages(previous => [...previous, image]),
  };
}

/** 코스를 열었을 때만 소개와 거리·시간·테마를 조회한다. */
export function useHomeCoursePreview(course: HomeTourCourse, language: AppLanguage) {
  const cover = useHomeCourseCover(course, language, true);
  // 상세를 닫았다 바로 다시 열어도 진행 중인 두 요청을 공유한다. 각 요청의 시간 제한은 TourAPI에서 적용한다.
  const overview = useQuery({
    queryKey: ["home-official-tour-course-overview", course.id],
    staleTime: COURSE_DETAIL_STALE_TIME,
    retry: false,
    queryFn: () => fetchTourCourseOverview(TOUR_API_SERVICE_KEY, course.id),
  });
  const facts = useQuery({
    queryKey: ["home-official-tour-course-facts", course.id],
    staleTime: COURSE_DETAIL_STALE_TIME,
    retry: false,
    queryFn: () => fetchTourCourseFacts(TOUR_API_SERVICE_KEY, course.id),
  });
  const courseKey = `tour-course:${course.id}`;
  const description = useTourCourseDescription(`${courseKey}:overview`, overview.data ?? "", language);
  const distance = useTourCourseDescription(
    `${courseKey}:distance`, formatTourCourseMeasurement(facts.data?.distance ?? "", language), language,
  );
  const duration = useTourCourseDescription(
    `${courseKey}:duration`, formatTourCourseMeasurement(facts.data?.duration ?? "", language), language,
  );
  const sourceTheme = facts.data?.theme ?? "";
  const themeText = language === "en" && sourceTheme === "자연여행"
    ? "Nature travel"
    : sourceTheme;
  const theme = useTourCourseDescription(`${courseKey}:theme`, themeText, language);

  return { ...cover, description, distance, duration, theme };
}

export type CourseVisit = {
  title: string;
  image?: string;
  unavailable?: "location" | "region" | "details";
  address?: string;
  place: MapSheetPlace | null;
  description: MapSheetCourseStopDescription;
};

/** 펼친 코스의 방문지를 순서대로 정리한다. 영어 모드에서는 첫 조회부터 이름과 주소 번역을 기다린다. */
export function useHomeCourseStops(courseId: string, language: AppLanguage, enabled: boolean) {
  const queryClient = useQueryClient();
  const key = ["home-official-tour-course-stops", courseId, language, COURSE_STOPS_VERSION] as const;
  const ready = useHomeCacheReady(key, enabled);
  return useQuery<CourseVisit[]>({
    queryKey: key,
    enabled: enabled && ready,
    staleTime: query => {
      const visits = query.state.data;
      return visits?.length && visits.every(visit => visit.place) ? COURSE_DETAIL_STALE_TIME : 0;
    },
    retry: 1,
    queryFn: async ({ signal }) => {
      const stops = await queryClient.fetchQuery(homeCourseItineraryOptions(courseId));
      signal.throwIfAborted();
      const contentIds = getCourseStopContentIds(stops);
      const results = await Promise.all(contentIds.map(id => loadCoursePlace(queryClient, id)));
      signal.throwIfAborted();
      // 상세 요청 오류는 재시도 화면으로 보내고, 정상 응답에서 확인되지 않은 장소만 순서에 남긴다.
      const entries = new Map(contentIds.map((id, index) => [id, results[index]]));
      const places = results.filter(entry => entry !== null && "attraction" in entry);
      const localized = await localizeTourPlaces(
        places.map(({ attraction }) => attraction),
        language,
        { waitForFresh: true },
      );
      signal.throwIfAborted();
      const localizedById = new Map(localized.map((attraction) => [attraction.id, attraction]));
      // 지역 코드가 없는 방문지를 펼칠 때만 경계 데이터로 소속 지역을 보완한다.
      const needsBoundary = places.some((place) => !findTourCourseRegion(place));
      const boundaries = needsBoundary
        ? await queryClient.ensureQueryData(serviceRegionBoundariesQueryOptions).catch(() => undefined)
        : undefined;

      const details = stops.map<CourseVisit>((stop, index) => {
        const description = {
          contentId: `tour-course:${courseId}:stop:${index}:${stop.contentId}`,
          text: stop.description,
        };
        const entry = entries.get(stop.contentId);
        if (!entry || "unavailable" in entry) {
          return {
            title: resolveTourCourseStopTitle(courseId, stop, entry?.title),
            address: entry && "address" in entry ? entry.address : undefined,
            unavailable: entry?.unavailable ?? "details",
            place: null,
            description,
          };
        }

        const attraction = localizedById.get(stop.contentId) ?? entry.attraction;
        const location = findTourCourseRegion(entry) ?? (boundaries && findServiceRegionAtLocation(attraction, boundaries));
        const place = createMapSheetPlaceFromAttraction({
          attraction: { ...attraction, firstImage: attraction.firstImage || stop.image },
          markerType: resolveMarkerType(attraction, { [CAFE_LCLS_CODE]: "카페" }),
          areaCode: location?.area.tatsAreaCode ?? "",
          signguCode: location?.region.adminCode ?? "",
          touristTrendName: entry.attraction.title,
          topRank: null,
        });
        const translatedTitle = attraction.title !== entry.attraction.title ? attraction.title : "";
        const image = normalizeCourseCoverUrl(stop.image || attraction.firstImage || attraction.secondImage);
        const title = translatedTitle || resolveTourCourseStopTitle(courseId, stop, entry.attraction.title) || place.title;
        return { image, title, place, description };
      });
      signal.throwIfAborted();
      void saveHomeSnapshot(key, details);
      return details;
    },
  });
}
