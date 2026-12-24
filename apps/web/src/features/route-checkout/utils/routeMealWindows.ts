/** 자동 배치와 차량 이동시간 검증, 구간 추천이 사용하는 도착 시각 기준이다. */
export const mealWindows = {
  lunch: [690, 800],
  dinner: [1050, 1150],
} as const;

export function mealAt(minutes: number) {
  if (minutes >= mealWindows.lunch[0] && minutes <= mealWindows.lunch[1]) return "lunch";
  if (minutes >= mealWindows.dinner[0] && minutes <= mealWindows.dinner[1]) return "dinner";
  return null;
}
