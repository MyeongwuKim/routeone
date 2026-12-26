import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { setTimeout as sleep } from "node:timers/promises";
import { createServer } from "vite";

let server;
let readHomeSelection;
let createHomeSelectionParams;
let loadAvailableHomeCoursePage;
let courseScenery;
let formatTourCourseMeasurement;
let fetchTourCourseFacts;
let fetchTourCourseOverview;
let fetchTourCourseStops;
let fetchTourCourseStopPlace;
let resolveTourCourseStopTitle;

before(async () => {
  server = await createServer({
    configFile: false,
    root: fileURLToPath(new URL("..", import.meta.url)),
    resolve: { alias: { "@": fileURLToPath(new URL("../src", import.meta.url)) } },
    server: { middlewareMode: true, hmr: false, ws: false },
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  ({ readHomeSelection, createHomeSelectionParams, loadAvailableHomeCoursePage, courseScenery, formatTourCourseMeasurement } = await server.ssrLoadModule(
    "/src/features/home/recommendations/homeRecommendations.ts"
  ));
  ({ resolveTourCourseStopTitle } = await server.ssrLoadModule("/src/lib/tourCourseStopOverrides.ts"));
  ({ fetchTourCourseFacts, fetchTourCourseOverview, fetchTourCourseStops, fetchTourCourseStopPlace } =
    await server.ssrLoadModule("/src/lib/visitKoreaTourApi.ts"));
});

after(async () => { await server?.close(); });

function tourResponse(item, totalCount) {
  return Response.json({
    response: {
      header: { resultCode: "0000" },
      body: { items: { item }, totalCount },
    },
  });
}

test("시·도 전체와 기존 시·군·구 선택을 URL에서 복원한다", () => {
  assert.equal(readHomeSelection(new URLSearchParams("area=unknown&region=1")), null);
  assert.equal(readHomeSelection(new URLSearchParams("area=gangwon&region=999")), null);
  assert.equal(readHomeSelection(new URLSearchParams()), null);
  for (const query of ["area=gangwon", "area=gangwon&region=all"]) {
    assert.deepEqual(readHomeSelection(new URLSearchParams(query)), { areaId: "gangwon", regionCodes: [] });
  }
  for (const query of ["area=gangwon&region=1", "area=gangwon&region=1&transport=walking", "area=gangwon&region=1&transport=transit"]) {
    assert.deepEqual(readHomeSelection(new URLSearchParams(query)), { areaId: "gangwon", regionCodes: ["1"] });
  }
});

test("여러 시·군·구를 URL에 담고 선택 순서와 중복에 상관없이 같은 조회 범위를 복원한다", () => {
  const selection = { areaId: "gangwon", regionCodes: ["1", "5"] };
  const params = createHomeSelectionParams(selection);
  assert.deepEqual(params.getAll("region"), ["1", "5"]);
  assert.deepEqual(readHomeSelection(params), selection);
  assert.deepEqual(readHomeSelection(new URLSearchParams("area=gangwon&region=5&region=1&region=5")), selection);
});

test("코스의 공식 방문 순서와 설명을 복원하고 상세 ID가 없는 장소도 남긴다", async (t) => {
  t.mock.method(globalThis, "fetch", async (url) => {
    const { pathname, searchParams } = new URL(url, "https://example.test");
    assert.equal(pathname, "/tour-api/B551011/KorService2/detailInfo2");
    assert.equal(searchParams.get("contentTypeId"), "25");
    assert.equal(searchParams.get("contentId"), "101");
    return tourResponse([
      { subnum: "10", subcontentid: "201", subname: "마지막 장소" },
      { subnum: "2", subname: "<b>산책 구간</b>", subdetailoverview: "<p>산책 설명</p>" },
      { subnum: "0", subcontentid: "202", subname: "첫 장소", subdetailoverview: "첫 설명<br>다음 문장\\n" },
    ], 3);
  });

  const stops = await fetchTourCourseStops("test-key", "101");
  assert.deepEqual(stops.map(({ order, contentId, title, description }) => ({ order, contentId, title, description })), [
    { order: 1, contentId: "202", title: "첫 장소", description: "첫 설명 다음 문장" },
    { order: 2, contentId: "", title: "산책 구간", description: "산책 설명" },
    { order: 3, contentId: "201", title: "마지막 장소", description: "" },
  ]);
});

test("코스 상세 요청이 끝나지 않으면 제한 시간에 중단한다", async (t) => {
  t.mock.method(globalThis, "fetch", async (_url, options) => new Promise((_resolve, reject) => {
    options?.signal?.addEventListener("abort", () => reject(options.signal.reason), { once: true });
  }));
  t.mock.method(globalThis, "setTimeout", (callback, delay) => {
    assert.equal(delay, 12_000);
    queueMicrotask(callback);
    return 1;
  });
  t.mock.method(globalThis, "clearTimeout", () => {});

  const outcome = await Promise.race([
    fetchTourCourseStops("test-key", "101").then(() => "resolved", (error) => error.name),
    sleep(25).then(() => "pending"),
  ]);
  assert.equal(outcome, "AbortError");
});

test("코스 전체 소개는 공통 상세에서 읽고 빈 설명은 표시하지 않는다", async (t) => {
  t.mock.method(globalThis, "fetch", async (url) => {
    const { pathname, searchParams } = new URL(url, "https://example.test");
    assert.equal(pathname, "/tour-api/B551011/KorService2/detailCommon2");
    assert.equal(searchParams.has("contentTypeId"), false);
    const id = searchParams.get("contentId");
    return tourResponse({
      contentid: id,
      contenttypeid: id === "103" ? "12" : "25",
      overview: id === "102" ? "<p> </p>" : "<p>코스 전체<br>소개</p>",
    }, 1);
  });

  assert.equal(await fetchTourCourseOverview("test-key", "101"), "코스 전체 소개");
  assert.equal(await fetchTourCourseOverview("test-key", "102"), "");
  assert.equal(await fetchTourCourseOverview("test-key", "103"), "");
});

test("코스 소개 상세에서 거리·시간을 읽고 미등록 값과 기관 분류값은 비운다", async (t) => {
  t.mock.method(globalThis, "fetch", async (url) => {
    const { pathname, searchParams } = new URL(url, "https://example.test");
    assert.equal(pathname, "/tour-api/B551011/KorService2/detailIntro2");
    assert.equal(searchParams.get("contentTypeId"), "25");
    return tourResponse([{
      contentid: "101",
      distance: "<p>5.5㎞</p>",
      taketime: " 약 2시간30분 ",
      theme: "<p>&nbsp;</p>",
    }, {
      contentid: "103",
      distance: "7km",
      theme: "지자체",
    }, {
      contentid: "104",
      theme: "자연여행",
    }, {
      contentid: "105",
      theme: "Local government",
    }], 4);
  });
  assert.deepEqual(await fetchTourCourseFacts("test-key", "101"), {
    distance: "5.5㎞", duration: "약 2시간30분", theme: "",
  });
  assert.deepEqual(await fetchTourCourseFacts("test-key", "102"), {
    distance: "", duration: "", theme: "",
  });
  assert.deepEqual(await fetchTourCourseFacts("test-key", "103"), {
    distance: "7km", duration: "", theme: "",
  });
  assert.equal((await fetchTourCourseFacts("test-key", "104")).theme, "자연여행");
  assert.equal((await fetchTourCourseFacts("test-key", "105")).theme, "");
});

test("거리와 시간은 영어 모드에서 숫자를 유지하면서 단위를 변환한다", () => {
  assert.equal(formatTourCourseMeasurement("약 2시간30분", "en"), "About 2 hr 30 min");
  assert.equal(formatTourCourseMeasurement("5.5㎞", "en"), "5.5 km");
  assert.equal(formatTourCourseMeasurement("2~3시간", "en"), "2~3 hr");
  assert.equal(formatTourCourseMeasurement("약 2시간30분", "ko"), "약 2시간30분");
});

test("공식 방문 장소의 식별자와 좌표가 확인될 때만 상세를 연결한다", async (t) => {
  t.mock.method(globalThis, "fetch", async (url) => {
    const { pathname, searchParams } = new URL(url, "https://example.test");
    assert.equal(pathname, "/tour-api/B551011/KorService2/detailCommon2");
    const id = searchParams.get("contentId");
    return tourResponse({
      contentid: id === "203" ? "999" : id,
      contenttypeid: "12",
      title: "공식 방문 장소",
      areacode: "32",
      sigungucode: "1",
      mapx: "128.88",
      mapy: id === "202" ? "" : "37.75",
    }, 1);
  });

  const stop = await fetchTourCourseStopPlace("test-key", "201");
  assert.equal(stop?.attraction.id, "201");
  assert.equal(stop?.attraction.lat, 37.75);
  assert.equal(stop?.areaCode, "32");
  assert.equal((await fetchTourCourseStopPlace("test-key", "202")).unavailable, "location");
  assert.equal(await fetchTourCourseStopPlace("test-key", "203"), null);
});

test("확인된 코스 원본 ID와 이름이 함께 일치할 때만 현재 장소 ID로 연결한다", async t => {
  const cases = [
    ["125789", "오죽헌", "129784"],
    ["126793", "화진포", "125706"],
    ["1223212", "동해 논골담길 (등대 담화마을)", "4180519"],
    ["1744974", "물레길", "4161582"],
    ["1965276", "하이원추추파크", "4177563"],
    ["2508759", "국토정중앙천문대", "800067"],
    ["2569464", "철원 평화마을 서울캠핑장", "4139201"],
    ["132008", "화천5일장", "132397"],
    ["1938674", "인제 하추마을", "2633029"],
    ["2511669", "갈골한과마을 명인의 집", "3539725"],
    ["128123", "척산온천지구", "128123"],
    ["125789", "다른 장소", "125789"],
    ["999", "오죽헌", "999"],
    ["", "국토정중앙천문대", ""],
  ];
  const request = t.mock.method(globalThis, "fetch", async () => tourResponse(
    cases.map(([subcontentid, subname]) => ({ subcontentid, subname })), cases.length,
  ));
  const stops = await fetchTourCourseStops("key", "101");
  assert.deepEqual(stops.map(stop => stop.contentId), cases.map(row => row[2]));
  assert.equal(request.mock.callCount(), 1);
});

test("대체 ID와 반복된 장소를 첫 방문에 합치고 사진과 서로 다른 설명을 유지한다", async t => {
  t.mock.method(globalThis, "fetch", async () => tourResponse([
    { subnum: "0", subcontentid: "125789", subname: "오죽헌", subdetailoverview: "유적지" },
    { subnum: "1", subcontentid: "129784", subname: "강릉시 오죽헌·시립박물관", subdetailoverview: "박물관", subdetailimg: "photo" },
    { subnum: "2", subcontentid: "300", subname: "다음 장소" },
    { subnum: "3", subcontentid: "129784", subname: "강릉시 오죽헌·시립박물관", subdetailoverview: "박물관" },
  ], 4));
  const stops = await fetchTourCourseStops("key", "other");
  assert.deepEqual(stops.map(stop => stop.contentId), ["129784", "300"]);
  assert.equal(stops[0].description, "유적지\n\n박물관");
  assert.equal(stops[0].image, "photo");
});

test("구석구석이 따로 안내하는 오죽헌과 박물관은 상세 ID를 공유해도 설명과 순서를 분리한다", async t => {
  t.mock.method(globalThis, "fetch", async () => tourResponse([
    { subnum: "0", subcontentid: "125789", subname: "오죽헌", subdetailoverview: "유적지" },
    { subnum: "1", subcontentid: "129784", subname: "강릉시 오죽헌·시립박물관", subdetailoverview: "박물관" },
    { subnum: "2", subcontentid: "129784", subname: "강릉시 오죽헌·시립박물관", subdetailoverview: "박물관" },
    { subnum: "3", subcontentid: "1318353", subname: "동양자수박물관" },
  ], 4));
  for (const courseId of ["2385664", "2390089"]) {
    const stops = await fetchTourCourseStops("key", courseId);
    assert.deepEqual(stops.map(s => [s.order, s.contentId, s.description]), [
      [1, "129784", "유적지"], [2, "129784", "박물관"], [3, "1318353", ""],
    ]);
    assert.deepEqual(stops.map(s => resolveTourCourseStopTitle(courseId, s,
      s.contentId === "129784" ? "강릉 오죽헌·시립박물관" : "강릉자수박물관")), [
      "강릉 오죽헌", "강릉 오죽헌·시립박물관", "강릉자수박물관",
    ]);
  }
});

test("구석구석과 대조한 여섯 코스에서 같은 순번에 섞인 이전 방문지만 제외한다", async t => {
  const cases = [
    ["2987538", "2570295", "화천 반지교&아를테마수목공원", "2714550", "양구 수목원"],
    ["1853958", "135855", "정인회식당", "125773", "낙산사"],
    ["2351094", "561105", "양구생태식물원", "731520", "양구전쟁기념관"],
    ["2569657", "561105", "양구생태식물원", "800067", "국토정중앙천문대"],
    ["2569802", "2569464", "철원 평화마을 서울캠핑장", "125782", "고석정국민관광지"],
    ["2390099", "1965276", "하이원추추파크", "125670", "미인폭포"],
  ];
  let rows;
  t.mock.method(globalThis, "fetch", async () => tourResponse(rows, rows.length));
  for (const [course, id, name, kept, title] of cases) {
    rows = [
      { subnum: "1", subcontentid: id, subname: name, subdetailimg: "old" },
      { subnum: "1", subcontentid: kept, subname: title },
      { subnum: "2", subcontentid: kept, subname: title, subdetailimg: "kept" },
      { subnum: "2", subcontentid: "888", subname: "다음 방문지" },
    ];
    const stops = await fetchTourCourseStops("key", course);
    assert.deepEqual(stops.map(s => [s.order, s.contentId]), [[1, kept], [2, "888"]]);
    assert.equal(stops[0].image, "kept");
    assert.equal((await fetchTourCourseStops("key", "other")).length, 3);
    rows[0].subnum = "0";
    assert.equal((await fetchTourCourseStops("key", course)).length, 3);
    rows[0].subnum = "1";
    rows[0].subname = "새 장소";
    assert.equal((await fetchTourCourseStops("key", course)).length, 3);
    rows[0].subname = name;
    rows.splice(2, 1);
    assert.equal((await fetchTourCourseStops("key", course)).length, 3);
  }
});

test("구석구석 표시명은 검증한 방문지에만 적용하며 상세가 없는 장소도 유지한다", () => {
  const stop = { contentId: "127617", title: "황금비늘테마거리" };
  assert.equal(resolveTourCourseStopTitle("1871355", stop), "공지천(황금비늘테마거리)");
  assert.equal(resolveTourCourseStopTitle("1871355", { ...stop, title: "다른 곳" }), "다른 곳");
  assert.equal(resolveTourCourseStopTitle("other", stop), stop.title);
  const reservoir = { contentId: "561016", title: "토교저수지" };
  assert.equal(resolveTourCourseStopTitle("2569802", reservoir, "토교저수지(철새도래지)"), "토교저수지(철새도래지)");
  assert.equal(resolveTourCourseStopTitle("2569802", reservoir, "변경됨"), reservoir.title);
  assert.equal(resolveTourCourseStopTitle("2987565", reservoir, "토교저수지(철새도래지)"), reservoir.title);
  const lake = { contentId: "125706", title: "화진포" };
  const detail = "화진포(강원평화지역 국가지질공원)";
  assert.equal(resolveTourCourseStopTitle("2569741", lake, detail), "화진포(화진포호)");
  assert.equal(resolveTourCourseStopTitle("other", lake, detail), lake.title);
});

test("인제 코스의 같은 순번과 반복 ID를 정리하되 뒤에 처음 나온 합강정은 남긴다", async t => {
  const rows = [
    [0, "2384239", "내린천 짚트랙 휴레저"],
    [1, "1938674", "인제 하추마을"],
    [1, "2633029", "하추리산촌마을"],
    [2, "131806", "인제 내린천 번지점프"],
    [3, "1954345", "인제향교"],
    [3, "2633029", "하추리산촌마을"],
    [4, "1932458", "합강정"],
    [4, "1954345", "인제향교"],
    [5, "1932458", "합강정"],
  ];
  t.mock.method(globalThis, "fetch", async () => tourResponse(
    rows.map(([num, subcontentid, subname]) => ({ subnum: String(num), subcontentid, subname })), rows.length));
  const stops = await fetchTourCourseStops("key", "2384396");
  assert.deepEqual(stops.map(s => [s.order, s.contentId]), [
    [1, "2384239"], [2, "2633029"], [3, "131806"], [4, "1954345"], [5, "1932458"],
  ]);
  assert.equal(stops[1].title, "인제 하추마을");
});

test("구석구석과 대조한 코스와 장소의 상세명이 그대로일 때만 원문을 대체한다", () => {
  const stop = { contentId: "131806", title: "인제 내린천 번지점프" };
  assert.equal(resolveTourCourseStopTitle("2384396", stop, "엑스게임리조트"), "엑스게임리조트");
  assert.equal(resolveTourCourseStopTitle("other", stop, "엑스게임리조트"), stop.title);
  assert.equal(resolveTourCourseStopTitle("2384396", stop, "새 이름"), stop.title);
  assert.equal(resolveTourCourseStopTitle("2384396", stop), stop.title);
  assert.equal(resolveTourCourseStopTitle("1917281", { contentId: "627268", title: "점심식사" }, "강원토속식당"), "강원토속식당");
});

test("다른 코스에서도 순번이나 이름만 같은 방문지와 ID 없는 항목을 유지한다", async t => {
  t.mock.method(globalThis, "fetch", async () => tourResponse([
    { subnum: "0", subcontentid: "101", subname: "시장" },
    { subnum: "0", subcontentid: "102", subname: "시장" },
    { subnum: "1", subname: "산책" },
    { subnum: "2", subcontentid: "101", subname: "시장" },
    { subnum: "3", subname: "산책" },
  ], 5));
  const stops = await fetchTourCourseStops("key", "new");
  assert.deepEqual(stops.map(s => s.contentId), ["101", "102", "", ""]);
});

test("국토정중앙천문대 ID 누락은 확인한 코스에서만 보완하고 같은 이름의 다른 방문지는 보존한다", async t => {
  t.mock.method(globalThis, "fetch", async () => tourResponse([
    { subname: "국토정중앙천문대" },
    { subcontentid: "2508759", subname: "국토정중앙천문대" },
    { subname: "국토정중앙천문대야영장" },
  ], 3));
  const stops = await fetchTourCourseStops("key", "2987565");
  assert.deepEqual(stops.map(stop => stop.contentId), ["800067", ""]);
});

test("좌표 누락은 이름과 주소를 남기고 통신 오류는 재시도 대상으로 구분한다", async t => {
  const item = { contentid: "302", contenttypeid: "12", title: "정원", addr1: "강릉시" };
  const request = t.mock.method(globalThis, "fetch", async () => tourResponse(item, 1));
  const read = () => fetchTourCourseStopPlace("test-key", "302");
  assert.deepEqual(await read(), { unavailable: "location", title: "정원", address: "강릉시" });
  request.mock.mockImplementation(async () => { throw new Error("offline"); });
  await assert.rejects(read(), /offline/);
});

test("방문지와 사진이 없어도 목록 원본만으로 순서와 상세 링크 페이지를 유지한다", async () => {
  const signal = new AbortController().signal;
  const source = Array.from({ length: 10 }, (_, i) => ({ id: String(i), title: "강변 여행", image: "" }));
  const loadPage = async page => {
    assert.equal(page, 2);
    return { courses: source, hasNextPage: true };
  };
  const first = await loadAvailableHomeCoursePage(2, loadPage, signal);
  assert.deepEqual(first.courses, source.slice(0, 8).map(course => ({ ...course, sourcePage: 2 })));
  assert.deepEqual(first.nextPage, { page: 2, offset: 8 });
  const last = await loadAvailableHomeCoursePage(first.nextPage, loadPage, signal);
  assert.deepEqual(last.courses.map(course => course.id), ["8", "9"]);
  assert.equal(last.nextPage, 3);
  assert.deepEqual(courseScenery(first.courses[0].title), [3]);
});

test("원본에 빈 지역 페이지가 있으면 다음 결과까지만 조회한다", async () => {
  const calls = [];
  const page = await loadAvailableHomeCoursePage(1, async number => {
    calls.push(number);
    return { courses: number === 2 ? [{ id: "a" }] : [], hasNextPage: true };
  }, new AbortController().signal);
  assert.deepEqual(calls, [1, 2]);
  assert.equal(page.courses[0].sourcePage, 2);
  assert.equal(page.nextPage, 3);
});

test("마지막 빈 페이지와 목록 조회 실패를 구별한다", async () => {
  const signal = new AbortController().signal;
  const result = await loadAvailableHomeCoursePage(1, async () => ({ courses: [], hasNextPage: false }), signal);
  assert.deepEqual(result, { courses: [], nextPage: undefined });
  await assert.rejects(loadAvailableHomeCoursePage(1, async () => { throw new Error("offline"); }, signal), /offline/);
});

test("지역 전환 중 응답이 늦게 도착하면 후속 페이지를 요청하지 않는다", async () => {
  const controller = new AbortController();
  let requests = 0;
  await assert.rejects(loadAvailableHomeCoursePage(1, async () => {
    requests++;
    controller.abort();
    return { courses: [], hasNextPage: true };
  }, controller.signal), { name: "AbortError" });
  assert.equal(requests, 1);
});

test("다섯 번째 방문지에만 사진이 있어도 코스 구성 한 번으로 받는다", async t => {
  const fetchMock = t.mock.method(globalThis, "fetch", async url => {
    assert.match(new URL(url, "https://example.test").pathname, /\/detailInfo2$/);
    return tourResponse(Array.from({ length: 5 }, (_, i) => ({
      subnum: String(i + 1), subname: "방문지 " + i, subdetailimg: i === 4 ? "https://example.test/5.jpg" : "",
    })), 5);
  });
  const stops = await fetchTourCourseStops("test-key", "201");
  assert.equal(stops.find(stop => stop.image)?.image, "https://example.test/5.jpg");
  assert.equal(fetchMock.mock.callCount(), 1);
});

test("코스 구성은 동시에 두 건까지 요청하고 취소와 실패 후에도 다음 코스를 처리한다", async t => {
  const calls = [];
  let active = 0;
  let peak = 0;
  t.mock.method(globalThis, "fetch", async url => {
    const id = new URL(url, "https://example.test").searchParams.get("contentId");
    calls.push(id);
    peak = Math.max(peak, ++active);
    await sleep(5);
    active--;
    if (id === "1") throw new Error("temporary failure");
    return tourResponse([{ subname: "방문지" }], 1);
  });
  const controller = new AbortController();
  const requests = Array.from({ length: 8 }, (_, i) =>
    fetchTourCourseStops("test-key", String(i), i === 3 ? controller.signal : undefined));
  controller.abort();
  const results = await Promise.allSettled(requests);
  assert.equal(peak, 2);
  assert.deepEqual(calls, ["0", "1", "2", "4", "5", "6", "7"]);
  assert.equal(results[3].reason.name, "AbortError");
  assert.equal(results[1].status, "rejected");
  assert.equal(results.filter(result => result.status === "fulfilled").length, 6);
});
