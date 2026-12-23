import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import { serviceScope } from "./helpers/serviceScope.mjs";

let server, findBreaks, rankBreakPlaces, fetchNearbyTouristPlaces;

before(async () => {
  server = await createServer({
    configFile: false, root: fileURLToPath(new URL("..", import.meta.url)),
    envDir: fileURLToPath(new URL(".", import.meta.url)),
    plugins: [serviceScope("gangwon")],
    resolve: { alias: { "@": fileURLToPath(new URL("../src", import.meta.url)) } },
    server: { middlewareMode: true, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  ({ findBreaks, rankBreakPlaces } = await server.ssrLoadModule("/src/features/route-checkout/utils/routeBreaks.ts"));
  ({ fetchNearbyTouristPlaces } = await server.ssrLoadModule("/src/lib/visitKoreaTourApi.ts"));
});
after(async () => server?.close());

const place = (id, label = "관광지", lng = 128.89) => ({
  id, contentId: id, contentTypeLabel: label, contentTypeId: label === "관광지" ? "12" : "39",
  title: id, lat: 37.76, lng,
});
const day = {
  startLocation: { lat: 37.76, lng: 128.89 },
  items: [548,646,744,842,940,1038].map((startMinutes, i) => ({
    place: place(String(i)), startMinutes, endMinutes: startMinutes + 90,
  })),
};
const slots = (target) => findBreaks(target, 540, 1260, "balanced");

test("관광지 사이의 식사와 휴식은 시간대별로 제안하고 원래 일정은 보존한다", () => {
  const original = structuredClone(day);
  assert.deepEqual(slots(day).map(({kind,index}) => [kind,index]), [["lunch",2],["dinner",6],["cafe",4]]);
  assert.deepEqual(day, original);
  assert.deepEqual(slots({items: []}), []);
  assert.deepEqual(findBreaks({items: day.items.slice(0,1)},540,660,"balanced"),[]);
});

test("이미 먹은 끼니와 카페를 다시 추천하지 않는다", () => {
  const edited = structuredClone(day);
  edited.items[2].place = place("식사","음식점");
  edited.items[4].place = place("커피","카페");
  assert.deepEqual(slots(edited).map(s => s.kind), ["dinner"]);
});

test("식당 추천은 중복, 카페, 먼 후보를 제외하고 우회가 작은 순서로 정렬한다", () => {
  const candidates = [place("멀리","음식점",129.3),place("다음","음식점",128.92),
    place("커피","카페"),place("제외","음식점"),place("가까이","음식점")];
  const result = rankBreakPlaces(slots(day)[0],day,"balanced",candidates,new Set(["id:제외"]));
  assert.deepEqual(result.map(r => r.place.id),["가까이","다음"]);
  assert.equal(result[0].arrival,744);
  assert.equal(result[0].stay,70);
});

test("시군을 넘어간 추천은 실제 후보 지역을 보존하고 도 밖 후보는 제외한다", async t => {
  t.mock.method(globalThis,"fetch",async () => Response.json({response:{body:{items:{item:[
    {contentid:"1",mapx:"128.8",mapy:"37.9",lDongRegnCd:"51",lDongSignguCd:"830"},
    {contentid:"2",mapx:"128.8",mapy:"37.9",lDongRegnCd:"11",lDongSignguCd:"110"},
  ]}}}}));
  const items = await fetchNearbyTouristPlaces("test",{lat:37.76,lng:128.89,contentTypeIds:["39"]});
  assert.deepEqual(items.map(i=>i.signguCode),["51830"]);
});
