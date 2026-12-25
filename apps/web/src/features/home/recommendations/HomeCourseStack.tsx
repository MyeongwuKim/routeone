import { useRef, type ComponentProps } from "react";
import { LuArrowLeft, LuArrowRight } from "react-icons/lu";
import HomeRecommendedCourseCard from "./HomeRecommendedCourseCard";
import type { HomeTourCourse } from "./homeRecommendations";
import { courseSwipeAxis, courseSwipeStep, type SwipeAxis } from "./homeCourseSwipe";
import "./homeCourseStack.css";

type Props = Pick<
  ComponentProps<typeof HomeRecommendedCourseCard>,
  "onOpen" | "language" | "text"
> & {
  courses: HomeTourCourse[];
  current: number;
  change: (step: number) => void;
};

type Drag = {
  id: number | "touch";
  x: number;
  y: number;
  time: number;
  axis: SwipeAxis;
  scroller: HTMLElement | null;
  scrollTop: number;
};

/** 앞뒤 한 장씩만 겹친다. 현재 코스와 상세 페이지 이동은 홈 목록이 관리한다. */
export default function HomeCourseStack({ courses, current, change, ...common }: Props) {
  const count = courses.length;
  const stack = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const outgoing = useRef<Animation | null>(null);
  const wheel = useRef({ time: 0, distance: 0, turned: false });
  const blockTap = useRef(false);
  const layers = count === 1 ? [0] : count === 2 ? [0, 1] : [0, 1, -1];

  // 터치는 세로 스크롤이 시작되면 pointercancel이 발생하므로 손을 뗄 때까지 Touch 이벤트로 추적한다.
  function start(id: number | "touch", x: number, y: number, time: number) {
    blockTap.current = false;
    if (count < 2) return;
    const scroller = id === "touch" ? stack.current?.closest<HTMLElement>(".overflow-y-auto") ?? null : null;
    drag.current = { id, x, y, time, axis: "pending", scroller, scrollTop: scroller?.scrollTop ?? 0 };
  }

  function move(id: number | "touch", x: number, y: number) {
    const origin = drag.current;
    const node = stack.current;
    if (!origin || origin.id !== id || origin.axis === "vertical" || !node) return;
    const dx = x - origin.x;
    const dy = y - origin.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) >= 8) blockTap.current = true;
    const axis = courseSwipeAxis(origin.axis, dx, dy);
    if (axis === "horizontal" && origin.axis === "pending" && id !== "touch") {
      node.setPointerCapture(id);
    }
    origin.axis = axis;
    if (axis !== "horizontal") {
      delete node.dataset.drag;
      return;
    }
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

  function cancel(id: number | "touch") {
    if (drag.current?.id !== id) return;
    drag.current = null;
    if (stack.current) delete stack.current.dataset.drag;
  }

  function finish(id: number | "touch", x: number, y: number, time: number) {
    const origin = drag.current;
    if (!origin || origin.id !== id) return;
    const step = courseSwipeStep(origin.axis, x - origin.x, y - origin.y, time - origin.time);
    if (step) {
      blockTap.current = true;
      // 가로 전환이 확정되면 초반 터치로 조금 밀린 홈 화면만 제자리로 돌린다.
      const { scroller, scrollTop } = origin;
      if (scroller && Math.abs(scroller.scrollTop - scrollTop) <= 60) {
        scroller.scrollTop = scrollTop;
      }
      turn(step);
    }
    cancel(id);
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
          onTouchStart={event => {
            if (event.touches.length !== 1) {
              blockTap.current = true;
              cancel("touch");
              return;
            }
            const point = event.touches[0];
            start("touch", point.clientX, point.clientY, event.timeStamp);
          }}
          onTouchMove={event => {
            if (event.touches.length !== 1) return cancel("touch");
            const point = event.touches[0];
            move("touch", point.clientX, point.clientY);
          }}
          onTouchEnd={event => {
            const point = event.changedTouches[0];
            if (!point || event.touches.length) return cancel("touch");
            finish("touch", point.clientX, point.clientY, event.timeStamp);
          }}
          onTouchCancel={() => cancel("touch")}
          onPointerDown={event => {
            if (event.pointerType !== "touch" && event.isPrimary && event.button === 0) {
              start(event.pointerId, event.clientX, event.clientY, event.timeStamp);
            }
          }}
          onPointerMove={event => move(event.pointerId, event.clientX, event.clientY)}
          onPointerUp={event => finish(event.pointerId, event.clientX, event.clientY, event.timeStamp)}
          onPointerCancel={event => cancel(event.pointerId)}
          onLostPointerCapture={event => {
            if (event.target === event.currentTarget) cancel(event.pointerId);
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
