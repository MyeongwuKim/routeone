import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const target = {
  uploadUrl: "https://upload.imagedelivery.net/fixture/image",
  imageId: "image",
  imageUrl: "https://imagedelivery.net/fixture/image/public",
  fileName: "photo.jpg",
};
// Image.decode는 각 테스트에서 대체하고 웹 전송에 넘긴 바이트만 검사한다.
const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0xff, 0xd9]);
const photo = { dataUrl: `data:image/jpeg;base64,${jpeg.toString("base64")}` };
let server, upload;

before(async () => {
  server = await createServer({
    configFile: false,
    root: fileURLToPath(new URL("..", import.meta.url)),
    envDir: fileURLToPath(new URL(".", import.meta.url)),
    resolve: { alias: { "@": fileURLToPath(new URL("../src", import.meta.url)) } },
    server: { middlewareMode: true, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  ({ uploadVerifiedVisitPhoto: upload } = await server.ssrLoadModule(
    "/src/features/my-route/services/visitPhotoService.ts"
  ));
});
after(async () => { await server?.close(); });

function setup(t, { decode = async () => {}, width = 1280, resultId = target.imageId } = {}) {
  const native = t.mock.fn(async () => null);
  const imageDecoder = t.mock.fn(decode);
  const fetch = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ success: true, result: { id: resultId } }));
  globalThis.window = { atob, RouteOneNative: { uploadVisitPhoto: native } };
  globalThis.Image = class {
    naturalWidth = width;
    naturalHeight = 720;
    decode = imageDecoder;
  };
  t.after(() => { delete globalThis.window; delete globalThis.Image; });
  return { native, fetch, imageDecoder };
}

test("허용된 HTTPS 업로드 주소인지 네이티브 전송보다 먼저 확인한다", async (t) => {
  const { native, fetch } = setup(t);
  for (const uploadUrl of [
    "invalid",
    "https://example.test/fixture",
    "http://upload.imagedelivery.net/fixture",
    "https://upload.imagedelivery.net:8443/fixture",
  ]) {
    await assert.rejects(upload({ ...target, uploadUrl }, { ...photo, uri: "fixture://photo" }), /업로드 URL/);
  }
  assert.equal(native.mock.callCount(), 0);
  assert.equal(fetch.mock.callCount(), 0);
});

test("네이티브 성공과 로컬 테스트 모드에서는 사진을 웹으로 다시 보내지 않는다", async (t) => {
  const { native, fetch, imageDecoder } = setup(t);
  native.mock.mockImplementation(async () => ({
    uploadedImageId: target.imageId,
    uploadedImageUrl: "https://example.test/other-variant",
  }));
  assert.equal(await upload(target, { ...photo, uri: "fixture://photo" }), target.imageUrl);
  assert.equal(await upload({ ...target, uploadUrl: "" }, photo), photo.dataUrl);
  assert.equal(native.mock.callCount(), 1);
  assert.equal(fetch.mock.callCount(), 0);
  assert.equal(imageDecoder.mock.callCount(), 0);
});

test("네이티브 미지원 시 JPEG를 검증하고 리디렉션·쿠키·참조 주소 없이 웹으로 보낸다", async (t) => {
  const { native, fetch, imageDecoder } = setup(t);
  assert.equal(await upload(target, { ...photo, uri: "fixture://photo" }), target.imageUrl);
  assert.equal(native.mock.callCount(), 1);
  assert.equal(imageDecoder.mock.callCount(), 1);
  assert.equal(fetch.mock.callCount(), 1);
  const [url, options] = fetch.mock.calls[0].arguments;
  assert.equal(url, target.uploadUrl);
  assert.equal(options.redirect, "error");
  assert.equal(options.credentials, "omit");
  assert.equal(options.referrerPolicy, "no-referrer");
  const file = options.body.get("file");
  assert.equal(file.type, "image/jpeg");
  assert.equal(file.name, target.fileName);
  assert.deepEqual(Buffer.from(await file.arrayBuffer()), jpeg);
});

test("형식과 바이트가 일치하지 않거나 데이터가 너무 크면 디코딩 전에 중단한다", async (t) => {
  const { fetch, imageDecoder } = setup(t);
  for (const dataUrl of [
    photo.dataUrl.replace("image/jpeg", "text/plain"),
    "data:image/jpeg;base64,YQ==",
    "data:image/jpeg;base64,?",
  ]) {
    await assert.rejects(upload(target, { dataUrl }), /데이터 형식/);
  }
  const oversized = `data:image/jpeg;base64,${"A".repeat(13_333_340)}`;
  await assert.rejects(upload(target, { dataUrl: oversized }), /너무 커요/);
  assert.equal(imageDecoder.mock.callCount(), 0);
  assert.equal(fetch.mock.callCount(), 0);
});

test("이미지를 읽지 못하면 파일을 보내지 않는다", async (t) => {
  const { fetch } = setup(t, { decode: async () => { throw new Error("decode"); } });
  await assert.rejects(upload(target, photo), /읽지 못했어요/);
  assert.equal(fetch.mock.callCount(), 0);
});

test("앱 변환 규격을 넘는 사진은 전송하지 않는다", async (t) => {
  const { fetch } = setup(t, { width: 1281 });
  await assert.rejects(upload(target, photo), /사진 크기/);
  assert.equal(fetch.mock.callCount(), 0);
});

test("디코딩 중 세션이 바뀌면 전송하지 않는다", async (t) => {
  let current = true;
  const { fetch } = setup(t, { decode: async () => { current = false; } });
  await assert.rejects(upload(target, photo, () => {
    if (!current) throw new Error("세션 변경");
  }), /세션 변경/);
  assert.equal(fetch.mock.callCount(), 0);
});

test("발급된 사진과 업로드 결과의 ID가 다르면 저장할 주소를 반환하지 않는다", async (t) => {
  const { native } = setup(t, { resultId: "other" });
  await assert.rejects(upload(target, photo), /업로드에 실패/);
  native.mock.mockImplementation(async () => ({ uploadedImageId: "other" }));
  await assert.rejects(upload(target, { ...photo, uri: "fixture://photo" }), /업로드에 실패/);
});
