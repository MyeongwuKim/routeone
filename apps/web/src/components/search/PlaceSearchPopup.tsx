/**
 * 사용 위치: 홈 지도 → 상단 검색
 *
 * 용도:
 * 장소 검색어와 필터, 검색 결과, 최근 검색어를 전체 화면 팝업으로 보여준다.
 *
 * 구조:
 * 검색 입력과 필터, 결과 목록으로 구성되며 최근 검색어는 팝업 내부에서 관리한다.
 */
import type { RefObject } from "react";
import { LuArrowLeft, LuHistory, LuSearch, LuSearchX, LuTrash2, LuX } from "react-icons/lu";
import EmptyState from "@/components/feedback/EmptyState";
import SelectablePillButton from "@/components/inputs/SelectablePillButton";
import { HomePlaceListActions } from "@/features/home/components/HomePlaceList";
import HomePlaceListItem from "@/features/home/components/HomePlaceListItem";
import type { HomePlaceListItemModel } from "@/features/home/homePlaceListModel";
import { getHomePlaceListText } from "@/features/home/homePlaceListText";
import { useAppLanguageStore } from "@/stores/appLanguageStore";
import { usePlaceCartStore } from "@/stores/placeCartStore";
import RecentSearchItem from "@/components/search/RecentSearchItem";
import { useRecentPlaceSearches } from "@/components/search/useRecentPlaceSearches";
import type { HomeSearchResult } from "@/features/home/homeSearchResults";
import type { SearchFilter } from "@/lib/gangwonAttractionMap";
import { UI_LAYER_CLASS } from "@/lib/uiLayers";
import { useUiText } from "@/lib/uiText";

type PlaceSearchPopupProps = {
  searchInputRef: RefObject<HTMLInputElement | null>;

  regionLabel: string;

  filters: Array<{
    key: SearchFilter;
    label: string;
  }>;

  searchKeyword: string;

  searchFilter: SearchFilter;

  searchResults: HomeSearchResult[];

  items: HomePlaceListItemModel[];
  onCheckout: () => void;
  onInsert?: (place: HomePlaceListItemModel["place"]) => void;

  onKeywordChange: (keyword: string) => void;

  onSearchFilterChange: (filter: SearchFilter) => void;

  onClose: () => void;

  onLoadMore: () => void;

  onResultClick: (result: HomeSearchResult) => void;
};

