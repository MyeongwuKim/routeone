import { DropdownSelect } from "@/components/inputs";
import AppStatusIcon from "@/components/feedback/AppStatusIcon";
import MasilSymbol from "@/components/feedback/MasilSymbol";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { MdArrowForward, MdArrowUpward, MdErrorOutline, MdExpandMore, MdLanguage, MdMap, MdRefresh } from "react-icons/md";
import { LuCheck, LuLayoutGrid, LuMountain, LuWaves, LuSailboat, LuSearch } from "react-icons/lu";
import HomeRecommendationForm from "@/features/home/recommendations/HomeRecommendationForm";
import HomeCourseStack from "@/features/home/recommendations/HomeCourseStack";
import HomeRecommendedCourseCard from "@/features/home/recommendations/HomeRecommendedCourseCard";
import HomeCourseDetailsDialog from "@/features/home/recommendations/HomeCourseDetailsDialog";
import type { StartHomeCourse } from "@/features/home/recommendations/homeCourseStart";
import { GANGWON_ONLY } from "@/data/serviceAreas";
import RouteCheckoutResumeCard from "@/features/route-checkout/components/RouteCheckoutResumeCard";
import { getHomeRecommendationText, type HomeRecommendationText } from "@/features/home/recommendations/homeRecommendationText";
import { useHomeCoursePreview, useHomeRecommendations } from "@/features/home/recommendations/useHomeRecommendations";
import { HOME_RECOMMENDATIONS_ANCHOR, type HomeTourCourse } from "@/features/home/recommendations/homeRecommendations";
import { useAuthSession } from "@/hooks/useAuthSession";
import { useLoginRequest } from "@/hooks/useLoginRequest";
import { useUiText } from "@/lib/uiText";
import type { AppLanguage } from "@/stores/appLanguageStore";
import type { MapSheetCourseStopDescription } from "@/stores/mapSheetStore";
import type { MapSheetPlace } from "@/types/place";

const themeIcons = [LuLayoutGrid, LuWaves, LuMountain, LuSailboat];
const courseGridClassName = "grid grid-cols-2 gap-x-4 gap-y-7 px-5 sm:grid-cols-3 sm:px-8";
type CourseListProps = {
  courses: HomeTourCourse[];
  missingTheme?: string;
  clearTheme: () => void;
  language: AppLanguage;
  text: HomeRecommendationText;
  hasMore: boolean;
  isLoadingMore: boolean;
  loadMoreFailed: boolean;
  onLoadMore: () => void;
  onBackToTop: () => void;
};

type CoursePageProps = {
  course: HomeTourCourse;
  language: AppLanguage;
  text: HomeRecommendationText;
  onPlaceSelect: (place: MapSheetPlace, courseStopDescription: MapSheetCourseStopDescription) => void;
  onStartCourse: StartHomeCourse;
};

type HomeRecommendationPageProps = {
  onReady: () => void;
};

/** 목록의 스크롤을 보존하면서 URL의 코스 ID에 맞춰 상세 페이지를 연다. */
function CoursePage({ course, language, text, onPlaceSelect, onStartCourse }: CoursePageProps) {
  const preview = useHomeCoursePreview(course, language);
  const navigate = useNavigate();
  const location = useLocation();
  const close = () => {
    if (location.state?.fromMagazine) navigate(-1);
    else {
      const params = new URLSearchParams(location.search);
      params.delete("course");
      params.delete("coursePage");
      navigate({ search: params.toString() }, { replace: true });
    }
  };
  return <HomeCourseDetailsDialog courseId={course.id} language={language} text={text} preview={preview} onClose={close} onPlaceSelect={onPlaceSelect} onStartCourse={onStartCourse} />;
}

