/**
 * 사용 위치: 지도 탭의 지도 위 조작 영역
 * 검색·알림·담은 장소·사용법 버튼과 지역·카테고리 필터, 현재 위치 이동을 제공한다.
 */
import { useEffect, useLayoutEffect, useRef } from "react";
import {
  LuBell,
  LuCoffee,
  LuLocateFixed,
  LuLogIn,
  LuMap,
  LuMapPin,
  LuPartyPopper,
  LuSearch,
  LuShoppingBag,
  LuUtensils,
} from "react-icons/lu";
import SelectablePillButton from "@/components/inputs/SelectablePillButton";
import ServiceAreaSelect from "@/components/inputs/ServiceAreaSelect";
import { GANGWON_ONLY, type ServiceAreaId } from "@/data/serviceAreas";
import TabHelpButton from "@/components/help/TabHelpButton";
import type { SearchFilter } from "@/lib/gangwonAttractionMap";
import { useUiText } from "@/lib/uiText";
import { useHomeExploreStore } from "@/stores/homeExploreStore";

type RegionOption = {
  label: string;
  sigunguCode: string;
};

type SearchFilterOption = {
  key: SearchFilter;
  label: string;
};

type HomeMapControlsProps = {
  /** 현재 권역과 권역 변경 콜백. 시군구 목록과 함께 도 → 시 선택을 제공한다. */
  serviceAreaId: ServiceAreaId;
  onSelectServiceArea: (areaId: ServiceAreaId) => void;
  /** 사용자가 선택할 수 있는 시·군·구 이름과 코드 목록 */
  regions: ReadonlyArray<RegionOption>;
  /** 지역 버튼의 선택 상태와 가로 스크롤 위치를 결정하는 현재 시·군·구 코드 */
  selectedSigunguCode: string;
  /** 검색 버튼의 접근성 문구에 표시하는 현재 지역 이름 */
  selectedRegionLabel: string;
  /** 시·군·구 코드를 키로 갖는 예정·진행 축제 개수. 지역 버튼 배지에 표시한다. */
  festivalCountBySigunguCode: Map<string, number>;
  /** 지도 마커에 적용할 수 있는 장소 종류 필터 목록 */
  filters: ReadonlyArray<SearchFilterOption>;
  /** 현재 선택된 필터 버튼을 표시하는 장소 종류 */
  selectedFilter: SearchFilter;
  /** 담은 장소 버튼 배지에 표시할 장소 수 */
  savedPlaceCount: number;
  /** 알림 버튼 배지에 표시할 읽지 않은 알림 수 */
  unreadNotificationCount: number;
  /** true이면 담은 장소 개수 대신 로딩 표시를 보여준다. */
  isSavedPlaceCountLoading: boolean;
  /** true이면 현재 위치 버튼을 비활성화하고 조회 중 표시를 보여준다. */
  isCurrentLocationLookupPending: boolean;
  /** false이면 지도 조작이 필요한 현재 위치 버튼을 비활성화한다. */
  isMapReady: boolean;
  /** 알림 버튼을 노출할 로그인 상태 */
  isAuthenticated: boolean;

  onOpenNotifications: () => void;

  onRequestLogin: () => void;

  onOpenSearch: () => void;

  onOpenSavedList: () => void;

  onFocusCurrentLocation: () => void;

  onSelectRegion: (sigunguCode: string) => void;

  onSelectFilter: (filter: SearchFilter) => void;
};

const filterIcons = {
  all: LuMap,
  tourist: LuMapPin,
  food: LuUtensils,
  cafe: LuCoffee,
  festival: LuPartyPopper,
};

const REGION_SKELETON_WIDTHS = ["w-14", "w-20", "w-16", "w-20", "w-16"];
const FILTER_SKELETON_WIDTHS = ["w-20", "w-24", "w-24", "w-20", "w-20"];

