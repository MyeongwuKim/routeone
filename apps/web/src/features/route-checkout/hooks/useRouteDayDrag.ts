import { useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import type { PlannedRouteDay, PlannedRouteItem } from "../models/routePlanTypes";

type Direction = "previous" | "next";
type Options = {
  day: PlannedRouteDay;
  onPreview: (items: PlannedRouteItem[] | null) => void;
  move: (from: number, to: number) => void;
  moveToDay: (item: PlannedRouteItem, direction: Direction) => void;
};

type Drag = { from: number; to: number; direction: Direction | null };

/** 순번 선택과 드래그 모두 이동 후의 행 번호를 기준으로 원본을 복사한다. */
export function reorderStops(items: PlannedRouteItem[], from: number, to: number) {
  const order = [...items];
  order.splice(to, 0, ...order.splice(from, 1));
  return order;
}

function scrollParent(list: HTMLElement) {
  for (let node = list.parentElement; node; node = node.parentElement) {
    if (/auto|scroll/.test(getComputedStyle(node).overflowY) && node.scrollHeight > node.clientHeight) {
      return node;
    }
  }
  return document.scrollingElement;
}

function scrollAtEdge(container: Element, y: number) {
  const viewport = container === document.scrollingElement;
  const rect = container.getBoundingClientRect();
  const top = viewport ? 0 : Math.max(0, rect.top);
  const bottom = viewport ? innerHeight : Math.min(innerHeight, rect.bottom);
  const distance = Math.max(0, y - bottom + 48) - Math.max(0, top + 48 - y);
  if (distance) container.scrollTop += Math.max(-10, Math.min(10, distance / 4));
}

/** 포인터가 잡힌 행은 DOM에 그대로 두고, 순번이 바뀔 때만 부모에 미리보기를 요청한다. */
export function useRouteDayDrag(options: Options) {
  const listRef = useRef<HTMLDivElement>(null);
  const previousRef = useRef<HTMLDivElement>(null);
  const nextRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const cancelRef = useRef<(() => void) | null>(null);
  const suppressClick = useRef(false);
  const latest = useRef(options);
  const orderKey = JSON.stringify([options.day.day, ...options.day.items.map((item) => item.place.id)]);

  useLayoutEffect(() => {
    latest.current = options;
  });
  // DAY 전환, 외부에서 순서 변경, 편집 종료 시 이전 포인터가 새 일정에 반영되지 않게 한다.
  useLayoutEffect(() => () => cancelRef.current?.(), [orderKey]);

  function start(event: ReactPointerEvent<HTMLButtonElement>, from: number) {
    const list = listRef.current;
    if (!list || !event.isPrimary || event.button !== 0 || cancelRef.current) return;
    const handle = event.currentTarget;
    const row = list.children[from] as HTMLElement;
    const { pointerId, clientY: startY } = event;
    // 다시 잡을 때 남아 있는 확대 효과를 순번 간격에 포함하지 않는다.
    const height = row.offsetHeight;
    const bounds = row.getBoundingClientRect();
    const top = bounds.top + (bounds.height - height) / 2;
    if (!height) return;
    const grab = startY - top;
    const container = scrollParent(list);
    const count = options.day.items.length;
    let x = event.clientX;
    let y = startY;
    let frame = 0;
    let active = false;
    let to = from;
    let direction: Direction | null = null;
    suppressClick.current = false;

    function contains(node: HTMLElement | null) {
      const box = node?.getBoundingClientRect();
      return box && x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;
    }

    function update(preview: boolean) {
      const target = contains(previousRef.current) ? "previous" : contains(nextRef.current) ? "next" : null;
      // 양 끝에서는 들고 있는 행이 인접 DAY 안내를 가리지 않도록 고정한다.
      const offset = Math.max(
        0,
        Math.min((count - 1) * height, y - grab - list!.getBoundingClientRect().top)
      );
      const index = target ? from : Math.round(offset / height);
      row.style.transform = `translateY(${offset - from * height}px)`;
      if (index === to && target === direction) return;
      const changed = index !== to;
      to = index;
      direction = target;
      if (!preview) return;
      setDrag({ from, to, direction });
      if (changed) latest.current.onPreview(reorderStops(latest.current.day.items, from, to));
    }

    // 손가락이 멈춰도 스크롤된 목록 기준으로 드롭 위치를 계속 보정한다.
    function tick() {
      if (container) scrollAtEdge(container, y);
      update(true);
      frame = requestAnimationFrame(tick);
    }

    function move(e: PointerEvent) {
      if (e.pointerId !== pointerId) return;
      x = e.clientX;
      y = e.clientY;
      if (!active) {
        if (Math.abs(y - startY) <= 5) return;
        active = true;
        suppressClick.current = true;
        row.getAnimations?.().forEach((animation) => animation.cancel());
        setDrag({ from, to, direction });
        frame = requestAnimationFrame(tick);
      }
      update(true);
    }

    function finish(commit: boolean) {
      cancelRef.current = null;
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", release);
      window.removeEventListener("pointercancel", lost);
      handle.removeEventListener("lostpointercapture", lost);
      window.removeEventListener("blur", cancel);
      window.removeEventListener("keydown", escape, true);
      document.removeEventListener("visibilitychange", cancel);
      if (handle.hasPointerCapture(pointerId)) handle.releasePointerCapture(pointerId);
      if (!commit) suppressClick.current = true;
      if (!active) return;
      // 취소 직후 같은 지점을 다시 잡아도 복귀 중인 다른 행이 눌리지 않도록 즉시 원복한다.
      if (!commit) {
        for (const child of Array.from(list!.children)) {
          child.getAnimations?.().forEach((animation) => animation.cancel());
          (child as HTMLElement).style.transform = "";
        }
      }
      setDrag(null);
      const { day, onPreview, move: commitOrder, moveToDay } = latest.current;
      onPreview(null);
      if (!commit) return;
      if (direction) moveToDay(day.items[from], direction);
      else if (from !== to) commitOrder(from, to);
    }

    function release(e: PointerEvent) {
      if (e.pointerId !== pointerId) return;
      x = e.clientX;
      y = e.clientY;
      if (active) update(false);
      finish(!active || !!direction || !!contains(list));
    }
    function cancel() {
      finish(false);
    }
    function lost(e: PointerEvent) {
      if (e.pointerId === pointerId) cancel();
    }
    function escape(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      cancel();
    }

    cancelRef.current = cancel;
    // 일부 WebView에서 캡처할 수 없어도 window에서 같은 포인터의 종료를 받는다.
    try {
      handle.setPointerCapture(pointerId);
    } catch {
      /* window fallback */
    }
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", release);
    window.addEventListener("pointercancel", lost);
    handle.addEventListener("lostpointercapture", lost);
    window.addEventListener("blur", cancel);
    window.addEventListener("keydown", escape, true);
    document.addEventListener("visibilitychange", cancel);
  }

  return { listRef, previousRef, nextRef, drag, start, suppressClick, cancelRef };
}
