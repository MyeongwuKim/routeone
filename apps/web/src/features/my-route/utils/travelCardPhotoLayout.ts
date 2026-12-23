import type { TravelCardDraft, TravelCardPhoto, TravelCardStyle } from "../models/travelCard";

export const TRAVEL_CARD_PHOTO_BACKGROUND = "#fffcf5";
export const MAX_TRAVEL_CARD_PHOTO_ZOOM = 3;

/**
 * 원본 크기·프레임·사진 구도로 프레임 내부의 이미지 사각형을 계산한다.
 * 배율은 전체 보기와 3배 사이로 제한하며, 배율 없는 기존 사진은 틀 채움으로 표시한다.
 * 반환 좌표는 프레임 왼쪽 위 기준으로 편집 미리보기·터치 이동·PNG 출력이 함께 사용한다.
 */
export function getTravelCardPhotoLayout(
  image: { width: number; height: number },
  frame: { width: number; height: number },
  photo: Pick<TravelCardPhoto, "focal" | "zoom">,
) {
  const cover = Math.max(frame.width / image.width, frame.height / image.height);
  const minZoom = Math.min(frame.width / image.width, frame.height / image.height) / cover;
  const zoom = Math.max(minZoom, Math.min(MAX_TRAVEL_CARD_PHOTO_ZOOM, typeof photo.zoom === "number" && Number.isFinite(photo.zoom) ? photo.zoom : 1));
  const width = image.width * cover * zoom;
  const height = image.height * cover * zoom;
  const align = (value: number) => Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0.5;
  return { x: (frame.width - width) * align(photo.focal.x), y: (frame.height - height) * align(photo.focal.y), width, height, zoom, minZoom };
}

export type TravelCardFrame = { x: number; y: number; width: number; height: number };

/** 하단 문구 위에서 사진과 방문 기록이 나눠 쓰는 영역이다. 필름 천공과 엽서 소인은 제외한다. */
export function getTravelCardContentFrame(style: TravelCardStyle): TravelCardFrame {
  switch (style) {
    case "film": return { x: 94, y: 80, width: 892, height: 848 };
    case "polaroid": return { x: 100, y: 122, width: 880, height: 820 };
    case "postcard": return { x: 60, y: 174, width: 960, height: 792 };
    case "magazine": return { x: 54, y: 54, width: 972, height: 906 };
    default: return { x: 80, y: 180, width: 920, height: 770 };
  }
}

export const TRAVEL_CARD_RECORD_HEIGHT = 380;

/** 사진 페이지만 남은 DAY에서는 지도나 목록을 위한 빈칸을 만들지 않는다. */
export function getTravelCardRecordOptions(draft: TravelCardDraft) {
  const isDay = draft.dayIndex !== undefined;
  const stops = draft.stops?.slice(0, 6) ?? [];
  const showPlaces = (draft.showPlaces ?? isDay) && stops.length > 0;
  const showRoute = (draft.showRoute ?? isDay) && stops.some(stop =>
    Number.isFinite(stop.lat) && Number.isFinite(stop.lng) && Math.abs(stop.lat) <= 90 && Math.abs(stop.lng) <= 180);
  return { stops, showPlaces, showRoute };
}

/** 크롭과 PNG가 공유하는 1080×1350 좌표다. 행 경계를 정수로 맞춰 사진 사이에 반투명 픽셀이 생기지 않게 한다. */
export function getTravelCardPhotoFrames(count: number, style: TravelCardStyle = "magazine", showPlaces = false, showRoute = false): TravelCardFrame[] {
  if (count < 1) return [];
  const size = Math.min(count, 4);
  const row = (x: number, y: number, height: number, columns: number, gap: number) => {
    const step = (1080 - 2 * x + gap) / columns;
    return Array.from({ length: columns }, (_, index) => {
      const left = Math.round(index * step);
      return { x: x + left, y, width: Math.round((index + 1) * step) - left - gap, height };
    });
  };

  const hasRecord = showPlaces || showRoute;
  if (hasRecord || ["journal", "blocks", "pixel", "fantasy"].includes(style)) {
    const frame = getTravelCardContentFrame(style);
    const gap = style === "blocks" ? 32 : 16;
    const height = frame.height - (hasRecord ? TRAVEL_CARD_RECORD_HEIGHT + gap : 0);
    if (size <= 2) return row(frame.x, frame.y, height, size, gap);
    const top = Math.floor((height - gap) / 2);
    return [
      ...row(frame.x, frame.y, top, size - 2, gap),
      ...row(frame.x, frame.y + top + gap, height - top - gap, 2, gap),
    ];
  }

  if (style === "film") {
    if (size === 1) return row(94, 80, 848, 1, 0);
    if (size === 2) return [...row(94, 80, 416, 1, 0), ...row(94, 512, 416, 1, 0)];
    return [...row(94, 80, 416, size - 2, 16), ...row(94, 512, 416, 2, 16)];
  }
  if (style === "polaroid") {
    if (size <= 2) return row(100, 122, 820, size, 20);
    return [...row(100, 122, 400, size - 2, 20), ...row(100, 542, 400, 2, 20)];
  }
  if (style === "postcard") {
    if (size === 1) return row(60, 174, 792, 1, 0);
    const step = 804 / (size - 1);
    return [
      { x: 60, y: 174, width: 576, height: 792 },
      ...Array.from({ length: size - 1 }, (_, index) => ({ x: 648, y: 174 + index * step, width: 372, height: step - 12 })),
    ];
  }
  // 기존 매거진 대표 사진은 저장된 초점과 배율을 같은 구도로 재현한다.
  if (size === 1) return row(54, 54, 906, 1, 0);
  if (size === 2) return [
    { x: 54, y: 54, width: 620, height: 906 },
    { x: 688, y: 54, width: 338, height: 906 },
  ];
  return [...row(54, 54, 580, 1, 0), ...row(54, 648, 312, size - 1, 14)];
}