/** 표지 하나와 남은 코스 목록을 분리하고, 다음 페이지를 붙일 때 선택한 표지를 유지한다. */
function HomeRecommendationCourseList(props: CourseListProps) {
  const { courses, language, text, hasMore, isLoadingMore, loadMoreFailed, onLoadMore } = props;
  const [params, setParams] = useSearchParams();
  // 지역·테마별로 더 보기를 누른 목록에서만 마지막 페이지 도착을 알린다.
  const [requestedMore, setRequestedMore] = useState(false);
  const showEnd = requestedMore && !hasMore && !isLoadingMore && !loadMoreFailed && !props.missingTheme;
  const [coverId, setCoverId] = useState<string>();
  const coverRef = useRef<HTMLDivElement>(null);
  const [showBackToTop, setShowBackToTop] = useState(false);

  // 표지의 좌우 버튼을 가리지 않도록 카드 전체가 위로 벗어난 뒤에만 표시한다.
  useEffect(() => {
    const cover = coverRef.current;
    if (!cover) return;
    const observer = new IntersectionObserver(entries => {
      const entry = entries.at(-1);
      if (entry) setShowBackToTop(!entry.isIntersecting && entry.boundingClientRect.bottom <= (entry.rootBounds?.top ?? 0));
    });
    observer.observe(cover);
    return () => observer.disconnect();
  }, []);

  const handleLoadMore = () => {
    setRequestedMore(true);
    onLoadMore();
  };
  const current = Math.max(0, courses.findIndex(course => course.id === coverId));
  const change = (step: number) => setCoverId(courses[(current + step + courses.length) % courses.length].id);
  const onOpen = (id: string) => {
    const next = new URLSearchParams(params);
    next.set("course", id);
    next.set("coursePage", String(courses.find(course => course.id === id)?.sourcePage ?? 1));
    setParams(next, { state: { fromMagazine: true } });
  };
  const common = { language, text, onOpen };
  return <>
    <div ref={coverRef}>
      {props.missingTheme && (
        <div className="mx-5 mt-2 flex flex-wrap items-center justify-between gap-x-3 rounded-2xl bg-brand-50 px-4 py-3 text-brand-900 sm:mx-8 dark:bg-brand-900/40 dark:text-brand-100">
          <div>
            <p className="text-xs">{text.noTheme(props.missingTheme)}</p>
            <h2 className="mt-1 text-lg font-bold">{text.alternatives}</h2>
          </div>
          <button type="button" className="inline-flex min-h-11 items-center gap-1 text-sm font-bold" onClick={props.clearTheme}>{text.clearTheme}<MdArrowForward aria-hidden /></button>
          {hasMore && <button type="button" disabled={isLoadingMore} onClick={handleLoadMore}
            className="mt-2 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-brand-700 text-sm font-bold text-white disabled:opacity-70">
            {isLoadingMore ? <AppStatusIcon compact /> : <LuSearch aria-hidden />}
            {isLoadingMore ? text.moreLoading : loadMoreFailed ? text.moreRetry : text.searchMore(props.missingTheme)}
          </button>}
          {loadMoreFailed && !isLoadingMore && <p role="status" className="mt-2 text-sm">{text.moreError}</p>}
        </div>
      )}
      <HomeCourseStack {...common} courses={courses} current={current} change={change} />
    </div>
    {courses.length > 1 && <div className="flex items-baseline justify-between gap-3 px-5 pb-4 pt-7 sm:px-8">
      <h2 className="text-xl font-bold">{text.moreIdeas}</h2>
      <span className="text-xs">{text.courseCount(courses.length, hasMore)}</span>
    </div>}
    <div id="home-recommended-courses" className={courseGridClassName}>
      {courses.filter((_, index) => index !== current).map((course, index) => (
        <HomeRecommendedCourseCard key={course.id} {...common} course={course} index={index} />
      ))}
    </div>
    {hasMore && !props.missingTheme ? <div className="mt-4 space-y-2 [overflow-anchor:none]">
      <button
        type="button"
        aria-controls="home-recommended-courses"
        disabled={isLoadingMore}
        onClick={handleLoadMore}
        className="flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl border border-brand-200 bg-white px-4 text-sm font-bold text-brand-800 enabled:hover:bg-brand-50 disabled:cursor-wait dark:border-brand-400/25 dark:bg-brand-900/40 dark:text-brand-100 dark:enabled:hover:bg-brand-900/60"
      >
        {isLoadingMore ? <AppStatusIcon compact /> : null}
        {isLoadingMore ? text.moreLoading : loadMoreFailed ? text.moreRetry : text.moreCourses}
      </button>
      {loadMoreFailed && !isLoadingMore ? <p role="status" className="text-center text-sm text-slate-500 dark:text-slate-400">{text.moreError}</p> : null}
    </div> : null}
    {showEnd && (
      <div role="status" className="mx-5 mt-7 text-center [overflow-anchor:none] sm:mx-8">
        <div aria-hidden="true" className="mb-2 flex items-center justify-center gap-3 text-brand-600 dark:text-brand-300">
          <span className="h-px w-16 bg-current opacity-25" />
          <LuCheck className="size-5" />
          <span className="h-px w-16 bg-current opacity-25" />
        </div>
        <p className="text-sm font-semibold">{text.allCoursesLoaded}</p>
        <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{text.loadedCourseTotal(courses.length)}</p>
      </div>
    )}
    {showBackToTop ? (
      <button
        type="button"
        aria-label={text.backToTop}
        title={text.backToTop}
        onClick={props.onBackToTop}
        className="fixed right-4 bottom-[calc(var(--bottom-tab-offset)+1rem)] z-30 inline-flex size-12 items-center justify-center rounded-full border border-brand-200 bg-white text-xl text-brand-800 shadow-md transition hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 sm:right-6 dark:border-brand-400/30 dark:bg-[#0f3431] dark:text-brand-100 dark:hover:bg-brand-900"
      >
        <MdArrowUpward aria-hidden="true" />
      </button>
    ) : null}
  </>;
}

