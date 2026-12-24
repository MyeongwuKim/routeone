import type { AppLanguage } from "@/stores/appLanguageStore";
import type { MyRoute } from "../types";
import { createTravelCardSource, type TravelCardDraft } from "./travelCard";

type CardPage = {
  draft: TravelCardDraft;
  titleEdited: boolean;
  savedLayout: string;
  savedBackground?: string | null;
};

/** 전체와 각 DAY는 마지막으로 본 페이지와 숨겨진 페이지의 편집본까지 각각 유지한다. */
export type TravelCardPages = {
  pages: CardPage[];
  index: number;
  stopPages: number;
  initialMissingPhotoIds: string[];
};

function layoutKey(draft: TravelCardDraft) {
  // 표시 옵션은 함께 변경되지만 각 PNG의 저장 시점은 다르다.
  return JSON.stringify([draft.title, draft.caption, draft.style, draft.background, draft.showPlaces, draft.showRoute,
    draft.photos.map(photo => [photo.id, photo.focal.x, photo.focal.y, photo.zoom ?? 1])]);
}

/** 큰 배경 이미지 문자열은 직렬화하지 않고 원본 참조로 따로 비교한다. */
function hasCardChanges(page: CardPage) {
  return page.savedLayout !== layoutKey(page.draft) || page.savedBackground !== page.draft.customBackgroundDataUrl;
}

/** 페이지가 줄어들어 숨겨진 장의 수정도 닫기 전에 확인한다. */
export function hasGroupChanges(group: TravelCardPages) {
  return group.pages.some(hasCardChanges);
}

/** 페이지 자동 이동을 포함해 다른 카드의 미리보기가 로딩 중에 남지 않게 한다. */
export function sameCardPage(current: TravelCardDraft | null, previous?: TravelCardDraft) {
  return Boolean(current && previous && current.routeId === previous.routeId &&
    current.dayIndex === previous.dayIndex && current.pageIndex === previous.pageIndex);
}

/** 저장이 완료된 한 장만 비교 기준을 갱신한다. */
export function saveCardPage(group: TravelCardPages) {
  const pages = group.pages.slice();
  const page = pages[group.index];
  pages[group.index] = { ...page, savedLayout: layoutKey(page.draft), savedBackground: page.draft.customBackgroundDataUrl };
  return { ...group, pages };
}

/** 여행 전체는 장소나 경로가 켜진 경우에만 여러 장을 노출한다. */
export function cardPageCount(group: TravelCardPages) {
  const { dayIndex, showPlaces, showRoute } = group.pages[0].draft;
  const photoPages = dayIndex === undefined ? 0 : group.pages.findLastIndex(page => page.draft.photos.length > 0) + 1;
  return Math.max(1, photoPages, showPlaces || showRoute ? group.stopPages : 0);
}

/** 사진 준비 중 실패한 후보까지 소비해 다음 DAY 페이지에 대체 사진이 중복되지 않게 한다. */
export async function prepareCardPages(
  route: MyRoute, language: AppLanguage, dayIndex: number | undefined,
  prepare: (draft: TravelCardDraft, current: () => boolean) => Promise<{ draft: TravelCardDraft; missingPhotoIds: string[] }>,
  current: () => boolean,
): Promise<TravelCardPages> {
  const source = createTravelCardSource(route, language, dayIndex);
  const pages: CardPage[] = [];
  const initialMissingPhotoIds: string[] = [];
  let cursor = 0;
  while (pages.length < source.stopPages || (dayIndex !== undefined && cursor < source.candidates.length)) {
    const draft = source.page(pages.length);
    draft.photos = [];
    if (cursor < source.candidates.length && (dayIndex !== undefined || !pages.length)) {
      const result = await prepare({ ...draft, candidates: source.candidates.slice(cursor) }, current);
      if (!current()) throw new Error("Travel card session closed.");
      draft.photos = result.draft.photos;
      initialMissingPhotoIds.push(...result.missingPhotoIds);
      cursor += draft.photos.length + result.missingPhotoIds.length;
    }
    if (pages.length < source.stopPages || draft.photos.length) {
      pages.push({ draft, titleEdited: false, savedLayout: layoutKey(draft) });
    }
  }
  return { pages, index: 0, stopPages: source.stopPages, initialMissingPhotoIds };
}

/** 장소·경로 옵션은 같은 일정의 페이지 수를 결정한다. 문구, 사진, 스타일은 각 장에만 적용한다. */
export function editCardPage(group: TravelCardPages, change: (draft: TravelCardDraft) => TravelCardDraft, markTitleEdited: boolean) {
  const active = group.pages[group.index];
  const next = change(active.draft);
  const { showPlaces, showRoute } = next;
  const pages = group.pages.map((page, index) => {
    if (index === group.index) {
      const draft = { ...next, photos: next.photos.slice(0, 4), stops: page.draft.stops, dayIndex: page.draft.dayIndex, pageIndex: index };
      return { ...page, draft, titleEdited: page.titleEdited || markTitleEdited || next.title !== page.draft.title };
    }
    if (page.draft.showPlaces === showPlaces && page.draft.showRoute === showRoute) return page;
    return { ...page, draft: { ...page.draft, showPlaces, showRoute } };
  });
  // 장소가 있으면 표시 옵션을 다시 켤 때 복원한다. 사진만 있던 장은 마지막 사진을 지우면 제거한다.
  const removePage = group.index >= group.stopPages && !next.photos.length;
  if (removePage) {
    pages.splice(group.index, 1);
    for (let index = group.index; index < pages.length; index++) {
      const page = pages[index];
      pages[index] = { ...page, draft: { ...page.draft, pageIndex: index } };
    }
  }
  const updated = { ...group, pages };
  const index = removePage ? group.index - 1 : group.index;
  return { ...updated, index: Math.min(index, cardPageCount(updated) - 1) };
}
