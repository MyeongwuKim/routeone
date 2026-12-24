import EmptyState from "@/components/feedback/EmptyState";
import { LuArrowRight, LuChevronUp, LuMapPin, LuShoppingBag } from "react-icons/lu";
import { useId, useLayoutEffect, useRef, useState } from "react";
import { useAppLanguageStore } from "@/stores/appLanguageStore";
import { usePlaceCartStore } from "@/stores/placeCartStore";
import { useUiText } from "@/lib/uiText";
import type { HomePlaceListItemModel } from "../homePlaceListModel";
import { getHomePlaceListText, type HomePlaceListText } from "../homePlaceListText";
import type { HomeSearchResult } from "../homeSearchResults";
import HomePlaceListItem from "./HomePlaceListItem";

type Props = {
  regionLabel: string;
  /** 지역·분류·검색어가 바뀔 때만 목록 스크롤을 처음으로 되돌리는 키 */
  scopeKey: string;
  items: HomePlaceListItemModel[];
  totalCount: number;
  isLoading: boolean;
  error: string | null;
  onLoadMore: () => void;
  onOpenPlace: (result: HomeSearchResult) => void;
  onOpenCheckout: () => void;
};

/** 지도와 검색에서 담은 장소 수를 알리고 한 곳 이상 선택하면 루트 만들기를 활성화한다. */
export function HomePlaceListActions({ count, text, onCheckout }: {
  count: number;
  text: HomePlaceListText;
  onCheckout: () => void;
}) {
  return (
    <div className="mx-auto flex w-full max-w-3xl items-center gap-3">
      <span aria-live="polite" aria-atomic="true" className="inline-flex items-center gap-2 text-sm font-bold tabular-nums text-brand-800 dark:text-brand-200">
        <LuShoppingBag aria-hidden className="shrink-0 text-lg" />
        {text.selected(count)}
      </span>
      <button
        type="button"
        onClick={onCheckout}
        disabled={count === 0}
        className="ml-auto inline-flex min-h-12 max-w-xs flex-1 items-center justify-center gap-2 rounded-2xl bg-brand-800 px-3 text-[15px] font-bold text-white motion-safe:transition motion-safe:enabled:active:scale-[0.98] disabled:bg-brand-100 disabled:text-slate-500 dark:disabled:bg-white/10 dark:disabled:text-slate-400"
      >
        {text.checkout}
        <LuArrowRight aria-hidden className="shrink-0 text-lg" />
      </button>
    </div>
  );
}

const EXPANDED_PANEL_HEIGHT_RATIO = 0.48;

/**
 * 지도 아래에서 장소를 연속으로 담고 기존 코스 생성 화면으로 이어간다.
 * 지역·필터별 조회 결과는 부모에서 받고, 담기·취소와 개수 표시는 기존 카트 Store를 사용한다.
 * 목록 본문의 높이를 전환해 지도 영역도 함께 조절한다. 본문을 유지해 목록 위치와 담은 선택을 보존한다.
 */