function PlaceSearchPopup({
  searchInputRef,
  regionLabel,
  filters,
  searchKeyword,
  searchFilter,
  searchResults,
  items,
  onCheckout,
  onInsert,
  onKeywordChange,
  onSearchFilterChange,
  onClose,
  onLoadMore,
  onResultClick,
}: PlaceSearchPopupProps) {
  const text = useUiText();
  const language = useAppLanguageStore((state) => state.language);
  const listText = getHomePlaceListText(language);
  const count = usePlaceCartStore((state) => state.savedPlaces.length);
  const toggle = usePlaceCartStore((state) => state.toggleSavedPlace);
  const hasKeyword = Boolean(searchKeyword.trim());
  const { recentSearches, appendRecentSearch, removeRecentSearch, clearRecentSearches } =
    useRecentPlaceSearches();

  return (
    <section
      className={`full-page-popup-enter fixed inset-0 ${UI_LAYER_CLASS.searchOverlay} bg-paper text-slate-900 dark:bg-[#071718] dark:text-slate-100`}
    >
      <div className="mx-auto flex h-full max-w-2xl flex-col">
        <div className="px-4 pb-2 pt-[max(0.75rem,env(safe-area-inset-top))]">
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label={text.search.close}
              onClick={onClose}
              className="-ml-3 grid size-12 shrink-0 place-items-center rounded-full text-xl text-brand-800 hover:bg-brand-100 dark:text-brand-100 dark:hover:bg-slate-800"
            >
              <LuArrowLeft aria-hidden />
            </button>
            <form
              className="flex h-12 min-w-0 flex-1 items-center rounded-2xl bg-brand-100/60 pl-4 pr-2 focus-within:ring-2 focus-within:ring-brand-700 dark:bg-slate-800 dark:focus-within:ring-brand-300"
              onSubmit={(event) => {
                event.preventDefault();
                appendRecentSearch(searchKeyword);
              }}
            >
              <input
                ref={searchInputRef}
                value={searchKeyword}
                onChange={(event) => onKeywordChange(event.target.value)}
                enterKeyHint="search"
                aria-label={text.search.placeholder(regionLabel)}
                placeholder={text.search.placeholder(regionLabel)}
                className="min-w-0 flex-1 bg-transparent text-base font-semibold focus-visible:outline-none! text-slate-800 placeholder:text-slate-500 outline-none dark:text-slate-100 dark:placeholder:text-slate-400"
              />
              {searchKeyword ? (
                <button
                  type="button"
                  aria-label={text.search.clearKeyword}
                  onClick={() => onKeywordChange("")}
                  className="grid size-11 place-items-center text-brand-700"
                >
                  <LuX />
                </button>
              ) : (
                <span className="grid size-11 place-items-center text-brand-700">
                  <LuSearch />
                </span>
              )}
            </form>
          </div>

          <div className="scrollbar-hide mt-3 flex items-center gap-1.5 overflow-x-auto py-1">
            {filters.map((filter) => {
              const isActive = searchFilter === filter.key;
              return (
                <SelectablePillButton
                  key={filter.key}
                  selected={isActive}
                  size="sm"
                  className="text-[13px]! shadow-none! backdrop-blur-none! motion-reduce:transition-none motion-reduce:active:scale-100"
                  idleClassName="border-brand-200 text-slate-700 dark:border-white/15 dark:text-slate-200"
                  selectedClassName="border-transparent bg-brand-800 text-white"
                  onClick={() => onSearchFilterChange(filter.key)}
                >
                  {filter.label}
                </SelectablePillButton>
              );
            })}
          </div>
        </div>

        <div className="scrollbar-hide min-h-0 flex-1 overflow-y-auto px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 dark:bg-[#071718]">
          {hasKeyword ? (
            <div className="flex min-h-full flex-col gap-2">
              {searchResults.length > 0 ? (
                <>
                  <ul>
                    {items.map((item, index) => (
                      <HomePlaceListItem
                        key={item.place.id}
                        resultIndex={index}
                        inserting={Boolean(onInsert)}
                        item={item}
                        text={listText}
                        onOpen={(result) => {
                          appendRecentSearch(searchKeyword);
                          onResultClick(result);
                        }}
                        onToggle={({ place, result }) =>
                          onInsert ? onInsert(place) : toggle(place, result.thumbnailUrl, language)
                        }
                      />
                    ))}
                  </ul>
                  {items.length < searchResults.length ? (
                    <button
                      type="button"
                      onClick={onLoadMore}
                      className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 shadow-sm transition hover:border-brand-300 hover:text-brand-700 dark:border-brand-400/25 dark:bg-[#0b211f] dark:text-slate-200 dark:hover:border-brand-300/60 dark:hover:text-brand-100"
                    >
                      {text.search.more(items.length, searchResults.length)}
                    </button>
                  ) : null}
                </>
              ) : (
                <EmptyState
                  icon={LuSearchX}
                  title={text.search.noResultsTitle}
                  description={text.search.noResultsFooter}
                  action={searchFilter !== "all" && (
                    <button type="button" onClick={() => onSearchFilterChange("all")}>
                      {text.common.resetFilters}
                    </button>
                  )}
                />
              )}
            </div>
          ) : (
            <div className="flex min-h-full flex-col">
              <div className="mb-4 flex items-center justify-between">
                <p className="text-[13px] font-semibold text-slate-600 dark:text-slate-400">
                  {text.search.recentTitle}
                </p>
                {recentSearches.length > 0 ? (
                  <button
                    type="button"
                    aria-label={text.search.clearRecent}
                    title={text.search.clearRecent}
                    onClick={clearRecentSearches}
                    className="inline-flex size-11 items-center justify-center rounded-full border border-slate-200 bg-white text-base text-slate-400 shadow-sm transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 motion-safe:active:scale-95 dark:border-brand-400/20 dark:bg-[#0b211f] dark:text-slate-400 dark:hover:border-rose-400/30 dark:hover:bg-rose-400/10 dark:hover:text-rose-300"
                  >
                    <LuTrash2 aria-hidden="true" />
                  </button>
                ) : null}
              </div>
              {recentSearches.length > 0 ? (
                <div className="space-y-2">
                  {recentSearches.map((keyword) => (
                    <RecentSearchItem
                      key={keyword}
                      keyword={keyword}
                      onSelect={onKeywordChange}
                      onDelete={removeRecentSearch}
                    />
                  ))}
                </div>
              ) : (
                <EmptyState
                  icon={LuHistory}
                  title={text.search.noRecentTitle}
                  description={text.search.noRecentDescription}
                />
              )}
            </div>
          )}
        </div>
        {!onInsert && count > 0 && (
          <footer className="app-safe-area-footer shrink-0 border-t border-brand-900/10 px-4 pt-3 dark:border-white/10">
            <HomePlaceListActions count={count} text={listText} onCheckout={onCheckout} />
          </footer>
        )}
      </div>
    </section>
  );
}

export default PlaceSearchPopup;
