import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { RouteStopImage } from "./RouteStopImage";
import "./RouteOrderEditor.css";
import { LuArrowDown, LuArrowUp, LuCheck, LuGripVertical, LuTimer, LuX } from "react-icons/lu";
import { localizePlaceCategoryLabel, useUiText } from "@/lib/uiText";
import { useAppLanguageStore } from "@/stores/appLanguageStore";
import { reorderStops, useRouteDayDrag } from "../../hooks/useRouteDayDrag";
import { formatRouteClock } from "../../models/routeDayCardModel";
import type { PlannedRouteDay, PlannedRouteItem } from "../../models/routePlanTypes";

type Props = {
  day: PlannedRouteDay;
  previewDay: PlannedRouteDay;
  previousDay: PlannedRouteDay | null;
  nextDay: PlannedRouteDay | null;
  onReorderDayItems: (dayNumber: number, nextItems: PlannedRouteItem[]) => void;
  onMovePlaceToDay: (placeId: string, targetDayNumber: number, position: "first" | "last") => void;
  onSelectItem: (item: PlannedRouteItem) => void;
  onPreview: (items: PlannedRouteItem[] | null) => void;
};

const badge =
  "grid size-6 shrink-0 place-items-center rounded-full bg-brand-800 text-xs font-bold text-white";
const option =
  "flex min-h-12 w-full items-center gap-3 border-b border-brand-100 px-1 py-2 text-left text-sm [overflow-wrap:anywhere] disabled:font-bold disabled:text-brand-700";

// 드래그 중에는 행을 밀고, 확정 후에는 DOM 순서가 바뀌어도 직전 화면 위치에서 이어 움직인다.
function OrderRow({
  index,
  position,
  lifted,
  transferring,
  children,
}: {
  index: number;
  position: number;
  lifted: boolean;
  transferring: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const prior = useRef(index);
  useLayoutEffect(() => {
    const row = ref.current!;
    const delta = prior.current - index;
    prior.current = index;
    if (lifted) return;
    const height = row.offsetHeight;
    const before = getComputedStyle(row).transform;
    const after = `translateY(${(position - index) * height}px)`;
    row.getAnimations?.().forEach((animation) => {
      if (!("transitionProperty" in animation)) animation.cancel();
    });
    row.style.transform = after;
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches && (delta || before !== "none")) {
      row.animate?.(
        [
          { transform: `translateY(${delta * height}px) ${before === "none" ? "" : before}` },
          { transform: after },
        ],
        { duration: 175, easing: "cubic-bezier(.2,.75,.25,1)" }
      );
    }
  }, [index, position, lifted]);

  return (
    <div
      ref={ref}
      data-route-row={transferring ? "transfer" : lifted ? "lifted" : "idle"}
      className={`relative flex h-[86px] items-center gap-2 border-b border-brand-100 pl-1.5 max-[360px]:gap-1 dark:border-slate-700 ${lifted ? "pointer-events-none z-[5] rounded-2xl bg-paper shadow-md ring-1 ring-brand-400 dark:bg-slate-800" : "bg-paper dark:bg-slate-950"}`}
    >
      {children}
    </div>
  );
}

