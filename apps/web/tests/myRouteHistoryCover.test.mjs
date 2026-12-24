import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

let server;
let getHistoryCoverPhotos;

before(async () => {
  server = await createServer({
    configFile: false,
    root: fileURLToPath(new URL("..", import.meta.url)),
    envDir: fileURLToPath(new URL(".", import.meta.url)),
    resolve: { alias: { "@": fileURLToPath(new URL("../src", import.meta.url)) } },
    server: { middlewareMode: true, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  ({ getHistoryCoverPhotos } = await server.ssrLoadModule("/src/features/my-route/pages/historyCoverPhotos.ts"));
});

after(async () => { await server?.close(); });

function stop(order, url, visitStatus = "VISITED") {
  return {
    id: String(order), order, visitStatus, place: { title: String(order) },
    verificationPhotoUrl: url, verificationPhotoPublicationConsent: false,
  };
}

const route = {
  isMine: true,
  days: [
    { dayIndex: 2, stops: [stop(5, "b"), stop(6, "c"), stop(7, "d")] },
    { dayIndex: 1, stops: [stop(4, "b"), stop(3, "a"), stop(2, "skip", "SKIPPED"), stop(1, "pending", "PENDING")] },
  ],
};

test("본인만 공개 미동의 사진을 볼 수 있고 실제 방문한 순서로 최대 세 장을 표시한다", () => {
  for (const isMine of [false, undefined]) {
    assert.deepEqual(getHistoryCoverPhotos({ ...route, isMine }, new Set()), []);
  }
  const photos = getHistoryCoverPhotos(route, new Set());
  assert.deepEqual(photos.map(p => [p.day.dayIndex, p.stopId]), [[1, "3"], [1, "4"], [2, "6"]]);
});

test("중복과 실패한 사진은 건너뛰고 사진이 없으면 풍경 표지를 사용한다", () => {
  assert.deepEqual(getHistoryCoverPhotos(route, new Set(["a"])).map(p => p.url), ["b", "c", "d"]);
  assert.deepEqual(getHistoryCoverPhotos(route, new Set(["a", "b", "c", "d"])), []);
  assert.deepEqual(getHistoryCoverPhotos({ isMine: true, days: [{ stops: [stop(1, null)] }] }, new Set()), []);
});

test("인증 사진이 없으면 방문한 장소의 대표 사진만 사용하고 중복과 실패를 제외한다", () => {
  const a = stop(1, "routeone-test://history-seed/trip/1/1");
  const b = stop(2, null);
  const c = stop(3, null, "SKIPPED");
  a.place.imageUrl = "http://tong.visitkorea.or.kr/cms/resource/1.jpg";
  b.place.imageUrl = "https://tong.visitkorea.or.kr/cms/resource/1.jpg";
  c.place.imageUrl = "https://tong.visitkorea.or.kr/cms/resource/2.jpg";
  const entry = { isMine: true, days: [{ dayIndex: 1, stops: [a, b, c] }] };
  assert.deepEqual(getHistoryCoverPhotos(entry, new Set()).map(p => p.url), [b.place.imageUrl]);
  assert.deepEqual(getHistoryCoverPhotos(entry, new Set([b.place.imageUrl])), []);
  b.verificationPhotoUrl = "personal";
  assert.deepEqual(getHistoryCoverPhotos(entry, new Set()).map(p => p.url), ["personal"]);
});
