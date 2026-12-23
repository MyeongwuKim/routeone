import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

let server, api, formatVisitNotes, getVisitTiles, ko, en;
before(async () => {
  server = await createServer({
    configFile: false,
    root: fileURLToPath(new URL("..", import.meta.url)),
    resolve: { alias: { "@": fileURLToPath(new URL("../src", import.meta.url)) } },
    server: { middlewareMode: true, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  api = await server.ssrLoadModule("/src/lib/visitKoreaTourApi.ts");
  ({ formatVisitNotes, getVisitTiles } = await server.ssrLoadModule(
    "/src/features/place-sheet/placeSheetModel.ts",
  ));
  ko = (await server.ssrLoadModule("/src/lib/ui-text/ko.ts")).default;
  en = (await server.ssrLoadModule("/src/lib/ui-text/en.ts")).default;
});
after(async () => {
  await server?.close();
});

function mockTour(t, items) {
  t.mock.method(globalThis, "fetch", async (url) => {
    const { pathname, searchParams } = new URL(url, "https://example.org");
    const operation = pathname.split("/").at(-1);
    assert.equal(searchParams.get("contentId"), "123");
    if (operation === "detailInfo2") assert.equal(searchParams.get("contentTypeId"), "39");
    const item = items[operation] ?? [];
    if (item instanceof Error) throw item;
    return Response.json({ response: { body: { items: { item } } } });
  });
}

test("음식점의 동반 구역과 조건을 유지하고 다른 장소·시설·미상 값은 제외한다", async (t) => {
  mockTour(t, {
    detailIntro2: { kidsfacility: "0", chkpetfood: "미상" },
    detailPetTour2: [
      { contentid: "456", acmpyTypeCd: "전구역 동반가능" },
      {
        contentid: "123",
        acmpyTypeCd: "일부구역 동반가능",
        acmpyNeedMtr: "목줄 착용",
        etcAcmpyInfo: "테라스만 가능<br>실내 불가",
        relaPosesFclty: "물그릇",
      },
    ],
    detailInfo2: [
      { infoname: "인테리어", infotext: "아기자기한 소품" },
      { infoname: "화장실", infotext: "있음" },
      { infoname: "유아 동반", infotext: "오후 6시 이후 불가" },
      { infoname: "부대시설", infotext: "유아 의자 제공" },
    ],
  });
  const detail = await api.fetchTourPlaceDetail("mock", "123", "39");
  assert.deepEqual(detail.visitNotes, []);
  const pets = await api.fetchTourVisitNotes("mock", "123", "39", "detailPetTour2");
  const info = await api.fetchTourVisitNotes("mock", "123", "82", "detailInfo2");
  assert.deepEqual(
    formatVisitNotes([...pets, ...info, ...pets], ko).map((row) => row.value),
    [
      "일부 구역 동반 가능",
      "목줄 착용\n테라스만 가능 실내 불가",
      "유아 동반 · 오후 6시 이후 불가\n부대시설 · 유아 의자 제공",
    ],
  );
  assert.equal(formatVisitNotes(pets, en)[1].value, "Leash required\n테라스만 가능 실내 불가");
});

test("유모차 대여와 반려동물 입장 제한, 조건만 있는 응답을 구분한다", async (t) => {
  mockTour(t, {
    detailIntro2: { chkbabycarriageculture: "가능", chkpetculture: "불가" },
    detailPetTour2: { acmpyNeedMtr: "사전 문의" },
  });
  const detail = await api.fetchTourPlaceDetail("mock", "123", "14");
  assert.deepEqual(detail.visitNotes, [
    { kind: "pets", value: "불가" },
    { kind: "stroller", value: "가능" },
  ]);
  assert.deepEqual(await api.fetchTourVisitNotes("mock", "123", "14", "detailPetTour2"), [
    { kind: "petRules", value: "사전 문의" },
  ]);
});

test("부가 조회 실패와 빈 응답은 기본 소개·영업시간을 막지 않는다", async (t) => {
  mockTour(t, {
    detailCommon2: { overview: "카페" },
    detailIntro2: { opentimefood: "10~19시" },
    detailPetTour2: new Error("offline"),
    detailInfo2: [{ infoname: "유아 동반", infotext: "-" }],
  });
  const failed = assert.rejects(
    api.fetchTourVisitNotes("mock", "123", "39", "detailPetTour2"),
    /Tour visit notes unavailable/,
  );
  const detail = await api.fetchTourPlaceDetail("mock", "123", "39");
  assert.equal(detail.overview, "카페");
  assert.equal(detail.operatingHours, "10~19시");
  assert.deepEqual(detail.visitNotes, []);
  assert.deepEqual(await api.fetchTourVisitNotes("mock", "123", "39", "detailInfo2"), []);
  await failed;
});

test("상충하는 반려동물 안내와 영유아 동반이 섞인 문장을 보존한다", async (t) => {
  mockTour(t, {
    detailInfo2: { infoname: "방문 안내", infotext: "반려견 동반 가능, 영유아 입장 불가" },
  });
  const info = await api.fetchTourVisitNotes("mock", "123", "39", "detailInfo2");
  assert.deepEqual(info, [
    { kind: "companions", value: "방문 안내 · 반려견 동반 가능, 영유아 입장 불가" },
  ]);
  const rows = formatVisitNotes(
    [
      { kind: "pets", value: "불가" },
      { kind: "pets", value: "일부구역 동반가능" },
    ],
    ko,
  );
  assert.equal(
    rows[0].value,
    [ko.placeSheet.petConflict, "불가", "일부 구역 동반 가능"].join("\n"),
  );
});

test("세 칸에서 빈 응답과 로딩·오류를 구분하고 시설만 있으면 동반 여부를 추정하지 않는다", () => {
  const data = {
    detailOperatingHours: "",
    detailRestDate: "",
    visitNotes: formatVisitNotes([{ kind: "stroller", value: "가능" }], ko),
    visitStatus: { hours: "pending", pets: "failed", family: "ready" },
  };
  const cards = getVisitTiles(data, ko);
  assert.deepEqual(
    cards.map((card) => card.summary),
    ["확인 중", "조회 실패", "정보 없음"],
  );
  assert.deepEqual(cards[2].details, ["유모차 대여 · 가능"]);
  assert.deepEqual(
    getVisitTiles(
      { ...data, visitNotes: [], visitStatus: { hours: "ready", pets: "ready", family: "ready" } },
      en,
    ).map((card) => card.summary),
    ["No info", "No info", "No info"],
  );
});

test("소개 조회가 실패해도 개요를 유지하고 영업시간 미등록과 구분한다", async (t) => {
  mockTour(t, { detailCommon2: { overview: "테스트 카페" }, detailIntro2: new Error("offline") });
  const result = await api.fetchTourPlaceDetail("mock", "123", "39");
  assert.equal(result.overview, "테스트 카페");
  assert.equal(result.introUnavailable, true);
});