/** 홈의 로그인 진입점과 누구나 볼 수 있는 지역별 공식 여행 코스를 표시한다. */
function HomeRecommendationContent({ onReady }: HomeRecommendationPageProps) {
  const { selection, area, language, resultScope, query, courses, selectedCourse, mapHref, actions } = useHomeRecommendations();
  const text = getHomeRecommendationText(language);
  const ui = useUiText();
  const { isAuthenticated } = useAuthSession();
  const requestLogin = useLoginRequest();
  const [theme, setTheme] = useState(0);
  const ThemeIcon = themeIcons[theme];
  const filtered = theme ? courses.filter(course => course.scenery?.includes(theme)) : courses;
  const isLoading = query.isPending || (query.isFetching && !query.data);
  const isError = query.isError && !courses.length;
  const homeRef = useRef<HTMLElement>(null);
  const recommendationsRef = useRef<HTMLElement>(null);
  const { hash, search } = useLocation();

  // 제목과 지역 선택이 화면에 반영되면 추천 코스 조회가 진행 중이어도 홈을 열 수 있다.
  useEffect(onReady, [onReady]);

  // 앱의 해시 라우터에서도 홈 상단 대신 추천 결과에 초점과 스크롤을 맞춘다.
  useLayoutEffect(() => {
    if (hash !== `#${HOME_RECOMMENDATIONS_ANCHOR}`) return;
    const recommendations = recommendationsRef.current;
    recommendations?.focus({ preventScroll: true });
    recommendations?.scrollIntoView({ block: "start" });
  }, [hash]);

  const handleBackToTop = () => {
    const home = homeRef.current;
    if (!home) return;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    home.focus({ preventScroll: true });
    home.scrollIntoView({ block: "start", behavior: reduceMotion ? "instant" : "smooth" });
  };

  return (
    <section ref={homeRef} tabIndex={-1} aria-label={ui.nav.home} className="min-h-full bg-brand-50 text-brand-800 focus:outline-none dark:bg-[#071718] dark:text-slate-100">
      {selectedCourse && <CoursePage key={selectedCourse.id} course={selectedCourse} language={language} text={text}
        onPlaceSelect={actions.openPlace} onStartCourse={actions.startCourse} />}
      <div className="mx-auto max-w-4xl pb-8 pt-[calc(env(safe-area-inset-top)+0.5rem)]">
        <header className="flex min-h-11 items-center justify-between gap-3 px-5 sm:px-8">
          <h1 className="flex items-center gap-2 text-[26px] font-bold">
            <svg width="38" height="34" viewBox="8 13 95 82" aria-hidden="true">
              <MasilSymbol />
            </svg>{text.brand}
          </h1>
          <div className="flex shrink-0 items-center gap-1">
            {!isAuthenticated ? (
              <button
                type="button"
                onClick={() => requestLogin("home-recommendation-header")}
                className="inline-flex min-h-11 shrink-0 items-center rounded-full px-3 text-xs font-bold text-brand-800 transition hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 dark:text-brand-200 dark:hover:bg-brand-900/40"
              >
                {ui.auth.login}
              </button>
            ) : null}
            <Link
              to={{ pathname: "/home/language", search }}
              aria-label={ui.routeShell.languageTitle}
              className="inline-flex size-11 items-center justify-center rounded-full text-xl text-brand-800 transition hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 dark:border-brand-400/25 dark:bg-brand-900/40 dark:text-brand-200 dark:hover:bg-brand-900/60"
            >
              <MdLanguage aria-hidden="true" />
            </Link>
          </div>
        </header>
        <div>
          <div className="flex flex-wrap items-center justify-between gap-x-2 px-4 pb-1 sm:px-7">
            <HomeRecommendationForm selection={selection} area={area} text={text}
              onAreaChange={id => { if (id !== area.id) setTheme(0); actions.selectArea(id); }}
              onRegionsChange={codes => {
                if (codes.length !== selection.regionCodes.length || codes.some(code => !selection.regionCodes.includes(code))) {
                  setTheme(0);
                  actions.selectRegions(codes);
                }
              }} />
            <DropdownSelect
              className="shrink-0"
              ariaLabel={theme ? `${text.courseTheme}, ${text.filters[theme]}` : text.allThemes}
              value={String(theme)}
              options={text.filters.map((label, index) => {
                const Icon = themeIcons[index];
                return { value: String(index), label, icon: <Icon aria-hidden /> };
              })}
              onChange={value => setTheme(Number(value))}
              buttonClassName="group flex min-h-11 items-center rounded-full"
              triggerContent={
                <span className={`inline-flex h-[34px] items-center gap-1.5 rounded-full border pl-3 pr-2 text-[13px] font-semibold ${theme
                  ? "border-brand-800 bg-brand-800 text-white dark:border-brand-200 dark:bg-brand-200 dark:text-brand-950"
                  : "border-brand-200 bg-white text-brand-800 dark:border-brand-400/30 dark:bg-brand-900/40 dark:text-brand-100"}`}>
                  <ThemeIcon aria-hidden className="size-4" />
                  {theme ? text.filters[theme] : text.allThemes}
                  <MdExpandMore aria-hidden className="text-lg transition-transform group-aria-expanded:rotate-180" />
                </span>
              }
            />
          </div>
          <div className="px-5"><RouteCheckoutResumeCard /></div>
          <section
            id={HOME_RECOMMENDATIONS_ANCHOR}
            ref={recommendationsRef}
            tabIndex={-1}
            aria-label={text.results}
            aria-live="polite"
            className="min-w-0 scroll-mt-[calc(env(safe-area-inset-top)+1rem)] focus:outline-none"
          >
            <div aria-busy={isLoading}>
              {isLoading ? (
                <div role="status" className="px-5 pt-8 sm:px-8">
                  <span className="sr-only">{text.loading}</span>
                  <div aria-hidden="true" className="skeleton-shimmer h-[clamp(20rem,44dvh,30rem)] rounded-[20px] bg-brand-100 dark:bg-brand-900" />
                  <div aria-hidden="true" className="mt-7 grid grid-cols-2 gap-4 sm:grid-cols-3">
                    {[0, 1, 2].map(index => (
                      <div key={index} className="skeleton-shimmer aspect-[1.6] rounded-md bg-brand-100 last:hidden sm:last:block dark:bg-brand-900" />
                    ))}
                  </div>
                </div>
              ) : courses.length > 0 ? <>
                <HomeRecommendationCourseList
                  key={`${resultScope}:${theme}`}
                  courses={filtered.length ? filtered : courses}
                  missingTheme={filtered.length ? undefined : text.filters[theme]}
                  onBackToTop={handleBackToTop}
                  clearTheme={() => setTheme(0)}
                  language={language}
                  text={text}
                  hasMore={query.hasNextPage}
                  isLoadingMore={query.isFetchingNextPage}
                  loadMoreFailed={query.isFetchNextPageError}
                  onLoadMore={() => void query.fetchNextPage({ cancelRefetch: false })}
                />
                <Link to={mapHref} onClick={actions.prepareMap} className="mx-5 mt-4 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-brand-700 [overflow-anchor:none] dark:text-brand-200">{text.mapRegion}<MdArrowForward aria-hidden="true" /></Link>
              </> : <div className="flex min-h-56 flex-col items-center justify-center rounded-2xl border border-dashed border-brand-200 px-5 py-8 text-center sm:min-h-72 dark:border-brand-400/25">
                {isError ? (
                  <span className="mb-4 flex size-14 items-center justify-center rounded-2xl bg-brand-100/70 text-3xl text-brand-700 dark:bg-brand-900/50 dark:text-brand-200">
                    <MdErrorOutline aria-hidden="true" />
                  </span>
                ) : null}
                <h2 className="text-base font-bold">{isError ? text.error : text.empty}</h2>
                <p className="mt-2 max-w-xs text-sm leading-6 text-slate-500 dark:text-slate-400">{isError ? text.errorDescription : text.emptyDescription}</p>
                {isError ? <button type="button" onClick={() => void query.refetch()} className="mx-5 mt-4 inline-flex min-h-11 items-center gap-2 rounded-full border border-brand-200 px-4 text-sm font-semibold text-brand-800 dark:text-brand-100"><MdRefresh aria-hidden="true" />{text.retry}</button> : null}
                <Link to={mapHref} onClick={actions.prepareMap} className="mt-3 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-brand-700 dark:text-brand-200"><MdMap aria-hidden="true" />{text.map}</Link>
              </div>}
            </div>
          </section>
          <p className="px-5 pt-4 text-xs text-slate-500 dark:text-slate-400">{text.source}</p>
        </div>
      </div>
    </section>
  );
}

