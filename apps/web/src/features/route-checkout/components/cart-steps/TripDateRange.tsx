/** 기간 요약 버튼을 월별 달력으로 펼치고 탭 또는 드래그한 구간을 주별로 연결한다. */

import {
  LuCalendarDays,
  LuCheck,
  LuChevronLeft,
  LuChevronDown,
  LuChevronRight,
} from "react-icons/lu";
import { useUiText } from "@/lib/uiText";
import { useTripDateRange } from "../../hooks/useTripDateRange";
import { countTravelDays, toDateValue } from "../../models/routeCheckoutFlow";

export default function TripDateRange() {
  const { inputs, cart, myRouteCard } = useUiText();
  const {
    start,
    tripDays,
    month,
    setMonth,
    today,
    open,
    expand,
    close,
    trigger,
    calendar,
    dayEvents,
    dragging,
    cancelClose,
  } = useTripDateRange();
  const year = month.getFullYear();
  const index = month.getMonth();
  const length = new Date(year, index + 1, 0).getDate();
  const end =
    start && new Date(start.getFullYear(), start.getMonth(), start.getDate() + tripDays - 1);
  const duration =
    tripDays === 1 ? myRouteCard.dayTrip : myRouteCard.nightTrip(tripDays - 1, tripDays);

  const offset = month.getDay();
  const weekCount = Math.ceil((offset + length) / 7);
  const rangeStart = start ? countTravelDays(month, start) - 1 : -1;
  const rangeEnd = start ? rangeStart + tripDays - 1 : -1;

  const shortDate = (date: Date) =>
    toDateValue(date)
      .slice(start && end && start.getFullYear() !== end.getFullYear() ? 2 : 5)
      .replaceAll("-", ".");
  const summary =
    start && end ? shortDate(start) + (tripDays > 1 ? " – " + shortDate(end) : "") : "";
  return (
    <section
      aria-label={cart.tripDaysLabel}
      data-open={open}
      data-dragging={dragging}
      className="trip-calendar relative mt-3"
      onKeyDown={(event) => {
        if (open && event.key === "Escape") {
          event.stopPropagation();
          close();
        }
      }}
      onPointerDownCapture={cancelClose}
    >
      <button
        ref={trigger}
        type="button"
        aria-expanded={open}
        onClick={expand}
        className={`trip-toggle absolute inset-0 z-10 mx-auto flex h-14 w-full items-center justify-center gap-2 rounded-full px-2 text-sm font-bold tabular-nums ${start ? "bg-brand-800 text-white" : "bg-brand-100 text-brand-900 dark:bg-slate-800 dark:text-brand-100"}`}
      >
        {start ? <LuCheck size={22} /> : <LuCalendarDays size={20} />}
        {summary ? summary + " · " + duration : inputs.datePlaceholder}
      </button>
      <div ref={calendar} className="trip-panel" inert={!open}>
        <div className="min-h-0 overflow-hidden">
          <div className="relative mt-8 select-none rounded-[24px] bg-brand-100 px-2 pb-3 pt-2 dark:bg-slate-800">
            <div
              aria-live="polite"
              aria-hidden={!start || tripDays === 1}
              data-visible={Boolean(start && tripDays > 1)}
              className="trip-badge absolute inset-x-0 -top-7 mx-auto flex h-8 w-fit items-center justify-center px-5"
            >
              <svg
                aria-hidden="true"
                className="absolute inset-0 size-full fill-brand-100 dark:fill-slate-800"
                viewBox="0 0 140 32"
                preserveAspectRatio="none"
              >
                <path d="M0 28C24 28 10 0 38 0H102C130 0 116 28 140 28V32H0Z" />
              </svg>
              <span
                key={tripDays}
                className="trip-duration relative px-2 pt-1 text-sm font-bold text-brand-800 dark:text-brand-100"
              >
                {duration}
              </span>
            </div>
            <div className="flex items-center justify-between text-brand-900 dark:text-brand-100">
              <button
                type="button"
                aria-label={inputs.previousMonthAria}
                disabled={month <= today}
                onClick={() => setMonth(new Date(year, index - 1, 1))}
                className="grid size-11 place-items-center disabled:opacity-25"
              >
                <LuChevronLeft />
              </button>
              <button
                type="button"
                aria-label={
                  inputs.formatMonthTitle(year, index + 1) +
                  " · " +
                  (start ? cart.apply : inputs.datePlaceholder)
                }
                onClick={close}
                className="flex min-h-11 flex-wrap items-center justify-center gap-x-2"
              >
                <span className="text-base font-bold">
                  {inputs.formatMonthTitle(year, index + 1)}
                </span>
                {summary && <span className="text-xs font-semibold tabular-nums">{summary}</span>}
                <LuChevronDown aria-hidden />
              </button>
              <button
                type="button"
                aria-label={inputs.nextMonthAria}
                onClick={() => setMonth(new Date(year, index + 1, 1))}
                className="grid size-11 place-items-center"
              >
                <LuChevronRight />
              </button>
            </div>
            <div className="grid grid-cols-7 items-center gap-y-0.5 text-center text-brand-900 dark:text-brand-100">
              {inputs.weekdayLabels.map((label) => (
                <span key={label} className="py-1 text-xs font-semibold opacity-75">
                  {label}
                </span>
              ))}
              {/* 주마다 하나의 띠를 그려 소수점 너비의 날짜 칸 사이에도 틈이 생기지 않는다. */}
              {Array.from({ length: weekCount }, (_, week) => {
                const first = week * 7 - offset;
                const left = Math.max(0, rangeStart, first);
                const right = Math.min(length - 1, rangeEnd, first + 6);
                if (left > right) return null;
                return (
                  <span
                    key={first}
                    aria-hidden="true"
                    data-first-band={left === Math.max(0, rangeStart)}
                    className="trip-band pointer-events-none h-11 rounded-full bg-brand-800"
                    style={{
                      gridRow: week + 2,
                      animationDelay: dragging
                        ? "0ms"
                        : Math.max(0, left - Math.max(0, rangeStart)) * 10 + "ms",
                      gridColumn: "1 / -1",
                      marginLeft: ((left - first) * 100) / 7 + "%",
                      width: ((right - left + 1) * 100) / 7 + "%",
                    }}
                  />
                );
              })}
              {Array.from({ length }, (_, i) => {
                const date = new Date(year, index, i + 1);
                const weekday = date.getDay();
                const selected = i >= rangeStart && i <= rangeEnd;
                const isToday = +date === +today;
                return (
                  <button
                    key={+date}
                    type="button"
                    disabled={date < today}
                    style={{ gridColumn: weekday + 1, gridRow: Math.floor((i + offset) / 7) + 2 }}
                    aria-label={inputs.formatDateLabel(
                      year,
                      index + 1,
                      i + 1,
                      inputs.weekdayLabels[weekday],
                    )}
                    aria-pressed={selected}
                    aria-current={isToday ? "date" : undefined}
                    data-trip-date={toDateValue(date)}
                    {...dayEvents(date)}
                    className={`relative grid h-11 touch-none place-items-center text-sm tabular-nums motion-safe:transition-colors disabled:opacity-30 focus-visible:z-10
                  ${selected ? "font-bold text-white" : "rounded-full enabled:hover:bg-white dark:enabled:hover:bg-slate-700"}`}
                  >
                    {i + 1}
                    {isToday && (
                      <span className="absolute bottom-1 size-1 rounded-full bg-current" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
