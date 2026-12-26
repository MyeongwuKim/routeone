import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import { validateUploadedVisitPhoto } from "../src/modules/images/visitPhotoValidation.ts";

const config = { accountId: "fixture-account", token: "fixture-token" };
const validate = () => validateUploadedVisitPhoto(config, "fixture-photo");

function image(width, height) {
  return sharp({ create: { width, height, channels: 3, background: "green" } });
}

test("발급한 이미지의 원본만 리디렉션 없이 조회하고 긴 변 1280px의 JPEG를 허용한다", async (t) => {
  const jpeg = await image(1280, 20).jpeg().toBuffer();
  const request = t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(new URL(url).origin, "https://api.cloudflare.com");
    assert.equal(new URL(url).pathname, "/client/v4/accounts/fixture-account/images/v1/fixture-photo/blob");
    assert.equal(options.redirect, "error");
    return new Response(jpeg, { headers: { "Content-Type": "application/octet-stream" } });
  });
  await validate();
  assert.equal(request.mock.callCount(), 1);
});

test("JPEG로 표시됐어도 다른 형식이거나 긴 변이 1280px을 넘으면 거절한다", async (t) => {
  const files = [
    await image(32, 24).png().toBuffer(),
    await image(1281, 24).jpeg().toBuffer(),
    await image(24, 1281).jpeg().toBuffer(),
  ];
  const request = t.mock.method(globalThis, "fetch");
  for (const file of files) {
    request.mock.mockImplementation(async () =>
      new Response(file, { headers: { "Content-Type": "image/jpeg" } }));
    await assert.rejects(validate(), /JPEG/);
  }
});

test("헤더의 크기 정보가 정상이어도 픽셀을 복원하지 못하면 거절한다", async (t) => {
  const jpeg = await image(1280, 20).jpeg().toBuffer();
  const incomplete = Buffer.concat([jpeg.subarray(0, -12), jpeg.subarray(-2)]);
  assert.equal((await sharp(incomplete).metadata()).width, 1280);
  t.mock.method(globalThis, "fetch", async () => new Response(incomplete));
  await assert.rejects(validate(), /JPEG/);
});

test("원본 검사 4건이 진행 중이면 추가 다운로드를 막고 실패 후에도 검사 자리를 반환한다", async (t) => {
  const jpeg = await image(12, 12).jpeg().toBuffer();
  const pending = Promise.withResolvers();
  const request = t.mock.method(globalThis, "fetch", async () => {
    await pending.promise;
    return new Response(null, { status: 503 });
  });
  const checks = Array.from({ length: 4 }, () => assert.rejects(validate(), /다시 시도/));
  try {
    await assert.rejects(validate(), /확인 중/);
    assert.equal(request.mock.callCount(), 4);
  } finally {
    pending.resolve();
    await Promise.all(checks);
  }
  request.mock.mockImplementation(async () => new Response(jpeg));
  await Promise.all(Array.from({ length: 4 }, validate));
  assert.equal(request.mock.callCount(), 8);
});

for (const length of ["10000001", "1", null]) {
  test(`Content-Length가 ${length ?? "없음"}일 때도 10MB 초과 응답은 읽기를 중단한다`, async (t) => {
    let cancelled = false;
    let reads = 0;
    const body = new ReadableStream({
      pull(controller) {
        reads++;
        if (reads === 1) controller.enqueue(new Uint8Array(10_000_000));
        else if (reads === 2) controller.enqueue(new Uint8Array(1));
        else controller.close();
      },
      cancel() { cancelled = true; },
    }, { highWaterMark: 0 });
    const headers = length === null ? {} : { "Content-Length": length };
    t.mock.method(globalThis, "fetch", async () => new Response(body, { headers }));
    await assert.rejects(validate(), /JPEG/);
    assert.ok(cancelled);
    assert.equal(reads, length === "10000001" ? 0 : 2);
  });
}

test("개발용 테스트 사진도 실제 JPEG인지 검사하고 운영에서는 개발 예외를 무시한다", async t => {
  const { confirmRouteVisitPhoto } = await import("../src/modules/routes/routeVisitPhoto.service.ts");
  const { isDevVerificationBypassEnabled } = await import("../src/lib/devVerification.ts");
  const env = {
    NODE_ENV: "development", ROUTEONE_ENV: "dev", APP_ENV: "dev",
    ROUTEONE_DEV_VERIFICATION_BYPASS: "1", CF_ACCOUNT: "", CF_TOKEN: "",
  };
  for (const [name, value] of Object.entries(env)) {
    const previous = process.env[name];
    process.env[name] = value;
    t.after(() => { if (previous === undefined) delete process.env[name]; else process.env[name] = previous; });
  }
  t.mock.method(globalThis, "fetch", () => assert.fail("외부 호출 금지"));
  const confirm = url => confirmRouteVisitPhoto({ userId: "owner", stopId: "stop" }, "test-stop-1", url);
  const jpeg = await image(20, 20).jpeg().toBuffer();
  const url = "data:image/jpeg;base64," + jpeg.toString("base64");
  assert.equal((await confirm(url)).imageUrl, url);
  await assert.rejects(confirm("data:image/jpeg;base64,YQ=="), /JPEG/);
  for (const name of ["NODE_ENV", "ROUTEONE_ENV", "APP_ENV"]) {
    process.env[name] = "production";
    assert.equal(isDevVerificationBypassEnabled(), false);
    await assert.rejects(confirm(url), /CF_ACCOUNT/);
    process.env[name] = env[name];
  }
});