/** 편집 중인 DAY의 원본 순서를 기준으로 이동하고, 부모가 다시 계산한 시각만 미리보기에서 읽는다. */
export function RouteOrderEditor(props: Props) {
  const { day, previousDay, nextDay, previewDay, onSelectItem, onReorderDayItems } = props;
  const text = useUiText();
  const en = useAppLanguageStore((state) => state.language === "en");
  const dialog = useRef<HTMLDialogElement>(null);
  const [selection, setSelection] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const selected = day.items.find((item) => item.place.id === selection);
  const previous = previousDay && text.cart.moveToPreviousDayEnd(previousDay.day);
  const next = nextDay && text.cart.moveToNextDayStart(nextDay.day);
  const label = (name: string) => (en ? `Reorder ${name}` : `${name} 순서 변경`);

  function moveToDay(item: PlannedRouteItem, direction: "previous" | "next") {
    const target = direction === "previous" ? previousDay : nextDay;
    if (!target) return;
    props.onMovePlaceToDay(item.place.id, target.day, direction === "previous" ? "last" : "first");
  }

  // React가 키보드로 옮긴 행을 다시 삽입해도 다음 방향키 입력을 같은 손잡이에서 받는다.
  const focusAfterMove = useRef<HTMLButtonElement | null>(null);
  useLayoutEffect(() => {
    const button = focusAfterMove.current;
    if (!button) return;
    focusAfterMove.current = null;
    button.focus({ preventScroll: true });
    button.scrollIntoView({ block: "nearest" });
  });

  function move(from: number, to: number) {
    if (to < 0 || to >= day.items.length || from === to) return;
    onReorderDayItems(day.day, reorderStops(day.items, from, to));
    setMessage(`${day.items[from].place.title}, ${text.dayRoute.stopOrderLabel(String(to + 1))}`);
  }

  const { listRef, previousRef, nextRef, drag, start, suppressClick, cancelRef } = useRouteDayDrag({
    ...props,
    move,
    moveToDay,
  });
  const order = drag ? reorderStops(day.items, drag.from, drag.to) : day.items;
  const times = new Map(previewDay.items.map((item) => [item.place.id, item.startMinutes]));
  const others = day.items.filter((item) => item !== selected);
  const help = en
    ? "Drag a handle or tap it to choose a position."
    : "손잡이를 끌어 옮기거나 눌러서 순서를 고르세요.";

  // 대상이 활성화돼도 높이를 고정해 손가락 아래의 판정 영역을 유지한다.
  function dayTarget(direction: "previous" | "next", title: string) {
    const active = drag?.direction === direction;
    const Icon = direction === "previous" ? LuArrowUp : LuArrowDown;
    return (
      <div
        ref={direction === "previous" ? previousRef : nextRef}
        data-day-target={direction}
        data-active={active}
        className={`flex h-14 items-center justify-center gap-2 rounded-2xl border px-3 text-center text-[13px] font-bold motion-safe:transition-colors ${active
          ? "border-brand-800 bg-brand-800 text-white dark:border-emerald-300"
          : "border-dashed border-brand-300 text-brand-700 dark:bg-slate-900 dark:text-brand-200"}`}
      >
        <Icon aria-hidden size={16} className="shrink-0" />
        <span className="min-w-0">
          {active && <span className="block truncate font-medium text-emerald-100">{day.items[drag.from].place.title}</span>}
          {title}
        </span>
      </div>
    );
  }

  return (
    <div className="text-brand-900 dark:text-slate-100">
      <p className="py-3 text-[13px] leading-5 text-slate-600 dark:text-slate-300">{help}</p>
      {previous && dayTarget("previous", previous)}
      <div className="relative my-2 select-none">
        {drag && (
          <div
            aria-hidden
            className="absolute inset-x-0 rounded-2xl motion-safe:transition-transform motion-safe:duration-200 border border-dashed border-brand-400 bg-brand-100/60 dark:bg-slate-800"
            style={{ height: `${100 / order.length}%`, transform: `translateY(${100 * drag.to}%)` }}
          />
        )}
        <div ref={listRef}>
          {day.items.map((item, index) => {
            const { place } = item;
            const position = order.indexOf(item);
            const lifted = drag?.from === index;
            return (
              <OrderRow key={place.id} index={index} position={position} lifted={lifted} transferring={lifted && !!drag.direction}>
                <span className="grid w-11 shrink-0 justify-items-center gap-1 text-xs font-semibold tabular-nums">
                  <span className={badge}>{position + 1}</span>
                  {formatRouteClock(times.get(place.id) ?? item.startMinutes)}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (!cancelRef.current) onSelectItem(item);
                  }}
                  className="flex min-w-0 flex-1 items-center gap-2.5 text-left max-[360px]:gap-1.5"
                >
                  <RouteStopImage place={item.place} compact />
                  <span className="min-w-0">
                    <b className="line-clamp-2 text-base leading-5 [overflow-wrap:anywhere] max-[360px]:text-sm">{place.title}</b>
                    <span className="mt-1 flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                      <span className="truncate">
                        {localizePlaceCategoryLabel(place.categoryName || place.contentTypeLabel, text)}
                      </span>
                      <span className="inline-flex shrink-0 items-center gap-1 font-medium text-brand-700">
                        <LuTimer aria-hidden size={13} />{text.dayRoute.minutes(item.stayMinutes)}
                      </span>
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  title={help}
                  aria-label={`${label(place.title)}, ${text.dayRoute.stopOrderLabel(String(position + 1))}`}
                  aria-keyshortcuts="ArrowUp ArrowDown"
                  className="grid h-[54px] w-[46px] shrink-0 cursor-grab touch-none place-items-center rounded-xl focus-visible:outline-2 active:cursor-grabbing [-webkit-touch-callout:none]"
                  onPointerDown={(event) => start(event, index)}
                  onContextMenu={(event) => event.preventDefault()}
                  onClick={(event) => {
                    if (cancelRef.current || (event.detail && suppressClick.current)) return;
                    setSelection(place.id);
                    dialog.current?.showModal();
                  }}
                  onKeyDown={(event) => {
                    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
                    event.preventDefault();
                    if (cancelRef.current) return;
                    const to = index + (event.key === "ArrowUp" ? -1 : 1);
                    if (to < 0 || to >= day.items.length) return;
                    focusAfterMove.current = event.currentTarget;
                    move(index, to);
                  }}
                >
                  <LuGripVertical
                    aria-hidden
                    className={`pointer-events-none size-9 rounded-xl p-1.5 ${lifted ? "bg-brand-800 text-white" : "bg-brand-100/70 text-brand-700 dark:bg-slate-800"}`}
                  />
                </button>
              </OrderRow>
            );
          })}
        </div>
      </div>
      {next && dayTarget("next", next)}
      <span role="status" className="sr-only">
        {message}
      </span>
      <dialog
        key={day.day}
        ref={dialog}
        aria-label={selected && label(selected.place.title)}
        onClose={() => setSelection(null)}
        onClick={(event) => {
          if (event.target === event.currentTarget) dialog.current?.close();
        }}
        className="route-order-sheet fixed inset-x-0 top-auto bottom-0 mx-auto max-h-[75dvh] w-full max-w-md overscroll-contain rounded-t-3xl bg-paper text-inherit backdrop:bg-black/40 dark:bg-slate-900"
      >
        <div className="px-5 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))]">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-bold [overflow-wrap:anywhere]">{selected && label(selected.place.title)}</h2>
            <button
              type="button"
              className="grid size-11 shrink-0 place-items-center"
              aria-label={text.common.close}
              onClick={() => dialog.current?.close()}
            >
              <LuX size={22} />
            </button>
          </div>
          {selected && (
            <>
              {previous && (
                <button
                  type="button"
                  className={option}
                  onClick={() => {
                    dialog.current?.close();
                    moveToDay(selected, "previous");
                  }}
                >
                  <LuArrowUp aria-hidden />{previous}
                </button>
              )}
              {day.items.map((item, i) => (
                <button
                  type="button"
                  className={option}
                  key={item.place.id}
                  disabled={item === selected}
                  onClick={() => {
                    dialog.current?.close();
                    move(day.items.indexOf(selected), i);
                  }}
                >
                  <span className={badge}>{i + 1}</span>
                  {item === selected
                    ? en
                      ? "Current position"
                      : "현재 위치"
                    : i === 0
                      ? text.cart.moveFirst
                      : en
                        ? `After ${others[i - 1].place.title}`
                        : `${others[i - 1].place.title} 다음`}
                  {item === selected && <LuCheck aria-hidden className="ml-auto" />}
                </button>
              ))}
              {next && (
                <button
                  type="button"
                  className={option}
                  onClick={() => {
                    dialog.current?.close();
                    moveToDay(selected, "next");
                  }}
                >
                  <LuArrowDown aria-hidden />{next}
                </button>
              )}
            </>
          )}
        </div>
      </dialog>
    </div>
  );
}