/**
 * 진입 경로: 하단 홈 탭. 지역별 공식 여행 코스를 펼쳐 방문 순서와 장소 상세를 보거나 일정 만들기로 이동한다.
 * 지역을 바꾸면 선택 메뉴를 유지한 채 결과만 갱신한다. 기존 축제 알림 URL은 검색 조건을 유지한 채 지도로 연결한다.
 */
export default function HomeRecommendationPage({ onReady }: HomeRecommendationPageProps) {
  const [params] = useSearchParams();
  if (GANGWON_ONLY && params.has("area") && params.get("area") !== "gangwon") {
    const next = new URLSearchParams(params);
    next.set("area", "gangwon");
    next.delete("region");
    next.delete("course");
    next.delete("coursePage");
    return <Navigate to={`/home?${next}`} replace />;
  }
  if (params.has("festivalRegion")) return <Navigate to={`/home/map?${params}`} replace />;
  // 이전 홈의 도보·대중교통 선택 URL도 지역은 유지하되 지원하지 않는 이동수단 조건을 제거한다.
  if (params.has("transport")) {
    const nextParams = new URLSearchParams(params);
    nextParams.delete("transport");
    const search = nextParams.toString();
    return <Navigate to={`/home${search ? `?${search}` : ""}`} replace />;
  }
  return <HomeRecommendationContent onReady={onReady} />;
}
