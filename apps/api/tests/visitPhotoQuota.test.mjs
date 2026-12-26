import assert from "node:assert/strict";
import test from "node:test";
import { UserFacingError } from "../src/graphql/userFacingError.ts";
import { routeVisitPhotoResolvers } from "../src/modules/routes/routeVisitPhoto.resolver.ts";
import { createVisitPhotoQuota } from "../src/modules/routes/visitPhotoQuota.ts";

test("사용자별 최근 1분의 발급 요청을 20회로 제한하고 거절한 요청은 만료를 늦추지 않는다", () => {
  const consume = createVisitPhotoQuota();
  consume("a", 0);
  for (let i = 1; i < 20; i++) consume("a", 30_000);
  assert.throws(() => consume("a", 59_999), UserFacingError);
  consume("b", 59_999);
  consume("a", 60_000);
  assert.throws(() => consume("a", 60_001), UserFacingError);
  consume("a", 90_000);
});

test("사용자 수 상한에서 기존 기록을 유지하고 마지막 발급이 만료된 계정만 정리한다", () => {
  const consume = createVisitPhotoQuota(2);
  consume("a", 0);
  consume("b", 1_000);
  for (let i = 1; i < 20; i++) consume("a", 2_000);
  assert.throws(() => consume("c", 60_999), UserFacingError);
  consume("c", 61_000);
  consume("a", 61_000);
  assert.throws(() => consume("a", 61_000), /요청이 많아요/);
  assert.throws(() => consume("d", 62_000), UserFacingError);
  consume("d", 121_000);
});

test("로그인 확인 후 발급 필드마다 집계하고 초과 요청은 DB 조회 전에 중단한다", async () => {
  const issue = routeVisitPhotoResolvers.Mutation.createRouteStopVisitPhotoUpload;
  let reads = 0;
  const prisma = { routeStop: { findUnique: async () => { reads++; return null; } } };
  const user = { id: "test-owner" };
  const context = { prisma, user, authenticatedUserId: user.id };

  assert.throws(() => issue(null, { stopId: "first" }, { prisma, user }), /로그인/);
  for (let i = 0; i < 20; i++) {
    await assert.rejects(issue(null, { stopId: String(i) }, context), /장소를 찾을 수 없습니다/);
  }
  assert.throws(() => issue(null, { stopId: "last" }, context), /요청이 많아요/);
  assert.equal(reads, 20);
});

test("발급 시 소유자와 만료 시각을 전달하고 지정된 이미지 서비스 주소만 반환한다", async t => {
  const issue = routeVisitPhotoResolvers.Mutation.createRouteStopVisitPhotoUpload;
  const user = { id: "photo-owner" };
  const context = { user, authenticatedUserId: user.id, prisma: {
    routeStop: { findUnique: async () => ({ routeId: "route" }) },
    route: { findUnique: async () => ({ ownerId: user.id }) },
  } };
  for (const [key, val] of Object.entries({ CF_ACCOUNT: "fixture", CF_TOKEN: "fixture", CF_IMAGES_VARIANT: "preview" })) {
    const previous = process.env[key];
    process.env[key] = val;
    t.after(() => { if (previous === undefined) delete process.env[key]; else process.env[key] = previous; });
  }
  let uploadURL = "https://upload.imagedelivery.net/fixture/one-time";
  const request = t.mock.method(globalThis, "fetch", async () => Response.json({
    success: true, result: { id: "fixture-image", uploadURL },
  }));
  const args = { stopId: "fixture-stop" };
  await assert.rejects(issue(null, args, {
    ...context, user: { id: "viewer" }, authenticatedUserId: "viewer",
  }), /접근/);
  assert.equal(request.mock.callCount(), 0);
  const issued = await issue(null, args, context);
  const options = request.mock.calls[0].arguments[1];
  assert.equal(options.redirect, "error");
  assert.equal(options.body.get("expiry"), issued.expiresAt.toISOString());
  const metadata = JSON.parse(options.body.get("metadata"));
  assert.equal(metadata.userId, user.id);
  assert.equal(metadata.stopId, args.stopId);
  assert.equal(issued.uploadUrl, uploadURL);
  assert.equal(issued.imageUrl, "https://imagedelivery.net/fixture/fixture-image/preview");
  uploadURL = "https://example.test/fixture/one-time";
  await assert.rejects(issue(null, args, context), /업로드 주소/);
});
