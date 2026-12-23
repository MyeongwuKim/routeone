import { useLayoutEffect, useRef } from "react";

/** 상위 행에서 바꾼 설정값을 표시하고, 처음 열 때는 손잡이를 움직이지 않는다. */
export default function SettingsSwitch({ checked }: { checked: boolean }) {
  const thumb = useRef<HTMLSpanElement>(null);
  const previous = useRef(checked);

  useLayoutEffect(() => {
    if (previous.current === checked) return;
    previous.current = checked;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    // 이동은 CSS에 맡겨 연속 탭에도 현재 위치에서 방향을 바꾸고, 탄성만 다시 시작한다.
    const motion = thumb.current?.animate?.(
      [
        { transform: "scale(1)" },
        { transform: "scale(1.22, .91)", offset: 0.32 },
        { transform: "scale(.93, 1.06)", offset: 0.7 },
        { transform: "scale(1)" },
      ],
      { duration: 280, easing: "ease-in-out" }
    );
    return () => motion?.cancel();
  }, [checked]);

  return (
    <span
      aria-hidden="true"
      className={`relative h-7 w-12 shrink-0 rounded-full motion-safe:transition-colors motion-safe:duration-200 ${
        checked ? "bg-brand-700 dark:bg-brand-500" : "bg-slate-500"
      }`}
    >
      <span
        className={`absolute left-1 top-1 size-5 motion-safe:transition-transform motion-safe:duration-[280ms] motion-safe:ease-[cubic-bezier(.32,0,.2,1.1)] ${
          checked ? "translate-x-5" : ""
        }`}
      >
        <span ref={thumb} className="block size-full rounded-full bg-[#fff]" />
      </span>
    </span>
  );
}