function HomeMapControls({
  serviceAreaId,
  onSelectServiceArea,
  regions,
  selectedSigunguCode,
  selectedRegionLabel,
  festivalCountBySigunguCode,
  filters,
  selectedFilter,
  savedPlaceCount,
  unreadNotificationCount,
  isSavedPlaceCountLoading,
  isCurrentLocationLookupPending,
  isMapReady,
  isAuthenticated,
  onOpenNotifications,
  onRequestLogin,
  onOpenSearch,
  onOpenSavedList,
  onFocusCurrentLocation,
  onSelectRegion,
  onSelectFilter,
}: HomeMapControlsProps) {
  const text = useUiText();
  const regionScrollRef = useRef<HTMLDivElement>(null);
  const restoredRegionScrollLeftRef = useRef(
    useHomeExploreStore.getState().regionScrollLeft
  );
  const latestRegionScrollLeftRef = useRef(
    useHomeExploreStore.getState().regionScrollLeft ?? 0
  );
  const previousSelectedRegionRef = useRef<string | null>(null);
  const setRegionScrollLeft = useHomeExploreStore(
    (state) => state.setRegionScrollLeft
  );

  /**
   * 처음 표시될 때는 Store에 남아 있는 가로 스크롤 위치를 복원한다.
   * 저장 위치가 없거나 선택 지역이 바뀌면 활성 지역 버튼이 목록 중앙에 오도록 이동한다.
   */
  useLayoutEffect(() => {
    const regionScroll = regionScrollRef.current;
    const previousSelectedRegion = previousSelectedRegionRef.current;
    const isFirstRender = previousSelectedRegion === null;
    const didSelectedRegionChange =
      !isFirstRender && previousSelectedRegion !== selectedSigunguCode;
    previousSelectedRegionRef.current = selectedSigunguCode;

    if (!regionScroll) {
      return;
    }

    if (
      isFirstRender &&
      restoredRegionScrollLeftRef.current !== null
    ) {
      regionScroll.scrollLeft = Math.max(
        0,
        restoredRegionScrollLeftRef.current
      );
      latestRegionScrollLeftRef.current = regionScroll.scrollLeft;
      return;
    }

    if (!isFirstRender && !didSelectedRegionChange) {
      return;
    }

    const selectedRegionButton =
      regionScroll?.querySelector<HTMLButtonElement>(
        'button[aria-pressed="true"]'
      );

    if (!selectedRegionButton) {
      return;
    }

    const scrollBounds = regionScroll.getBoundingClientRect();
    const buttonBounds = selectedRegionButton.getBoundingClientRect();
    const centeredScrollLeft =
      regionScroll.scrollLeft +
      buttonBounds.left -
      scrollBounds.left -
      (scrollBounds.width - buttonBounds.width) / 2;

    regionScroll.scrollTo({
      left: Math.max(0, centeredScrollLeft),
      behavior: isFirstRender || window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });
  }, [regions, selectedSigunguCode]);

  /** 화면을 벗날 때 마지막 지역 목록 스크롤 위치를 Store에 보관한다. */
  useEffect(() => {
    return () => {
      setRegionScrollLeft(latestRegionScrollLeftRef.current);
    };
  }, [setRegionScrollLeft]);

  return (
    <>
      <div className="pointer-events-none absolute inset-x-3 top-[max(0.75rem,env(safe-area-inset-top))] z-20 flex items-center justify-between">
        <button
          type="button"
          aria-label={text.home.openSearchAria}
          onClick={onOpenSearch}
          className="pointer-events-auto flex h-12 min-w-0 flex-1 items-center rounded-2xl bg-paper dark:bg-[#0b211f] px-3 text-left shadow-sm"
        >
          <span className="shrink-0 text-lg text-brand-700">
            <LuSearch aria-hidden />
          </span>
          <span className="ml-2 w-full truncate text-sm font-semibold text-slate-600 dark:text-slate-200">
            {text.home.searchPrompt(selectedRegionLabel)}
          </span>
        </button>
        {isAuthenticated ? (
          <button
            type="button"
            aria-label={text.home.notificationsAria}
            onClick={onOpenNotifications}
            className="pointer-events-auto relative ml-2 inline-flex size-12 shrink-0 items-center justify-center rounded-full bg-paper dark:bg-[#0b211f] text-xl text-brand-700 shadow-sm motion-safe:transition hover:bg-brand-50 dark:hover:bg-brand-900"
          >
            <LuBell />
            {unreadNotificationCount > 0 ? (
              <span className="absolute -right-1 -top-1 flex min-h-5 min-w-5 items-center justify-center rounded-full bg-rose-500 px-1 text-xs font-black leading-none text-white ring-2 ring-white">
                {unreadNotificationCount > 99
                  ? "99+"
                  : unreadNotificationCount}
              </span>
            ) : null}
          </button>
        ) : (
          <button
            type="button"
            aria-label={text.auth.loginAria}
            onClick={onRequestLogin}
            className="pointer-events-auto ml-2 inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-paper dark:bg-[#0b211f] text-lg text-brand-700 shadow-sm motion-safe:transition hover:bg-brand-50 dark:hover:bg-brand-900"
          >
            <LuLogIn />
          </button>
        )}
        <button
          type="button"
          aria-label={text.home.savedPlacesAria + (isSavedPlaceCountLoading ? "" : " " + savedPlaceCount)}
          onClick={onOpenSavedList}
          className="pointer-events-auto ml-2 inline-flex min-h-12 shrink-0 items-center gap-1.5 rounded-2xl bg-brand-800 px-3 text-sm font-bold tabular-nums text-white shadow-sm motion-safe:transition-transform motion-safe:active:scale-95"
        >
          <LuShoppingBag aria-hidden className="text-lg" />
          <span>{isSavedPlaceCountLoading ? "…" : savedPlaceCount}</span>
        </button>
        <TabHelpButton topic="home" className="pointer-events-auto ml-2" />
      </div>

      <div className="pointer-events-auto absolute inset-x-0 top-[calc(max(0.75rem,env(safe-area-inset-top))+3.4rem)] z-30 flex items-start gap-2 pl-3">
        {!GANGWON_ONLY && <ServiceAreaSelect
          value={serviceAreaId}
          onChange={onSelectServiceArea}
          className="max-w-28 shrink-0"
          buttonClassName="h-8 min-h-0! rounded-full py-0! text-xs"
        />}
        <div
          ref={regionScrollRef}
          onScroll={(event) => {
            latestRegionScrollLeftRef.current = event.currentTarget.scrollLeft;
          }}
          className="scrollbar-hide min-w-0 flex-1 overflow-x-auto pb-1"
        >
          <div className="flex w-max min-w-full gap-2 pr-3">
            {regions.map((region) => {
              const isActive = selectedSigunguCode === region.sigunguCode;
              const festivalCount =
                festivalCountBySigunguCode.get(region.sigunguCode) ?? 0;

              return (
                <SelectablePillButton
                  size="sm"
                  className="text-[13px]! backdrop-blur-none! motion-reduce:transition-none motion-reduce:active:scale-100"
                  selectedClassName="border-transparent bg-brand-800 text-white"
                  idleClassName="border-transparent bg-paper text-brand-900 dark:bg-[#0b211f] dark:text-brand-100"
                  key={region.sigunguCode || "all"}
                  selected={isActive}
                  onClick={() => onSelectRegion(region.sigunguCode)}
                >
                  <span>{text.labels.regions[region.label] ?? region.label}</span>
                  {festivalCount > 0 ? (
                    <span
                      className={`inline-flex h-5 items-center gap-1 rounded-full px-1.5 text-xs font-bold ${
                        isActive
                          ? "bg-white/20 text-white"
                          : "bg-brand-100 text-brand-800 dark:bg-white/10 dark:text-brand-100"
                      }`}
                    >
                      <LuPartyPopper aria-hidden /> {festivalCount}
                    </span>
                  ) : null}
                </SelectablePillButton>
              );
            })}
          </div>
        </div>
      </div>

      <div className="scrollbar-hide pointer-events-auto absolute inset-x-0 top-[calc(max(0.75rem,env(safe-area-inset-top))+6.1rem)] z-20 overflow-x-auto px-3 pb-1">
        <div className="flex w-max min-w-full gap-2 pr-3">
          {filters.map((filter) => {
            const isActive = selectedFilter === filter.key;
            const Icon = filterIcons[filter.key];
            return (
              <SelectablePillButton
                className="backdrop-blur-none! motion-reduce:transition-none motion-reduce:active:scale-100"
                selectedClassName="border-brand-700 bg-brand-100 text-brand-900 dark:border-brand-300 dark:bg-brand-900 dark:text-brand-100"
                idleClassName="border-transparent bg-paper text-slate-600 dark:bg-[#0b211f] dark:text-slate-200"
                key={filter.key}
                selected={isActive}
                icon={<Icon aria-hidden className="text-sm" />}
                onClick={() => onSelectFilter(filter.key)}
              >
                {filter.label}
              </SelectablePillButton>
            );
          })}
        </div>
      </div>

      <button
        type="button"
        aria-label={text.home.focusCurrentLocationAria}
        disabled={!isMapReady || isCurrentLocationLookupPending}
        onClick={onFocusCurrentLocation}
        className="pointer-events-auto absolute bottom-[max(1rem,env(safe-area-inset-bottom))] right-4 z-30 inline-flex size-12 items-center justify-center rounded-full bg-paper dark:bg-[#0b211f] text-xl text-brand-700 shadow-md motion-safe:transition hover:bg-brand-50 dark:hover:bg-brand-900 motion-safe:active:scale-95 disabled:cursor-wait disabled:text-slate-300"
      >
        <LuLocateFixed
          aria-hidden="true"
          className={isCurrentLocationLookupPending ? "motion-safe:animate-pulse" : ""}
        />
      </button>
    </>
  );
}

