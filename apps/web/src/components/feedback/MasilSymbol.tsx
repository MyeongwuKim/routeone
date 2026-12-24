import { useId } from "react";

/** 홈 상단 로고의 하늘 영역을 잘라 산 뒤로 해를 가린다. */
export default function MasilSymbol() {
  const sky = useId();
  return (
    <>
      <clipPath id={sky}>
        <path d="M0 0H110V65H101L73 35Q69 31 65 35L38 65H0Z" />
      </clipPath>
      <circle clipPath={`url(#${sky})`} cx="58" cy="37" r="15" fill="#ed853e" />
      <path fill="currentColor" d="M14 64V45H24V64ZM29 64V32L39 28V64ZM44 64L67 39Q69 37 71 39L82 51L86 47L97 64Z" />
      <g stroke="#69a187" strokeLinecap="round">
        <path d="M16.5 73.5H94.5" strokeWidth="5" />
        <path d="M33 83H78" strokeWidth="4" />
      </g>
    </>
  );
}
