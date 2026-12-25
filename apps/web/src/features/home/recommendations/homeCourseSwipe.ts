export type SwipeAxis = "pending" | "horizontal" | "vertical";

/** 초반 세로 흔들림은 허용하되 이미 세로로 스크롤한 뒤에는 카드를 넘기지 않는다. */
export function courseSwipeAxis(axis: SwipeAxis, dx: number, dy: number): SwipeAxis {
  const x = Math.abs(dx);
  const y = Math.abs(dy);
  if (axis === "vertical" || (y >= 40 && y > x * 1.4)) return "vertical";
  if (axis === "horizontal" || (x >= 8 && x > y)) return "horizontal";
  return "pending";
}

/** 짧은 플릭과 천천히 미는 동작을 구분하고 손을 뗀 최종 방향으로 한 장만 이동한다. */
export function courseSwipeStep(axis: SwipeAxis, dx: number, dy: number, duration: number) {
  const distance = Math.abs(dx);
  if (axis === "vertical" || distance <= Math.abs(dy) || distance < (duration < 220 ? 16 : 24)) return 0;
  return dx < 0 ? 1 : -1;
}