export function HomeMapControlsSkeleton() {
  return (
    <>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-3 top-[max(0.75rem,env(safe-area-inset-top))] z-20 flex items-center justify-between"
      >
        <div className="skeleton-shimmer h-12 flex-1 rounded-2xl border border-white/80 bg-white/95 shadow-md" />
        <div className="skeleton-shimmer ml-2 size-12 rounded-full border border-brand-100 bg-white/95 shadow" />
        <div className="skeleton-shimmer ml-2 h-12 w-16 rounded-2xl border border-brand-200 bg-brand-100/95 shadow" />
      </div>

      <div
        aria-hidden="true"
        className="scrollbar-hide pointer-events-none absolute inset-x-0 top-[calc(max(0.75rem,env(safe-area-inset-top))+3.4rem)] z-20 overflow-hidden px-3 pb-1"
      >
        <div className="flex w-max min-w-full gap-2 pr-3">
          {REGION_SKELETON_WIDTHS.map((widthClassName, index) => (
            <div
              key={`region-skeleton-${index}`}
              className={`skeleton-shimmer h-9 shrink-0 rounded-full border shadow-sm ${
                index === 0
                  ? "w-14 border-brand-800 bg-brand-800"
                  : `${widthClassName} border-brand-100 bg-white/95`
              }`}
            />
          ))}
        </div>
      </div>

      <div
        aria-hidden="true"
        className="scrollbar-hide pointer-events-none absolute inset-x-0 top-[calc(max(0.75rem,env(safe-area-inset-top))+6.1rem)] z-20 overflow-hidden px-3 pb-1"
      >
        <div className="flex w-max min-w-full gap-2 pr-3">
          {FILTER_SKELETON_WIDTHS.map((widthClassName, index) => (
            <div
              key={`filter-skeleton-${index}`}
              className={`skeleton-shimmer h-8 shrink-0 rounded-full border shadow-sm ${
                index === 0
                  ? "w-20 border-brand-700 bg-brand-100"
                  : `${widthClassName} border-brand-100 bg-white/95`
              }`}
            />
          ))}
        </div>
      </div>
    </>
  );
}

export default HomeMapControls;
