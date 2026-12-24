import { LuArrowDownUp, LuChevronDown } from "react-icons/lu";
import { DropdownSelect } from "@/components/inputs";
import { useUiText } from "@/lib/uiText";
import { getSharedRouteSortOptions, type SharedRouteSortKey } from "../sharedRouteListModel";
import type { SharedRouteFilters } from "../sharedRouteFilters";

type Props = {
  filters: SharedRouteFilters;
  count: number;
  sort: SharedRouteSortKey;
  onSort: (key: SharedRouteSortKey) => void;
  onDuration: (value: SharedRouteFilters["duration"]) => void;
  onClear: () => void;
  onOpen: () => void;
};

const chip = "inline-flex min-h-9 shrink-0 items-center justify-center gap-1 rounded-full border border-brand-700/15 px-3 data-[active=true]:border-transparent data-[active=true]:bg-brand-800 data-[active=true]:text-white dark:border-white/20 dark:data-[active=true]:bg-brand-200 dark:data-[active=true]:text-brand-900";
const menu = "max-h-[40dvh] overflow-y-auto! overscroll-contain";
const days = { all: undefined, "1": 1, "2": 2, "3": 3, "4": 4 } as const;

/** 기간과 정렬은 바로 적용하고, 여러 지역이나 장소를 고를 때는 기존 필터 창에서 확정한다. */
export default function SharedRouteToolbar({ filters, count, sort, onSort, onDuration, onClear, onOpen }: Props) {
  const text = useUiText();
  const labels = text.sharedRoute;
  const durations = [
    { value: "all", label: text.search.filters.all },
    { value: "1", label: text.sharedRouteCard.dayTrip },
    { value: "2", label: text.sharedRouteCard.nightTrip(1, 2) },
    { value: "3", label: text.sharedRouteCard.nightTrip(2, 3) },
    { value: "4", label: labels.longTrip },
  ] as const;
  const selected = durations.find(option => days[option.value] === filters.duration);
  const sorts = getSharedRouteSortOptions(text);
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-1.5 text-[13px] font-semibold text-brand-900 dark:text-brand-100">
      <button type="button" className={chip} data-active={count === 0} aria-pressed={count === 0} onClick={onClear}>
        {text.search.filters.all}
      </button>
      <button type="button" className={chip} data-active={filters.regions.length > 0}
        title={labels.filterTitle} aria-haspopup="dialog" onClick={onOpen}>
        {labels.regionLabel}<LuChevronDown aria-hidden />
      </button>
      <DropdownSelect
        ariaLabel={labels.durationLabel}
        options={durations}
        value={selected?.value ?? "all"}
        onChange={value => onDuration(days[value])}
        buttonClassName={`${chip} group ${filters.duration ? "border-transparent bg-brand-800 text-white dark:bg-brand-200 dark:text-brand-900" : ""}`}
        menuClassName={`${menu} min-w-36!`}
        triggerContent={
          <>
            {filters.duration ? selected?.label : labels.durationLabel}
            <LuChevronDown aria-hidden className="motion-safe:transition-transform group-aria-expanded:rotate-180" />
          </>
        }
      />
      <DropdownSelect
        ariaLabel={labels.sortAria}
        options={sorts}
        value={sort}
        onChange={onSort}
        className="ml-auto"
        buttonClassName="inline-flex min-h-9 items-center gap-1 rounded-lg"
        menuClassName={menu}
        triggerContent={
          <>
            <LuArrowDownUp aria-hidden className="text-base" />
            {sorts.find(option => option.value === sort)?.label}
          </>
        }
      />
    </div>
  );
}
