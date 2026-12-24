/** 홈 추천·지도·내 루트·공유 루트·내 정보의 본문과 하단 탭을 연결한다. 홈 지도만 전체 높이를 사용한다. */
import { getLikedRoutesOrigin, LIKED_ROUTES_PATH } from "@/features/shared-route/likedRoutesNavigation";
import { Link, Outlet, useLocation } from "react-router-dom";
import { LuBookOpen, LuHouse, LuLuggage, LuMap, LuUser } from "react-icons/lu";
import { getServiceArea } from "@/data/serviceAreas";
import { createHomeSelectionParams, readHomeSelection } from "@/features/home/recommendations/homeRecommendations";
import { selectExploreRegion } from "@/features/service-area/serviceAreaSelection";
import { useAppLanguageStore } from "@/stores/appLanguageStore";
import { useHomeExploreStore } from "@/stores/homeExploreStore";
import { useEffectiveServiceArea, useServiceAreaStore } from "@/stores/serviceAreaStore";

const tabs = [
  { to: "/home", ko: "홈", en: "Home", icon: LuHouse },
  { to: "/home/map", ko: "지도", en: "Map", icon: LuMap },
  { to: "/my-route", ko: "내 여행", en: "My Trips", icon: LuLuggage },
  { to: "/shared-route", ko: "둘러보기", en: "Explore", icon: LuBookOpen },
  { to: "/me", ko: "마이", en: "Profile", icon: LuUser },
];

function BottomTabLayout() {
  const language = useAppLanguageStore(state => state.language);
  const { pathname, search } = useLocation();
  const area = useEffectiveServiceArea();
  const isHome = pathname === "/home";
  const isMap = pathname === "/home/map";
  const selection = (isHome || isMap ? readHomeSelection(new URLSearchParams(search)) : null) ??
    { areaId: area.id, regionCodes: [] };
  const selectionSearch = createHomeSelectionParams(selection).toString();

  // 추천 범위는 URL에 남기고 지도는 그 안의 기존 탐색 지역이나 첫 지역에서 연다.
  const prepareMap = () => {
    const { areaId, regionCodes } = selection;
    const explore = useHomeExploreStore.getState();
    const saved = useServiceAreaStore.getState();
    const current = explore.exploreAreaId === areaId ? explore.selectedSigunguCode
      : saved.selectedAreaId === areaId ? saved.selectedRegionCode : null;
    const code = current && (!regionCodes.length || regionCodes.includes(current))
      ? current : regionCodes[0] ?? getServiceArea(areaId).defaultRegion.sigunguCode;
    selectExploreRegion(areaId, code);
  };

  const isLikedList = pathname === LIKED_ROUTES_PATH;
  const isTripHistory = pathname === "/me/routes" && new URLSearchParams(search).get("from") === "my-route";
  const tabPath = isLikedList ? getLikedRoutesOrigin(search) : isTripHistory ? "/my-route" : pathname;
  const activeIndex = tabs.findIndex(({ to }) =>
    tabPath === to || (to !== "/home" && tabPath.startsWith(to + "/"))
  );
  const isPrimaryTabPage =
    pathname === "/my-route" ||
    pathname === "/shared-route" ||
    pathname === "/me";
  const shouldSlideInPage = isLikedList || pathname === "/home/language" || pathname.startsWith("/me/");
  return (
    <div className={`relative h-dvh overflow-hidden bg-paper text-slate-900 [--bottom-tab-offset:calc(4rem+1px+max(0.25rem,env(safe-area-inset-bottom)))] dark:bg-slate-950 dark:text-slate-100`}>
      <main className="absolute inset-x-0 top-0 bottom-[var(--bottom-tab-offset)]">
        <div
          className={
            isMap
              ? "h-full"
              : "scrollbar-hide h-full overflow-x-hidden overflow-y-auto"
          }
        >
          <div
            key={pathname}
            className={
              isHome || isMap
                ? "h-full"
                : `mx-auto h-full min-h-0 w-full ${pathname === "/shared-route" ? "max-w-3xl" : "max-w-md"} px-5 pt-[calc(env(safe-area-inset-top)+0.75rem)] ${
                    isPrimaryTabPage ? "pb-0" : "pb-3"
                  } ${
                    shouldSlideInPage ? "route-page-slide-enter" : ""
                  }`
            }
          >
            <Outlet />
          </div>
        </div>
      </main>

      <nav className={`fixed inset-x-0 bottom-0 z-40 border-t border-brand-700/10 bg-paper px-2 pb-[max(0.25rem,env(safe-area-inset-bottom))] dark:border-slate-800 dark:bg-slate-950`}>
        <div className="relative mx-auto w-full max-w-md">
          {activeIndex >= 0 && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-2 flex w-1/5 justify-center motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-out"
              style={{ transform: `translateX(${activeIndex * 100}%)` }}
            >
              <span className="h-8 w-12 rounded-full bg-brand-100 dark:bg-brand-400/20" />
            </div>
          )}
          <ul className="masil-tabs relative grid grid-cols-5">
            {tabs.map((tab, index) => (
              <li key={tab.to} className="min-w-0">
                <Link
                  aria-current={index === activeIndex ? "page" : undefined}
                  to={tab.to === "/home" || tab.to === "/home/map"
                    ? { pathname: tab.to, search: selectionSearch }
                    : tab.to}
                  onClick={isHome && tab.to === "/home/map" ? prepareMap : undefined}
                  className={
                    `flex h-16 min-w-0 flex-col items-center justify-center rounded-md text-xs transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 dark:focus-visible:outline-brand-300 ${
                      index === activeIndex
                        ? "font-bold text-brand-700 [&_svg]:stroke-[2.25] dark:text-brand-200"
                        : "font-medium text-slate-600 hover:bg-brand-100 hover:text-brand-700 dark:hover:bg-slate-800 dark:text-slate-400 dark:hover:text-brand-200"
                    }`
                  }
                >
                  <span className="grid h-8 w-12 place-items-center rounded-full text-[21px] leading-none transition-colors">
                    <tab.icon aria-hidden="true" />
                  </span>
                  <span className="whitespace-nowrap text-[11px] min-[360px]:text-xs leading-4">
                    {tab[language]}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </nav>
    </div>
  );
}

export default BottomTabLayout;
