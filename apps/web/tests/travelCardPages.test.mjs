import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

let server, cards;
before(async () => {
  server = await createServer({
    configFile: false,
    root: fileURLToPath(new URL("..", import.meta.url)),
    envDir: fileURLToPath(new URL(".", import.meta.url)),
    resolve: { alias: { "@": fileURLToPath(new URL("../src", import.meta.url)) } },
    server: { middlewareMode: true, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  cards = await server.ssrLoadModule("/src/features/my-route/models/travelCardPages.ts");
});
after(async () => { await server?.close(); });

function route(count, photos = true) {
  const stops = Array.from({ length: count }, (_, order) => ({
    id: String(order), order, visitStatus: "VISITED", visitedAt: "2026-09-07T10:00:00Z",
    verificationPhotoUrl: photos ? `photo-${order}` : null,
    place: { title: String(order), lat: 37, lng: 128, regionCode: "강릉" },
  })).reverse();
  return { id: "trip", isMine: true, stops, days: [{ dayIndex: 2, date: "2026-09-07", stops }] };
}

async function prepare(draft) {
  const photos = [], missingPhotoIds = [];
  for (const photo of draft.candidates) {
    if (photo.id === "1") missingPhotoIds.push(photo.id);
    else photos.push(photo);
    if (photos.length === 4) break;
  }
  return { draft: { ...draft, photos }, missingPhotoIds };
}

test("DAY는 누락 사진을 보충하고 사진과 장소를 별도 순서로 나눈다", async () => {
  const group = await cards.prepareCardPages(route(10), "ko", 2, prepare, () => true);
  const drafts = group.pages.map(page => page.draft);
  assert.deepEqual(group.initialMissingPhotoIds, ["1"]);
  assert.equal(cards.cardPageCount(group), 3);
  assert.deepEqual(drafts.map(d => d.photos.length), [4, 4, 1]);
  assert.deepEqual(drafts.flatMap(d => d.photos.map(p => p.id)), "023456789".split(""));
  assert.deepEqual(drafts.map(d => d.stops.length), [6, 4, 0]);
  assert.deepEqual(drafts.flatMap(d => d.stops.map(p => p.id)), "0123456789".split(""));
  assert.match(drafts[0].title, /강릉.*9월 7일/);
  assert.equal(drafts[0].style, "journal");
  assert.ok(drafts[0].showPlaces && drafts[0].showRoute);
  assert.ok(!cards.sameCardPage(drafts[0], drafts[1]));
  assert.ok(!cards.sameCardPage(drafts[0], { ...drafts[0], dayIndex: undefined }));
  assert.ok(cards.sameCardPage(drafts[0], { ...drafts[0], caption: "new" }));
});

test("전체는 한 장에서 시작하고 숨겨진 장의 수정은 다른 장 저장 후에도 남는다", async () => {
  let group = await cards.prepareCardPages(route(13, false), "en", undefined, prepare, () => true);
  const edit = patch => { group = cards.editCardPage(group, draft => ({ ...draft, ...patch }), false); };
  assert.equal(cards.cardPageCount(group), 1);
  assert.equal(group.pages[0].draft.style, "magazine");
  assert.ok(!cards.hasGroupChanges(group));
  edit({ showRoute: true });
  assert.equal(cards.cardPageCount(group), 3);
  group = { ...group, index: 2 };
  edit({ caption: "last", background: "custom", customBackgroundDataUrl: "data:image/png,last" });
  edit({ showRoute: false });
  assert.equal(group.index, 0);
  group = cards.saveCardPage(group);
  assert.ok(cards.hasGroupChanges(group));
  edit({ showPlaces: true });
  assert.equal(group.pages[2].draft.caption, "last");
  group = cards.saveCardPage({ ...group, index: 2 });
  assert.ok(cards.hasGroupChanges(group));
  group = cards.saveCardPage({ ...group, index: 0 });
  assert.ok(cards.hasGroupChanges(group));
  group = cards.saveCardPage({ ...group, index: 1 });
  assert.ok(!cards.hasGroupChanges(group));
  group = { ...group, index: 2 };
  edit({ customBackgroundDataUrl: "data:image/png,new" });
  assert.ok(cards.hasGroupChanges(group));
});

test("없는 날짜와 이미 닫힌 세션의 사진 준비 결과를 거부한다", async () => {
  await assert.rejects(cards.prepareCardPages(route(2), "ko", 1, prepare, () => true));
  await assert.rejects(cards.prepareCardPages(route(2), "ko", 2, prepare, () => false));
});

const allPhotos = async draft => ({ draft: { ...draft, photos: draft.candidates.slice(0, 4) }, missingPhotoIds: [] });

test("두 장인 DAY에서 장소·경로 옵션을 바꾸면 두 장을 모두 저장해야 종료 확인이 사라진다", async () => {
  for (const option of ["showPlaces", "showRoute"]) {
    let group = await cards.prepareCardPages(route(8), "ko", 2, allPhotos, () => true);
    const toggle = () => cards.editCardPage(group, draft => ({ ...draft, [option]: !draft[option] }), false);
    assert.equal(cards.cardPageCount(group), 2);
    group = toggle();
    assert.ok(group.pages.every(page => !page.draft[option]));
    group = cards.saveCardPage(group);
    assert.ok(cards.hasGroupChanges(group));
    // 원래 옵션으로 돌아가면 이번에는 방금 저장한 첫 장만 변경된 상태다.
    group = toggle();
    assert.ok(cards.hasGroupChanges(group));
    group = cards.saveCardPage(group);
    assert.ok(!cards.hasGroupChanges(group));
    group = cards.saveCardPage(toggle());
    group = cards.saveCardPage({ ...group, index: 1 });
    assert.ok(!cards.hasGroupChanges(group));
  }
});

test("방문지와 사진이 다섯 개인 DAY에서 마지막 사진 전용 장을 비우면 첫 장으로 돌아간다", async () => {
  const group = await cards.prepareCardPages(route(5), "ko", 2, allPhotos, () => true);
  assert.equal(cards.cardPageCount(group), 2);
  assert.equal(group.pages[1].draft.photos.length, 1);
  assert.equal(group.pages[1].draft.stops.length, 0);
  const next = cards.editCardPage({ ...group, index: 1 }, draft => ({ ...draft, photos: [] }), false);
  assert.equal(cards.cardPageCount(next), 1);
  assert.equal(next.index, 0);
  assert.deepEqual(next.pages[0].draft, group.pages[0].draft);
  assert.ok(!cards.hasGroupChanges(cards.saveCardPage(next)));
});

test("사진을 지워도 표시할 방문지가 있으면 남기고 표시 옵션에 따라 다시 노출한다", async () => {
  let group = await cards.prepareCardPages(route(7), "ko", 2, allPhotos, () => true);
  group = cards.editCardPage({ ...group, index: 1 }, draft => ({ ...draft, photos: [], caption: "남은 장소" }), false);
  assert.equal(cards.cardPageCount(group), 2);
  assert.equal(group.pages[1].draft.stops.length, 1);
  group = cards.editCardPage(group, draft => ({ ...draft, showPlaces: false, showRoute: false }), false);
  assert.equal(cards.cardPageCount(group), 1);
  assert.equal(group.index, 0);
  group = cards.editCardPage(group, draft => ({ ...draft, showRoute: true }), false);
  assert.equal(cards.cardPageCount(group), 2);
  assert.equal(group.pages[1].draft.caption, "남은 장소");
});

test("중간 사진 전용 장을 없애면 뒤쪽 편집본과 저장 상태를 유지하고 페이지 번호를 당긴다", async () => {
  let group = await cards.prepareCardPages(route(17), "ko", 2, allPhotos, () => true);
  assert.equal(cards.cardPageCount(group), 5);
  group = cards.editCardPage({ ...group, index: 4 }, draft => ({ ...draft, caption: "마지막 장" }), false);
  group = cards.editCardPage({ ...group, index: 3 }, draft => ({ ...draft, photos: [] }), false);
  assert.equal(cards.cardPageCount(group), 4);
  assert.equal(group.index, 2);
  assert.equal(group.pages[3].draft.pageIndex, 3);
  assert.equal(group.pages[3].draft.caption, "마지막 장");
  assert.equal(group.pages[3].draft.photos[0].id, "16");
  assert.ok(cards.hasGroupChanges(group));
  assert.ok(!cards.hasGroupChanges(cards.saveCardPage({ ...group, index: 3 })));
});
