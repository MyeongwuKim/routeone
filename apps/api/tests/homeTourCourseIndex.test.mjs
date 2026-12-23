import { GANGWON_ONLY } from "../src/serviceScope.ts";
import assert from "node:assert/strict";
import test from "node:test";
import { getHomeTourCoursePage } from "../src/modules/home-tour-courses/tourCourseIndex.service.ts";

test("선택 지역의 50개 페이지를 조회하고 다중 지역에서 캐시를 재사용한다", async (t) => {
  t.mock.method(globalThis, "fetch", async (url) => {
    const params = new URL(url).searchParams;
    assert.equal(params.has("areaCode"), false);
    assert.equal(params.get("numOfRows"), "50");
    const district = Number(params.get("mapY")) < 38 ? "1" : "5";
    const page = Number(params.get("pageNo"));
    const totalCount = district === "1" ? 51 : 50;
    const count = Math.max(0, Math.min(50, totalCount - (page - 1) * 50));
    return Response.json({ response: { header: { resultCode: "0000" }, body: {
      totalCount, items: { item: Array.from({ length: count }, (_, i) => ({
        contentid: `${district}-${page}-${i}`, title: "코스",
        mapx: district === "1" ? "128.88" : "128.5918", mapy: district === "1" ? "37.75" : "38.207",
      })) },
    } } });
  });
  const previous = process.env.VISITKOREA_SERVICE_KEY;
  process.env.VISITKOREA_SERVICE_KEY = "test";
  t.after(() => { if (previous === undefined) delete process.env.VISITKOREA_SERVICE_KEY; else process.env.VISITKOREA_SERVICE_KEY = previous; });
  const fetch = globalThis.fetch;
  const first = await getHomeTourCoursePage({ areaCode: "32", sigunguCode: "1", page: 1 });
  assert.equal(first.courses.length, 50);
  assert.equal(fetch.mock.callCount(), 1);
  const combined = await getHomeTourCoursePage({ areaCode: "32", sigunguCodes: ["1", "5", "1"], page: 1 });
  assert.equal(combined.courses.length, 100);
  assert.equal(fetch.mock.callCount(), 2);
  assert.equal(combined.hasNextPage, true);
  const next = await getHomeTourCoursePage({ areaCode: "32", sigunguCodes: ["1", "5"], page: 2 });
  assert.equal(next.courses.length, 1);
  assert.equal(next.hasNextPage, false);
  assert.equal(fetch.mock.callCount(), 3);
  await assert.rejects(getHomeTourCoursePage({ areaCode: "32", sigunguCode: "999", page: 1 }), /올바르지/);
  await assert.rejects(getHomeTourCoursePage({ areaCode: "32", page: 0 }), /올바르지/);
});

test("검색 원 안에 있는 다른 지역의 코스는 제외하고 빈 페이지에도 다음 페이지를 유지한다", async (t) => {
  const previous = process.env.VISITKOREA_SERVICE_KEY;
  process.env.VISITKOREA_SERVICE_KEY = "test";
  t.after(() => { if (previous === undefined) delete process.env.VISITKOREA_SERVICE_KEY; else process.env.VISITKOREA_SERVICE_KEY = previous; });
  const request = t.mock.method(globalThis, "fetch", async (url) => {
    const params = new URL(url).searchParams;
    assert.equal(params.get("numOfRows"), "50");
    const page = Number(params.get("pageNo"));
    return Response.json({ response: { header: { resultCode: "0000" }, body: {
      totalCount: 51, items: { item: [{
        contentid: String(page), title: "코스", mapx: page === 1 ? "127.1" : "128.88",
        mapy: page === 1 ? "37.4" : "37.75",
      }] },
    } } });
  });
  if (GANGWON_ONLY) {
    await assert.rejects(getHomeTourCoursePage({ areaCode: "1", page: 1 }), /올바르지/);
    assert.equal(request.mock.callCount(), 0);
  }
  const first = await getHomeTourCoursePage({ areaCode: "32", page: 1 });
  assert.equal(first.courses.length, 0);
  assert.equal(first.hasNextPage, true);
  assert.equal(request.mock.callCount(), 1);
  const next = await getHomeTourCoursePage({ areaCode: "32", page: 2 });
  assert.equal(next.courses.length, 1);
  assert.equal(next.hasNextPage, false);
  assert.equal(request.mock.callCount(), 2);
});
