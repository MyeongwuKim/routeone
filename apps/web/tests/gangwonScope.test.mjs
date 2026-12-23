import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import { serviceScope } from "./helpers/serviceScope.mjs";

test("강원 전용은 외부 지역의 기존 선택과 알림 링크를 무시하고 여행 원본은 읽는다", async t => {
  const saved = new Map([
    ["routeone-dev-service-area", { selectedAreaId: "seoul", selectedRegionCode: "1" }],
    ["routeone-shared-route-area", { areaId: "busan" }],
  ]);
  globalThis.window = { localStorage: {
    getItem: key => saved.has(key) ? JSON.stringify({ state: saved.get(key), version: 0 }) : null,
    setItem: () => {},
  } };
  t.after(() => { delete globalThis.window; });
  const server = await createServer({
    configFile: false, root: fileURLToPath(new URL("..", import.meta.url)),
    plugins: [serviceScope("gangwon")],
    resolve: { alias: { "@": fileURLToPath(new URL("../src", import.meta.url)) } },
    server: { middlewareMode: true, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  t.after(() => server.close());
  const load = path => server.ssrLoadModule("/src/" + path + ".ts");
  const areas = await load("data/serviceAreas");
  assert.deepEqual(areas.SERVICE_AREA_LIST.map(area => area.id), ["gangwon"]);
  assert.equal(areas.SERVICE_REGION_LIST.length, 18);
  assert.equal(areas.resolveServiceRegion(null, "11110").area.id, "seoul");
  const { readHomeSelection } = await load("features/home/recommendations/homeRecommendations");
  assert.equal(readHomeSelection(new URLSearchParams("area=seoul&region=1")), null);
  const { useServiceAreaStore: store } = await load("stores/serviceAreaStore");
  store.getState().setSelectedRegion("seoul", "1");
  assert.equal(store.getState().selectedAreaId, "gangwon");
  assert.equal(store.getState().selectedRegionCode, null);
  const { sharedRouteFeedSelectionStore } = await load("features/shared-route/stores/sharedRouteSelectionStore");
  assert.equal(sharedRouteFeedSelectionStore.getState().areaId, null);
  const festival = await load("lib/festivalRegions");
  assert.equal(festival.resolveFestivalRegion("46130"), null);
  assert.deepEqual(festival.normalizeFestivalRegionCodes(["51150","1","11110"]), ["51150"]);
});

test("강원 지도는 법정동 코드로 조회하고 결과에는 기존 지도 단축 코드를 연결한다", async t => {
  const server = await createServer({
    configFile: false, root: fileURLToPath(new URL("..", import.meta.url)),
    plugins: [serviceScope("gangwon")],
    resolve: { alias: { "@": fileURLToPath(new URL("../src", import.meta.url)) } },
    server: { middlewareMode: true, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  t.after(() => server.close());
  const { fetchTourAttractions } = await server.ssrLoadModule("/src/lib/visitKoreaTourApi.ts");
  t.mock.method(globalThis, "fetch", async url => {
    const params = new URL(url, "https://example.test").searchParams;
    assert.equal(params.get("lDongRegnCd"), "51");
    assert.equal(params.get("lDongSignguCd"), "150");
    assert.equal(params.has("areaCode"), false);
    assert.equal(params.has("sigunguCode"), false);
    return Response.json({ response: { header: { resultCode: "0000" }, body: {
      totalCount: 1, items: { item: [{ contentid: "1", mapx: "128.88", mapy: "37.75", title: "강릉" }] },
    } } });
  });
  const items = await fetchTourAttractions("test", { areaCode: "32", sigunguCode: "1", contentTypeIds: ["12"] });
  assert.equal(items[0].tourApiSigunguCode, "1");
});
