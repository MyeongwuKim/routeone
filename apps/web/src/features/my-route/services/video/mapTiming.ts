import type { TravelVideoDraft } from "../../models/travelVideo";

/** 사진 수와 여행 범위에 따른 기본 길이. 지도에 더 필요한 시간은 장면 비중이 정해진 뒤 더한다. */
export function travelVideoDuration(scope: TravelVideoDraft["scope"], count: number) {
  if (count < 4) return 8 + 2 * count;
  return scope === "year" ? 25 : scope === "month" ? 20 : 15;
}

/** 최대 여섯 곳을 차례로 보여 주고 마지막 1초 동안 전체 경로를 남긴다. 단일 핀에는 이동이 없다. */
export function mapDuration(count: number) {
  if (count === 0) return 0;
  if (count === 1) return 3;
  return 5 + (Math.min(count, 6) - 2) * 0.45;
}