export default function HomePlaceList({ regionLabel, scopeKey, items, totalCount, isLoading, error, onLoadMore, onOpenPlace, onOpenCheckout }: Props) {
  const language = useAppLanguageStore(state => state.language);
  const savedPlaces = usePlaceCartStore(state => state.savedPlaces);
  const toggleSavedPlace = usePlaceCartStore(state => state.toggleSavedPlace);
  const text = getHomePlaceListText(language);
  const ui = useUiText();
  // 지도 진입 시에는 목록을 접어 두고, 담은 장소 개수와 코스 만들기는 항상 표시한다.
  const [isExpanded, setIsExpanded] = useState(false);
  const [expandedListHeight, setExpandedListHeight] = useState(0);
  const listContentId = useId();
  const panelRef = useRef<HTMLElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const footerRef = useRef<HTMLElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [scopeKey]);

  // 펼친 패널의 비율은 유지하고, 항상 보이는 헤더·푸터를 뺀 본문 높이만 전환한다.
  useLayoutEffect(() => {
    const panel = panelRef.current;
    const parent = panel?.parentElement;
    const header = headerRef.current;
    const footer = footerRef.current;
    if (!panel || !parent || !header || !footer) return;

    const updateListHeight = () => {
      const panelHeight = parent.clientHeight * EXPANDED_PANEL_HEIGHT_RATIO;
      const fixedHeight = header.offsetHeight + footer.offsetHeight + panel.clientTop;
      setExpandedListHeight(Math.max(0, panelHeight - fixedHeight));
    };
    const observer = new ResizeObserver(updateListHeight);
    observer.observe(parent);
    observer.observe(header);
    observer.observe(footer);
    updateListHeight();
    return () => observer.disconnect();
  }, []);

  const handleTogglePlace = (item: HomePlaceListItemModel) => {
    toggleSavedPlace(item.place, item.result.thumbnailUrl, language);
  };

  return (
    <section ref={panelRef} aria-label={text.list} className="relative z-10 flex min-h-0 shrink-0 flex-col bg-paper shadow-[0_-4px_16px_#173e3210] dark:bg-[#0b211f]">
      <header ref={headerRef} className="mx-auto w-full max-w-3xl shrink-0">
        <h2>
          <button
            type="button"
            aria-expanded={isExpanded}
            aria-controls={listContentId}
            onClick={() => setIsExpanded(expanded => !expanded)}
            className="flex min-h-14 w-full items-center gap-2 px-4 text-left text-brand-700 dark:text-brand-200 sm:px-6"
          >
            <span className="min-w-0 break-words text-base font-bold tracking-tight max-[360px]:text-sm text-brand-900 dark:text-brand-100">{text.title(regionLabel)}</span>
            <span className="shrink-0 rounded-full bg-brand-100 px-2 py-1 text-xs font-semibold tabular-nums dark:bg-white/10" aria-label={text.count(totalCount)}>{language === "en" ? totalCount : text.count(totalCount)}</span>
            <span className="ml-auto shrink-0 text-[13px] font-bold">{isExpanded ? text.collapse : text.expand}</span>
            <LuChevronUp aria-hidden="true" className={`shrink-0 motion-safe:transition-transform ${isExpanded ? "rotate-180" : ""}`} />
          </button>
        </h2>
      </header>
      <div
        id={listContentId}
        ref={scrollRef}
        inert={!isExpanded}
        aria-hidden={!isExpanded}
        aria-busy={isLoading}
        style={{ height: isExpanded ? expandedListHeight : 0 }}
        className={`min-h-0 shrink-0 overflow-y-auto overscroll-contain motion-safe:transition-[height,opacity] motion-safe:duration-300 motion-safe:ease-out ${isExpanded ? "opacity-100" : "opacity-0"}`}
      >
        <div className="mx-auto flex min-h-full max-w-3xl flex-col px-4 sm:px-6">
          {items.length > 0 ? <>
            <ul>{items.map(item => <HomePlaceListItem key={item.place.id} item={item} text={text} onOpen={onOpenPlace} onToggle={handleTogglePlace} />)}</ul>
            {items.length < totalCount ? <button type="button" onClick={onLoadMore} className="my-2 min-h-11 w-full rounded-xl border border-brand-200 px-4 text-sm font-semibold text-brand-700 dark:border-brand-400/25 dark:text-brand-100">{ui.search.more(items.length, totalCount)}</button> : null}
          </> : isLoading ? <div role="status" className="py-4 text-sm text-slate-500 dark:text-slate-400">
            <p>{text.loading}</p>
            <div aria-hidden="true" className="mt-3 space-y-3">{[0, 1].map(index => <div key={index} className="skeleton-shimmer h-16 rounded-xl bg-slate-100 dark:bg-brand-900/30" />)}</div>
          </div> : !error ? <EmptyState icon={LuMapPin} title={text.empty} description={text.emptyDescription} /> : <div role="status" className="py-5 text-center text-sm text-slate-600 dark:text-slate-300">
            <p>{text.error}</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{error}</p>
          </div>}
        </div>
      </div>
      <footer ref={footerRef} className="shrink-0 border-t border-brand-900/10 px-4 py-3 dark:border-white/10 sm:px-6">
        <HomePlaceListActions count={savedPlaces.length} text={text} onCheckout={onOpenCheckout} />
      </footer>
    </section>
  );
}
