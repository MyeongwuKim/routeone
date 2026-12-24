import assert from "node:assert/strict";
import test from "node:test";
import { setImmediate } from "node:timers/promises";
import { getHomeTourCoursePage } from "../src/modules/home-tour-courses/tourCourseIndex.service.ts";

test("같은 지역은 갱신 중에도 직전 결과를 반환하고 실패 1분 뒤 다시 갱신한다", async (t) => {
  const previous = process.env.VISITKOREA_SERVICE_KEY;
  process.env.VISITKOREA_SERVICE_KEY = "test";
  t.after(() => { if (previous === undefined) delete process.env.VISITKOREA_SERVICE_KEY; else process.env.VISITKOREA_SERVICE_KEY = previous; });
  let count = 0;
  const request = t.mock.method(globalThis, "fetch", async () => {
    if (++count === 1) throw new TypeError("fetch failed", { cause: { code: "UND_ERR_CONNECT_TIMEOUT" } });
    return Response.json({ response: { header: { resultCode: "0000" }, body: {
      totalCount: 1, items: { item: { contentid: "1", title: "코스", mapx: "128.88", mapy: "37.75" } },
    } } });
  });
  const input = { areaCode: "32", page: 1 };
  const [a, b] = await Promise.all([getHomeTourCoursePage(input), getHomeTourCoursePage(input)]);
  assert.deepEqual(a, b);
  assert.equal(count, 2);
  let now = Date.now() + 3_600_001;
  t.mock.method(Date, "now", () => now);

  // 첫 갱신을 보류한 동안 두 요청 모두 이전 결과를 받아야 한다.
  const refresh = Promise.withResolvers();
  const attemptsFinished = Promise.withResolvers();
  let refreshAttempts = 0;
  request.mock.mockImplementation(async () => {
    refreshAttempts += 1;
    if (refreshAttempts === 1) await refresh.promise;
    if (refreshAttempts === 3) attemptsFinished.resolve();
    throw new TypeError("fetch failed", { cause: { code: "UND_ERR_CONNECT_TIMEOUT" } });
  });
  assert.deepEqual(await Promise.all([getHomeTourCoursePage(input), getHomeTourCoursePage(input)]), [a, a]);
  assert.equal(request.mock.callCount(), 3);
  refresh.resolve();
  await attemptsFinished.promise;
  await setImmediate();
  assert.equal(request.mock.callCount(), 5);
  now += 59_999;
  assert.deepEqual(await getHomeTourCoursePage(input), a);
  assert.equal(request.mock.callCount(), 5);

  now += 1;
  request.mock.mockImplementation(async () => Response.json({ response: { header: { resultCode: "0000" }, body: {
    totalCount: 1, items: { item: { contentid: "2", title: "새 코스", mapx: "128.88", mapy: "37.75" } },
  } } }));
  assert.deepEqual(await getHomeTourCoursePage(input), a);
  await setImmediate();
  assert.equal((await getHomeTourCoursePage(input)).courses[0].id, "2");
  assert.equal(request.mock.callCount(), 6);
});

test("처음 조회하는 지역은 갱신 실패를 빈 목록으로 저장하지 않는다", async (t) => {
  const previous = process.env.VISITKOREA_SERVICE_KEY;
  process.env.VISITKOREA_SERVICE_KEY = "test";
  t.after(() => { if (previous === undefined) delete process.env.VISITKOREA_SERVICE_KEY; else process.env.VISITKOREA_SERVICE_KEY = previous; });
  const request = t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 503 }));
  const input = { areaCode: "32", sigunguCode: "1", page: 1 };
  await assert.rejects(getHomeTourCoursePage(input), /HTTP 503/);
  await assert.rejects(getHomeTourCoursePage(input), /HTTP 503/);
  assert.equal(request.mock.callCount(), 2);
});
