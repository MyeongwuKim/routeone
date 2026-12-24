import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

let server, renderer, layout, records;
const styles = ["magazine", "film", "polaroid", "postcard", "journal", "blocks", "pixel", "fantasy"];
const stops = Array.from({ length: 6 }, (_, i) => ({
  id: String(i), title: "Place " + i, dayIndex: i < 3 ? 1 : 2, lat: 37 + i, lng: 127 + i,
}));

before(async () => {
  server = await createServer({
    configFile: false, root: fileURLToPath(new URL("..", import.meta.url)),
    envDir: fileURLToPath(new URL(".", import.meta.url)),
    resolve: { alias: { "@": fileURLToPath(new URL("../src", import.meta.url)) } },
    server: { middlewareMode: true, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  const load = path => server.ssrLoadModule("/src/features/my-route/" + path + ".ts");
  renderer = await load("services/travelCardRenderer");
  layout = await load("utils/travelCardPhotoLayout");
  records = await load("services/travelCardRecord");
});
after(async () => { await server?.close(); });

test("8개 스타일에서 사진과 방문 기록 영역이 겹치지 않는다", () => {
  for (const style of styles) {
    const box = layout.getTravelCardContentFrame(style);
    for (const [places, route] of [[true, true], [false, true], [true, false]]) {
      for (let count = 1; count <= 4; count++) {
        const frames = renderer.getTravelCardPhotoFrames(count, style, places, route);
        assert.equal(frames.length, count);
        frames.forEach(({ x, y, width, height }, index) => {
          assert.ok(x >= box.x && x + width <= box.x + box.width && y >= box.y);
          assert.ok(y + height < box.y + box.height - layout.TRAVEL_CARD_RECORD_HEIGHT);
          for (const f of frames.slice(0, index)) {
            assert.ok(x >= f.x + f.width || y >= f.y + f.height || x + width <= f.x || y + height <= f.y);
          }
        });
      }
    }
  }
});

test("미니맵은 북쪽을 위로 두고 경도 보정 후에도 동일한 축척을 쓴다", () => {
  const box = { x: 0, y: 0, width: 900, height: 300 };
  const [a, b] = records.projectTravelStops([{ lat: 59, lng: 0 }, { lat: 61, lng: 2 }], box);
  assert.equal(a.y - b.y, 300);
  assert.ok(Math.abs(b.x - a.x - 150) < 0.001);
  assert.equal(records.projectTravelStops([stops[0]], box)[0].x, 450);
});

test("사진 없이도 목록과 경로를 따로 그리며 일차 사이에는 선을 잇지 않는다", async t => {
  const text = [], strokes = [], images = [];
  const ctx = {
    measureText: value => ({ width: value.length * 16 }),
    fillText: (...args) => text.push(args),
    stroke: () => strokes.push(ctx.lineWidth),
    drawImage: (...args) => images.push(args),
  };
  for (const key of "save restore beginPath closePath moveTo lineTo fill rect fillRect clip arc translate rotate strokeRect setLineDash bezierCurveTo".split(" ")) {
    ctx[key] = () => {};
  }
  const canvas = { getContext: () => ctx, toDataURL: () => "data:image/png,test" };
  const { document, Image } = globalThis;
  t.after(() => {
    if (document === undefined) delete globalThis.document;
    else globalThis.document = document;
    if (Image === undefined) delete globalThis.Image;
    else globalThis.Image = Image;
  });
  globalThis.document = { fonts: { load: async () => [] }, createElement: () => canvas, documentElement: { lang: "en" } };
  globalThis.Image = class {
    naturalWidth = 800;
    naturalHeight = 600;
    async decode() {}
  };
  const draft = { routeId: "test", photos: [], title: "여행", caption: "Trip", dateLabel: "", locationLabel: "", stops, dayIndex: 2, pageIndex: 1 };
  for (const [showPlaces, showRoute] of [[true, true], [false, true], [true, false], [false, false]]) {
    text.length = strokes.length = 0;
    const card = await renderer.renderTravelCard({ ...draft, showPlaces, showRoute });
    assert.equal(Boolean(card.dataUrl), showPlaces || showRoute);
    assert.equal(text.filter(([s]) => s.startsWith("Place")).length, showPlaces ? 6 : 0);
    assert.equal(strokes.filter(width => width === 7).length, showRoute ? 4 : 0);
    assert.match(card.fileName, /day-02-page-2.png$/);
  }
  const photos = stops.slice(0, 4).map(({ id }) => ({ id, url: "data:image/png,test", focal: { x: 0.5, y: 0.5 } }));
  for (const style of styles) {
    text.length = images.length = 0;
    const card = await renderer.renderTravelCard({ ...draft, style, photos, background: "custom",
      customBackgroundDataUrl: "data:image/png,test", stops: stops.map(() => stops[0]) });
    assert.deepEqual(card.errors, {});
    assert.equal(canvas.width, 1080);
    assert.equal(canvas.height, 1350);
    assert.equal(images.length, 5);
    const markers = text.filter(([value]) => /^([789]|1[012])$/.test(value));
    assert.equal(markers.length, 12);
    markers.forEach(([, x, y], i) => {
      for (const [, a, b] of markers.slice(0, i)) assert.ok(Math.hypot(x - a, y - b) >= 42);
    });
  }
});
