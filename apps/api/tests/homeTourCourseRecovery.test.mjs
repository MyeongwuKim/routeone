import assert from "node:assert/strict";
import test from "node:test";
import { getHomeTourCoursePage } from "../src/modules/home-tour-courses/tourCourseIndex.service.ts";

test("같은 지역 요청은 재시도를 공유하고 갱신 실패 때 기존 데이터를 유지한다", async (t) => {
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
  const [a,b] = await Promise.all([getHomeTourCoursePage(input), getHomeTourCoursePage(input)]);
  assert.deepEqual(a,b);
  assert.equal(count, 2);
  const now = Date.now() + 3600001;
  t.mock.method(Date,"now", () => now);
  request.mock.mockImplementation(async () => { throw new TypeError("fetch failed", { cause: { code: "UND_ERR_CONNECT_TIMEOUT" } }); });
  assert.deepEqual(await getHomeTourCoursePage(input), a);
  assert.equal(request.mock.callCount(), 5);
  assert.deepEqual(await getHomeTourCoursePage(input), a);
  assert.equal(request.mock.callCount(), 5);
});
