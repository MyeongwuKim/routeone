import { useRef, type PointerEvent, type ComponentProps } from "react";
import { LuArrowLeft, LuArrowRight } from "react-icons/lu";
import HomeRecommendedCourseCard from "./HomeRecommendedCourseCard";
import type { HomeTourCourse } from "./homeRecommendations";
import "./homeCourseStack.css";

type Props = Pick<
  ComponentProps<typeof HomeRecommendedCourseCard>,
  "onOpen" | "language" | "text"
> & {
  courses: HomeTourCourse[];
  current: number;
  change: (step: number) => void;
};

/** 앞뒤 한 장씩만 겹친다. 현재 코스와 상세 페이지 이동은 홈 목록이 관리한다. */
export default function HomeCourseStack({ courses, current, change, ...common }: Props) {
  const count = courses.length;
  const stack = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; y: number; time: number; active: boolean } | null>(
    null,
  );
  const outgoing = useRef<Animation | null>(null);
  const wheel = useRef({ time: 0, distance: 0, turned: false });
  const blockTap = useRef(false);
  const layers = count === 1 ? [0] : count === 2 ? [0, 1] : [0, 1, -1];

  // 세로 스크롤은 브라우저가 처리하고 가로로 움직인 경우에만 상세 진입을 막는다.
  function start(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0) return;
    blockTap.current = false;
    if (count < 2) return;
    drag.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      time: event.timeStamp,
      active: false,
    };
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    const origin = drag.current;
    if (!origin || origin.id !== event.pointerId) return;
    const dx = event.clientX - origin.x;
    const dy = event.clientY - origin.y;
    if (!origin.active) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 6) return;
      blockTap.current = true;
      // 처음 몇 픽셀은 대각선으로 움직일 수 있어 가로 이동이 우세해질 때까지 기다린다.
      if (Math.abs(dx) <= Math.abs(dy)) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      origin.active = true;
    }
    const node = event.currentTarget;
    node.dataset.drag = dx > 0 ? "prev" : "next";
    node.style.setProperty("--shift", Math.max(-180, Math.min(180, dx * 0.95)) + "px");
    node.style.setProperty("--turn", Math.max(-6, Math.min(6, dx / 30)) + "deg");
  }

  function turn(step: number) {
    const node = stack.current;
    if (!node || count < 2) return;
    const front = node.querySelector<HTMLElement>('[data-layer="0"]');
    outgoing.current?.cancel();
    if (front && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const direction = -step;
      outgoing.current = front.animate(
        [
          { transform: getComputedStyle(front).transform, opacity: 1, zIndex: 3 },
          {
            transform: `translateX(${direction * 68}%) rotate(${direction * 9}deg)`,
            opacity: 0,
            zIndex: 3,
          },
        ],
        { duration: 235, easing: "ease-out" },
      );
    }
    change(step);
  }

  function finish(event: PointerEvent<HTMLDivElement>) {
    const origin = drag.current;
    if (origin?.id !== event.pointerId) return;
    drag.current = null;
    const dx = event.clientX - origin.x;
    const dy = event.clientY - origin.y;
    // 짧은 플릭은 중간 이동 이벤트가 생략돼도 손을 뗀 위치에서 판정한다.
    const distance = Math.abs(dx);
    const threshold = event.timeStamp - origin.time < 220 ? 18 : 36;
    if (event.type === "pointerup" && distance >= threshold && (origin.active || distance > Math.abs(dy))) {
      blockTap.current = true;
      turn(dx < 0 ? 1 : -1);
    }
    delete event.currentTarget.dataset.drag;
  }

  return (
    <div className="overflow-clip pt-8 pb-3 -mb-3">
      <div className="course-stack">
        <div
          ref={stack}
          className="course-stack-pages"
          onWheel={event => {
            // 트랙패드 관성으로 한 번에 여러 장이 넘어가지 않게 한다.
            if (event.ctrlKey || Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
            const gesture = wheel.current;
            if (event.timeStamp - gesture.time > 160) {
              gesture.distance = 0;
              gesture.turned = false;
            }
            gesture.time = event.timeStamp;
            gesture.distance += event.deltaX;
            if (!gesture.turned && Math.abs(gesture.distance) >= 32) {
              gesture.turned = true;
              turn(gesture.distance > 0 ? 1 : -1);
            }
          }}
          onPointerDown={start}
          onPointerMove={move}
          onPointerUp={finish}
          onPointerCancel={finish}
          onLostPointerCapture={(event) => {
            if (event.target === event.currentTarget) finish(event);
          }}
          onClickCapture={(event) => {
            if (blockTap.current && event.detail !== 0) event.stopPropagation();
          }}
        >
          {layers.map((offset) => {
            const index = (current + offset + count) % count;
            const course = courses[index];
            return (
              <div
                key={course.id}
                data-layer={offset}
                inert={offset !== 0}
                className="course-stack-page"
              >
                <HomeRecommendedCourseCard {...common} course={course} index={index} cover />
              </div>
            );
          })}
        </div>
        {count > 1 && (
          <div className="pointer-events-none absolute inset-x-5 bottom-3 z-10 flex items-center gap-3 text-white">
            <span className="sr-only" aria-live="polite">
              {courses[current].title}
            </span>
            <span className="font-medium tabular-nums">{String(current + 1).padStart(2, "0")}</span>
            <span className="h-0.5 w-16 rounded-full bg-white/35">
              <span
                className="block h-full rounded-full bg-white motion-safe:transition-[width]"
                style={{ width: `${(100 * (current + 1)) / count}%` }}
              />
            </span>
            <span className="mr-auto font-medium tabular-nums">{count}</span>
            {[-1, 1].map((step) => (
              <button
                key={step}
                type="button"
                aria-label={step === 1 ? common.text.next : common.text.previous}
                onClick={() => turn(step)}
                className="pointer-events-auto grid size-11 place-items-center rounded-full border border-white/60 bg-black/15 text-xl active:bg-white/20"
              >
                {step === 1 ? <LuArrowRight /> : <LuArrowLeft />}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
