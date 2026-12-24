import assert from "node:assert/strict";
import { test } from "node:test";
import { withDevHistoryPhoto } from "../src/modules/routes/devHistorySeed.ts";
import { fetchPosterImageDataUrl } from "../src/modules/routes/routeImage.service.ts";

const source = "https://tong.visitkorea.or.kr/cms/resource/16/4143316_image2_1.JPG";

test("개발 기록의 장소 사진만 보완하며 기존 사진과 인증 정보는 바꾸지 않는다", () => {
  const stop = { verificationPhotoUrl: "routeone-test://history-seed/trip/1/1", place: { title: "오죽헌", imageUrl: null } };
  const resolved = withDevHistoryPhoto(stop);
  assert.equal(resolved.place.imageUrl, source);
  assert.equal(resolved.verificationPhotoUrl, stop.verificationPhotoUrl);
  assert.equal(stop.place.imageUrl, null);
  assert.equal(withDevHistoryPhoto(resolved), resolved);
  for (const verificationPhotoUrl of [null, "routeone-test://visit-photo/1", "https://imagedelivery.net/public/test"]) {
    const original = { ...stop, verificationPhotoUrl };
    assert.equal(withDevHistoryPhoto(original), original);
  }
});

test("관광공사 공개 사진과 기존 CDN만 허용하고 리디렉션을 따르지 않는다", async t => {
  const fetch = t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(options.redirect, "error");
    return new Response("photo", { headers: { "Content-Type": "image/jpg" } });
  });
  for (const url of [source, source.replace("resource", "resource_photo"), "https://imagedelivery.net/test/image/public"]) {
    assert.equal(await fetchPosterImageDataUrl(url), "data:image/jpeg;base64,cGhvdG8=");
  }
  for (const url of [
    source.replace("https:", "http:"), source.replace(".kr/", ".kr.example.org/"),
    source.replace(".kr/", ".kr:8123/"), source.replace("://", "://user@"),
    source.replace("resource", "other"), source + "?url=other", source + ".svg",
  ]) await assert.rejects(fetchPosterImageDataUrl(url), /사용할 수 없는 이미지/);
  assert.equal(fetch.mock.callCount(), 3);
});

test("지원하지 않는 형식과 크기 초과 응답은 헤더가 없어도 거부한다", async t => {
  const fetch = t.mock.method(globalThis, "fetch", async () => new Response("html", { headers: { "Content-Type": "text/html" } }));
  assert.equal(await fetchPosterImageDataUrl(source), null);
  const size = 8 * 1024 * 1024 + 1;
  fetch.mock.mockImplementation(async () => new Response("test", { headers: { "Content-Type": "image/png", "Content-Length": String(size) } }));
  await assert.rejects(fetchPosterImageDataUrl(source), /너무 큽니다/);
  fetch.mock.mockImplementation(async () => new Response(new Uint8Array(size), { headers: { "Content-Type": "image/png" } }));
  await assert.rejects(fetchPosterImageDataUrl(source), /너무 큽니다/);
});
