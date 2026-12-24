/** 드래그 중에는 달력만 갱신하고 손을 놓았을 때 시작일과 일수를 초안에 반영한다. */
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import {
  countTravelDays,
  getTodayDate,
  parseDateValue,
  toDateValue,
} from "../models/routeCheckoutFlow";
import { useRouteCheckout } from "./useRouteCheckout";

type Range = { start: Date; days: number };

export function useTripDateRange() {
  const { travelStartDate, setTravelStartDate, tripDays, setTripDays } = useRouteCheckout();
  const today = getTodayDate();
  const saved = parseDateValue(travelStartDate);
  const initial = saved && saved >= today ? saved : today;
  const [month, setMonth] = useState(() => new Date(initial.getFullYear(), initial.getMonth(), 1));
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState<Range | null>(null);
  const [anchor, setAnchor] = useState<string | null>(null);
  const drag = useRef<{ id: number; from: Date; range?: Range } | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const trigger = useRef<HTMLButtonElement>(null);
  const calendar = useRef<HTMLDivElement>(null);
  const wasOpen = useRef(false);
  const skipClick = useRef(false);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  // 접힌 패널의 inert 상태가 해제된 뒤에만 키보드 초점을 이동한다.
  useLayoutEffect(() => {
    if (open) {
      const focusedDay =
        calendar.current?.querySelector<HTMLButtonElement>(
          '[data-trip-date][aria-pressed="true"]:enabled',
        ) ?? calendar.current?.querySelector<HTMLButtonElement>("[data-trip-date]:enabled");
      focusedDay?.focus({ preventScroll: true });
    } else if (
      wasOpen.current &&
      (!document.activeElement ||
        document.activeElement === document.body ||
        calendar.current?.contains(document.activeElement))
    ) {
      trigger.current?.focus({ preventScroll: true });
    }
    wasOpen.current = open;
  }, [open]);

  function close() {
    window.clearTimeout(timer.current);
    setOpen(false);
    setAnchor(null);
    setPreview(null);
    drag.current = null;
  }

  function expand() {
    setMonth(new Date(initial.getFullYear(), initial.getMonth(), 1));
    setOpen(true);
  }

  function commit({ start, days }: Range) {
    setTravelStartDate(toDateValue(start));
    setTripDays(days);
    setAnchor(null);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(close, 560);
  }

  function select(date: Date) {
    window.clearTimeout(timer.current);
    if (saved && anchor === travelStartDate && date >= saved) {
      commit({ start: saved, days: countTravelDays(saved, date) });
    } else if (!saved && tripDays > 1) {
      // 미리 정한 공유 여행 기간이나 직접 입력한 일수를 첫 날짜 선택 시 보존한다.
      commit({ start: date, days: tripDays });
    } else {
      const value = toDateValue(date);
      setTravelStartDate(value);
      // 시작일만 옮길 때는 기존 일수와 날짜별 배치를 유지한다.
      setAnchor(value);
    }
  }

  function begin(event: PointerEvent<HTMLButtonElement>, date: Date) {
    if (!event.isPrimary || event.button !== 0) return;
    window.clearTimeout(timer.current);
    skipClick.current = false;
    drag.current = { id: event.pointerId, from: date };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function move(event: PointerEvent<HTMLButtonElement>) {
    const active = drag.current;
    if (active?.id !== event.pointerId) return;
    const target = document
      .elementFromPoint(event.clientX, event.clientY)
      ?.closest<HTMLButtonElement>("button[data-trip-date]");
    if (!target || target.disabled || !event.currentTarget.parentElement?.contains(target)) return;
    const date = parseDateValue(target.dataset.tripDate ?? "");
    if (!date || (!active.range && +date === +active.from)) return;
    const start = date < active.from ? date : active.from;
    const days = countTravelDays(start, date < active.from ? active.from : date);
    if (active.range && +active.range.start === +start && active.range.days === days) return;
    active.range = { start, days };
    setPreview(active.range);
  }

  function finish(event: PointerEvent<HTMLButtonElement>) {
    const active = drag.current;
    if (active?.id !== event.pointerId) return;
    drag.current = null;
    setPreview(null);
    if (active.range && event.type === "pointerup") {
      skipClick.current = true;
      commit(active.range);
    }
  }

  return {
    today,
    month,
    setMonth,
    open,
    expand,
    close,
    trigger,
    calendar,
    start: preview?.start ?? saved,
    tripDays: preview?.days ?? tripDays,
    dragging: Boolean(preview),
    cancelClose: () => window.clearTimeout(timer.current),
    dayEvents: (date: Date) => ({
      onPointerDown: (event: PointerEvent<HTMLButtonElement>) => begin(event, date),
      onPointerMove: move,
      onPointerUp: finish,
      onLostPointerCapture: finish,
      onPointerCancel: finish,
      onClick: (event: React.MouseEvent) => {
        if (!skipClick.current || event.detail === 0) select(date);
        skipClick.current = false;
      },
    }),
  };
}
