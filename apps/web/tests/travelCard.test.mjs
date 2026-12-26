import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

let server;
let cards;
let renderer;
let layout;
let prepareBackground;
const styles = ["magazine", "film", "polaroid", "postcard"];

before(async () => {
  server = await createServer({
    configFile: false,
    root: fileURLToPath(new URL("..", import.meta.url)),
    envDir: fileURLToPath(new URL(".", import.meta.url)),
    resolve: { alias: { "@": fileURLToPath(new URL("../src", import.meta.url)) } },
    server: { middlewareMode: true, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  renderer = await server.ssrLoadModule("/src/features/my-route/services/travelCardRenderer.ts");
  ({ prepareRouteCompletionPosterBackgroundImage: prepareBackground } =
    await server.ssrLoadModule("/src/features/my-route/routeCompletionPoster.ts"));
  layout = await server.ssrLoadModule("/src/features/my-route/utils/travelCardPhotoLayout.ts");
  cards = await server.ssrLoadModule("/src/features/my-route/models/travelCard.ts");
});

after(async () => { await server?.close(); });

const albumPng = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j0h8AAAAASUVORK5CYII=";

test("카드·영상·배경 사진은 크기와 파일 헤더를 확인한 뒤에만 로컬 URL을 만든다", async t => {
  const create = t.mock.method(URL, "createObjectURL", () => "blob:local");
  const photo = new File([Buffer.from(albumPng.split(",")[1], "base64")], "test.png", { type: "image/png" });
  for (const prepare of [renderer.prepareTravelCardAlbumPhoto, prepareBackground]) {
    await assert.rejects(prepare(new File([], "empty.png", { type: "image/png" })), /Unsupported/);
    await assert.rejects(prepare(new File([photo], "album.jpg", { type: "image/jpeg" })), /Unsupported/);
    await assert.rejects(prepare({ size: 20 * 1024 * 1024 + 1 }), /Unsupported/);
    await assert.rejects(prepare("data:image/svg+xml;base64,PHN2Zy8+"), /Unsupported/);
  }
  assert.equal(create.mock.callCount(), 0);
});

test("앨범 원본은 픽셀 한도를 지키고 변환 실패와 성공 모두 임시 주소를 해제한다", async t => {
  const { document, Image } = globalThis;
  t.after(() => {
    if (document === undefined) delete globalThis.document;
    else globalThis.document = document;
    if (Image === undefined) delete globalThis.Image;
    else globalThis.Image = Image;
  });
  const photo = new File([Buffer.from(albumPng.split(",")[1], "base64")], "album.png", { type: "image/png" });
  t.mock.method(URL, "createObjectURL", () => "blob:local");
  const revoke = t.mock.method(URL, "revokeObjectURL", () => {});
  const decode = t.mock.fn();
  const drawImage = t.mock.fn();
  let width = 10000;
  globalThis.Image = class {
    naturalWidth = width;
    naturalHeight = 6000;
    decode = decode;
    set src(_) { this.onload(); }
  };
  const canvas = { getContext: () => ({ fillRect() {}, drawImage }), toDataURL: type => type };
  globalThis.document = { createElement: () => canvas };
  await assert.rejects(renderer.prepareTravelCardAlbumPhoto(photo), /dimensions/);
  await assert.rejects(prepareBackground(photo), /dimensions/);
  assert.equal(decode.mock.callCount(), 0);
  assert.equal(revoke.mock.callCount(), 2);
  width = 8000;
  assert.equal(await renderer.prepareTravelCardAlbumPhoto(photo), "image/jpeg");
  assert.deepEqual(drawImage.mock.calls[0].arguments.slice(1), [0, 0, 1920, 1440]);
  assert.equal(await prepareBackground(photo), "image/jpeg");
  assert.deepEqual(drawImage.mock.calls[1].arguments.slice(1), [1600, 0, 4800, 6000, 0, 0, 1080, 1350]);
  width = 4000;
  assert.equal(await prepareBackground(albumPng), "image/jpeg");
  assert.deepEqual(drawImage.mock.calls[2].arguments.slice(1), [0, 500, 4000, 5000, 0, 0, 1080, 1350]);
  assert.equal(revoke.mock.callCount(), 4);
  assert.equal(canvas.width, 0);
});

function makeRoute() {
  const stop = (id, order, visitStatus = "VISITED") => ({
    id, order, visitStatus, visitedAt: visitStatus === "VISITED" ? "2026-09-07T10:00:00Z" : null,
    verificationPhotoUrl: `https://example.test/${id}.jpg`,
    place: { title: id },
  });
  const days = [
    { id: "day-2", dayIndex: 2, date: "2026-09-08", stops: [stop("d", 2), stop("c", 1)] },
    { id: "day-1", dayIndex: 1, date: "2026-09-07", stops: [stop("b", 2), stop("skip", 3, "SKIPPED"), stop("a", 1)] },
    { id: "day-3", dayIndex: 3, date: "2026-09-09", stops: [stop("pending", 2, "PENDING"), stop("unfinished", 1)] },
  ];
  return { id: "trip-1", isMine: true, travelStartDate: "2026-09-07", travelEndDate: "2026-09-09", days, stops: days.flatMap(day => day.stops) };
}

test("여러 DAY의 실제 방문 사진을 순서대로 대표 카드 한 장의 초안에 담으며 루트는 변경하지 않는다", () => {
  const route = makeRoute();
  const original = structuredClone(route);
  const draft = cards.createTravelCardDraft(route, "ko");
  assert.equal(draft.routeId, "trip-1");
  assert.equal(draft.style, "magazine");
  assert.equal(draft.background, "paper");
  assert.deepEqual(draft.photos.map(photo => photo.id), ["a", "b", "c", "d"]);
  assert.deepEqual(draft.candidates.map(photo => photo.id), ["a", "b", "c", "d"]);
  assert.equal(draft.title, "나의 여행 기록");
  assert.equal(draft.caption, "");
  assert.deepEqual(route, original);
});

test("전부 건너뛴 여행·미완료 여행·다른 사람의 루트는 생성할 수 없고 사진 없는 방문 기록은 앨범 선택으로 시작한다", () => {
  const route = makeRoute();
  for (const visitStatus of ["SKIPPED", "PENDING"]) {
    const invalid = structuredClone(route);
    invalid.days.forEach(day => day.stops.forEach(stop => { stop.visitStatus = visitStatus; stop.visitedAt = null; }));
    assert.throws(() => cards.createTravelCardDraft(invalid, "ko"));
  }
  assert.throws(() => cards.createTravelCardDraft({ ...route, isMine: false }, "ko"));
  route.days.forEach(day => day.stops.forEach(stop => { stop.verificationPhotoUrl = null; }));
  const draft = cards.createTravelCardDraft(route, "en");
  assert.deepEqual(draft.photos, []);
  assert.equal(draft.title, "My travel memories");
});

test("중복 사진을 제외하고 최대 네 장을 고르며 과거 DAY 없는 루트도 날짜와 함께 읽는다", () => {
  const route = makeRoute();
  route.days = [];
  route.stops = Array.from({ length: 7 }, (_, index) => ({
    ...route.stops[0], id: `stop-${index}`, order: index,
    verificationPhotoUrl: `https://example.test/photo-${Math.floor(index / 2)}.jpg`,
  }));
  const draft = cards.createTravelCardDraft(route, "ko");
  assert.deepEqual(draft.photos.map(photo => photo.id), ["stop-0", "stop-2", "stop-4", "stop-6"]);
  assert.ok(draft.dateLabel.includes("2026"));
  assert.ok(draft.dateLabel.includes("9월 7일"));
});

test("날짜가 없거나 잘못된 이전 여행은 날짜를 만들어 내지 않고 카드 편집을 시작한다", () => {
  for (const date of [null, "not-a-date", "2026-02-30"]) {
    const route = { ...makeRoute(), travelStartDate: date, travelEndDate: date };
    const draft = cards.createTravelCardDraft(route, "ko");
    assert.equal(draft.dateLabel, "");
    assert.equal(draft.photos.length, 4);
  }
});

test("스타일을 생략하면 기존 매거진의 대표 사진과 전체 보기 여백을 유지한다", () => {
  const frames = renderer.getTravelCardPhotoFrames;
  assert.deepEqual(frames(4), frames(4, "magazine"));
  assert.deepEqual(frames(4)[0], { x: 54, y: 54, width: 972, height: 580 });
  assert.deepEqual(frames(1)[0], { x: 54, y: 54, width: 972, height: 906 });
  assert.equal(layout.TRAVEL_CARD_PHOTO_BACKGROUND, "#fffcf5");
});

test("모든 스타일에서 1~4장의 프레임이 겹치지 않고 제목 위에 배치된다", () => {
  for (const style of styles) {
    assert.deepEqual(renderer.getTravelCardPhotoFrames(0, style), []);
    for (let count = 1; count <= 4; count++) {
      const frames = renderer.getTravelCardPhotoFrames(count, style);
      assert.equal(frames.length, count);
      frames.forEach(({ x, y, width, height }, index) => {
        assert.ok([x, y, width, height].every(Number.isInteger));
        assert.ok(x >= 0 && y >= 0 && width > 0 && height > 0 && x + width <= 1080 && y + height <= 976);
        for (const other of frames.slice(0, index)) {
          assert.ok(x >= other.x + other.width || x + width <= other.x || y >= other.y + other.height || y + height <= other.y);
        }
      });
    }
  }
});

test("스타일·배경이 바뀌어도 PNG는 크롭과 같은 좌표·배율로 사진을 그린다", async t => {
  const draws = [];
  const papers = new Set();
  const context = {
    measureText: text => ({ width: text.length * 20 }),
    fillRect(x, y, w, h) {
      if (w === 1080 && h === 1350) papers.add(this.fillStyle);
    },
    drawImage: (_, ...rect) => draws.push(rect),
  };
  for (const method of "save restore beginPath closePath moveTo lineTo stroke fill rect clip arc translate rotate fillText strokeRect setLineDash bezierCurveTo".split(" ")) {
    context[method] = () => {};
  }
  const canvas = { getContext: () => context, toDataURL: () => "data:image/png,card" };
  const { document, Image } = globalThis;
  t.after(() => {
    if (document === undefined) delete globalThis.document;
    else globalThis.document = document;
    if (Image === undefined) delete globalThis.Image;
    else globalThis.Image = Image;
  });
  globalThis.document = { fonts: { load: async () => [] }, createElement: () => canvas };
  globalThis.Image = class {
    naturalWidth = 1200;
    naturalHeight = 800;
    async decode() {}
  };
  const draft = cards.createTravelCardDraft(makeRoute(), "ko");
  const photos = draft.photos.map((photo, index) => ({
    ...photo, url: "data:image/png,test", focal: { x: 0.2, y: 0.8 }, zoom: [0, 1, 2, 3][index],
  }));
  for (const style of styles) {
    papers.clear();
    for (const background of ["paper", "sea", "forest", "sunset"]) {
      draws.length = 0;
      const card = await renderer.renderTravelCard({ ...draft, photos, style, background, caption: "A day in 강릉" });
      assert.deepEqual(card.errors, {});
      const expected = renderer.getTravelCardPhotoFrames(4, style).map((frame, index) => {
        const crop = layout.getTravelCardPhotoLayout({ width: 1200, height: 800 }, frame, photos[index]);
        return [frame.x + crop.x, frame.y + crop.y, crop.width, crop.height];
      });
      assert.deepEqual(draws, expected);
    }
    assert.equal(papers.size, 4);
  }
});
