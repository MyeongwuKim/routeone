import type { AppLanguage } from "@/stores/appLanguageStore";

const copy = {
  ko: {
    brand: "마실",
    previous: "이전 코스", next: "다음 코스", moreIdeas: "추천 여행 코스",
    allThemes: "테마 전체", filters: ["전체", "바다", "숲·산", "강·호수"], clearTheme: "전체 보기",
    noTheme: (theme: string) => `불러온 코스 중에는 ${theme} 테마가 없어요`,
    alternatives: "이 지역의 다른 코스", searchMore: (theme: string) => `${theme} 코스 더 찾기`,
    regionTitle: "어디로 갈까요?", area: "시·도", region: "시·군·구 (선택)", allRegions: "전체 시·군·구",
    selectedDistrictCount: (count: number) => `${count}곳 선택`,
    map: "지도에서 찾기", backHome: "홈으로",
    results: "추천 코스", resultDescription: "코스를 누르면 방문 순서를 볼 수 있어요.", backToTop: "맨 위로",
    courseCount: (count: number, hasMore: boolean) => `${hasMore ? "현재 " : "총 "}${count.toLocaleString("ko-KR")}개`,
    moreCourses: "코스 더 보기",
    cached: "업데이트하지 못해 이전 정보를 표시해요.",
    moreLoading: "불러오는 중…", moreRetry: "다시 시도", moreError: "다음 코스를 불러오지 못했어요.",
    loading: "여행 코스를 불러오고 있어요", error: "코스를 불러오지 못했어요", retry: "다시 불러오기",
    errorDescription: "지도에서 여행지를 직접 찾을 수도 있어요.",
    empty: "이 지역에는 아직 추천 코스가 없어요", emptyDescription: "다른 지역을 선택하거나 지도에서 장소를 찾아보세요.",
    courseOpen: "코스 보기", courseOverview: "코스 소개", courseItinerary: "방문 순서", placeDetails: "장소 상세 보기",
    courseStopCount: (count: number) => `방문지 ${count}곳`,
    unnamedStop: "이름이 없는 방문지",
    unavailable: {
      details: "이 방문지는 코스에만 소개되어 있어요. 별도의 장소 정보와 지도 위치는 제공되지 않아요.",
      location: "정확한 위치를 확인할 수 없어 지도에 표시하지 않았어요.",
      region: "강원 지역 안에 있는지 확인할 수 없어 지도에 표시하지 않았어요.",
    },
    startCourse: "코스 전체 담기",
    stopsLoading: "방문지 정보를 불러오는 중…", stopsError: "방문지를 불러오지 못했어요",
    stopsEmpty: "이 코스에 등록된 방문지가 없어요.",
    stopsIncomplete: "모든 방문지의 위치가 확인된 코스만 담을 수 있어요.",
    source: "여행 코스 정보 · 한국관광공사", mapRegion: "이 지역 지도 보기",
    courseDistance: "총거리", courseDuration: "소요시간", courseTheme: "테마",
  },
  en: {
    brand: "Masil",
    previous: "Previous course", next: "Next course", moreIdeas: "More trip ideas",
    allThemes: "All themes", filters: ["All", "Sea", "Forest", "Lakes"], clearTheme: "View all themes",
    noTheme: (theme: string) => `No ${theme.toLowerCase()} matches in these courses`,
    alternatives: "Other local courses", searchMore: (theme: string) => `Find more · ${theme}`,
    regionTitle: "Choose a destination", area: "Province / city", region: "Districts (optional)", allRegions: "All districts",
    selectedDistrictCount: (count: number) => `${count} districts selected`,
    map: "Explore the map", backHome: "Home",
    results: "Courses for you", resultDescription: "View each course’s introduction and stops.", backToTop: "Back to top",
    courseCount: (count: number, hasMore: boolean) => `${count.toLocaleString("en-US")} ${count === 1 ? "course" : "courses"}${hasMore ? " loaded" : ""}`,
    moreCourses: "Show more courses",
    cached: "Couldn’t refresh. Showing saved results.",
    moreLoading: "Loading…", moreRetry: "Try again", moreError: "We couldn’t load the next courses.",
    loading: "Loading travel courses", error: "We couldn’t load the courses", retry: "Try again",
    errorDescription: "Please try again, or find places on the map.",
    empty: "No courses found in this region", emptyDescription: "Choose another region or explore the map.",
    courseOpen: "View course", courseOverview: "About this course", courseItinerary: "Itinerary", placeDetails: "View place details",
    courseStopCount: (count: number) => `${count} ${count === 1 ? "stop" : "stops"}`,
    unnamedStop: "Unnamed stop",
    unavailable: {
      details: "This stop is listed in the itinerary, but separate place details and a map location aren’t available.",
      location: "We couldn’t confirm the exact location, so this stop isn’t shown on the map.",
      region: "We couldn’t confirm that this stop is in Gangwon, so it isn’t shown on the map.",
    },
    startCourse: "Start with this course",
    stopsLoading: "Loading course stops", stopsError: "We couldn’t load the stops",
    stopsEmpty: "This course has no listed stops.",
    stopsIncomplete: "Every stop needs a location before you can add this course to your trip.",
    source: "Travel courses · Korea Tourism Organization", mapRegion: "See this area on the map",
    courseDistance: "Total distance", courseDuration: "Duration", courseTheme: "Theme",
  },
};

/** 홈 추천 화면의 문구만 현재 앱 언어로 반환한다. 장소명과 지역명 번역은 기존 표시 체계를 사용한다. */
export function getHomeRecommendationText(language: AppLanguage) {
  return copy[language];
}
export type HomeRecommendationText = ReturnType<typeof getHomeRecommendationText>;
